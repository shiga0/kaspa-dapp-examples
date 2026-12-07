import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8854}"


async def main():
    sample = "scaffold"
    journal = PublicJournal(sys.argv[2])
    with urllib.request.urlopen(f"http://127.0.0.1:{int(sys.argv[1])}/json/list", timeout=10) as res:
        pages = [item for item in json.load(res) if item["type"] == "page"]
        target = next((item["webSocketDebuggerUrl"] for item in pages if item["url"].startswith(app)),
                      pages[0]["webSocketDebuggerUrl"])
    if not target.startswith("ws://127.0.0.1:"):
        raise RuntimeError("Use a local verification browser.")
    async with connect(target, ping_interval=None) as ws:
        call_id = 0
        async def call(method, **params):
            nonlocal call_id
            call_id += 1
            await ws.send(json.dumps(dict(id=call_id, method=method, params=params)))
            while True:
                obj = json.loads(await ws.recv())
                if obj.get('id') == call_id:
                    assert 'error' not in obj, obj
                    return obj['result']
        async def js(code, promise=False):
            r = await call('Runtime.evaluate', expression=code, awaitPromise=promise, returnByValue=True)
            return r['result'].get('value')
        async def wait(code):
            for _ in range(120):
                if (value := await js(code)): return value
                await asyncio.sleep(.1)
            raise AssertionError((code, await js('document.body.innerText')))
        async def page(path, condition):
            await call('Page.navigate', url=app+path)
            await wait(condition)
        async def wallet():
            await page('/wallet', 'document.querySelector("#generate")?.disabled === false')
            await js('document.querySelector("#generate").click()')
            return await wait('document.querySelector("#address")?.textContent.startsWith("kaspadev:") && document.querySelector("#address").textContent')
        async def get_api(path):
            with urllib.request.urlopen(app+'/api/devnet/'+path,timeout=10) as r:
                return json.load(r)
        async def account(addr):
            return await get_api('account?'+u.urlencode({'address':addr}))
        async def browser_api(path, body=None):
            endpoint=json.dumps('/api/devnet/'+path)
            params = dict(body) if body is not None else None
            opening = params.pop('_opening', None) if params is not None else None
            opts = '{}'
            if params is not None:
                values = json.dumps(params)
                if opening:
                    values = f'{{...{values},...({{secret:sessionStorage.getItem({json.dumps(opening)})}})}}'
                opts = f'{{method:"POST",headers:{{"Content-Type":"application/json"}},body:JSON.stringify({values})}}'
            result = await js(f'fetch({endpoint},{{...{opts},signal:AbortSignal.timeout(10000)}}).then(async r=>({{status:r.status,body:await r.json()}})).catch(()=>({{status:502,body:{{}}}}))', promise=True)
            return result or {'status':502,'body':{}}
        async def accepted(txid):
            return (await observe(lambda: browser_api('acceptance?txid=' + txid), lambda result:
                result['status'] == 200 and result['body'].get('state') == 'accepted'))['body']

        async def request(action, body=None):
            if body is None:
                result = await observe(lambda: browser_api(action.lstrip('/') if '/' in action else sample + '/' + action), lambda r: r['status'] == 200)
            else:
                result = await browser_api(action.lstrip('/') if '/' in action else sample + '/' + action, body)
                if result['status'] != 200:
                    raise RuntimeError(f'{action}: {result}')
            return result['body']

        async def fund(role, address, amount):
            funding = journal.data.get('funding', {})
            item = funding.get(role)
            if not item:
                await page('/faucet?' + u.urlencode({'address': address}), 'document.querySelector("#request-kas")?.disabled===false')
                item = funding[role] = {'address': address, 'amount': amount}
                journal.set('funding', funding)
                await js(f'document.querySelector("#faucet-amount").value="{amount}"; document.querySelector("#faucet-form").requestSubmit()')
                item['txid'] = await wait('document.querySelector("#faucet-txid")?.textContent || ""')
                journal.set('funding', funding)
            if not item.get('txid'):
                raise RuntimeError(f'Pending payout for {role}. Check its public history before resuming.')
            await accepted(item['txid'])

        async def step(label, action, body):
            steps = journal.data.get('transactions', {})
            if steps.get(label, {}).get('pending'):
                raise RuntimeError(f'Reconcile pending {label} with app history before resuming.')
            if label not in steps:
                journal.set('transactions', {**steps, label: {'pending': action}})
                steps[label] = await request(action, body)
                journal.set('transactions', steps)
            row = steps[label]
            if 'txid' not in row:
                raise RuntimeError(f'Reconcile pending {label} with app history before resuming.')
            await verify(row)
            return row

        async def verify(row):
            checked = journal.data.get('checked', {})
            if row['txid'] in checked:
                return
            approval = await accepted(row['txid'])
            status = await request('status')
            old = {output['outpoint']: output for prior in status['history'] for output in prior['created']}
            for outpoint in ([row['spent']] if row.get('spent') else []):
                address = old[outpoint]['address']
                assert (await observe(lambda: account(address), lambda ledger:
                    not any(item['outpoint'] == outpoint for item in ledger['utxos']))) is not None
            for output in row['created']:
                await observe(lambda: account(output['address']), lambda ledger:
                    any(item['outpoint'] == output['outpoint'] and item['amount'] == output['kas'] and
                        item.get('covenantId') == output.get('covenantId') for item in ledger['utxos']))
            journal.set('checked', {**checked, row['txid']: approval})
            print(row['action'], row['txid'], row['mass'], row['fee'], 'accepted', flush=True)

        async def negative(label, action, body, expected=200):
            tests = journal.data.get('negative', {})
            if label not in tests:
                tests[label] = await browser_api(action.lstrip('/') if '/' in action else sample + '/' + action, body)
                journal.set('negative', tests)
            result = tests[label]
            print(label, result, flush=True)
            assert result['status'] == expected and (expected != 200 or result['body'].get('state') == 'node-rejected'), result

        async def sweep(roles, prefix):
            returns = journal.data.get('returns', {})
            for role, address in roles.items():
                for _ in range(20):
                    if int((await account(address))['total']) == 0:
                        break
                    if 'pending' in returns:
                        raise RuntimeError('Reconcile pending return before continuing.')
                    journal.set('returns', {**returns,'pending':role})
                    tx = await request('sweep',{'role':role})
                    returns[tx['txid']] = tx
                    journal.set('returns', returns)
                    await accepted(tx['txid'])
            balances = {role:(await account(address))['total'] for role,address in roles.items() if not role.startswith('voter-')}
            assert set(balances.values()) == {'0'}, balances
            journal.set(prefix + '_balances', balances)
            print('All role balances are zero', balances, flush=True)

        async def dashboard(challenge, expected):
            await page('/speedrun', 'document.querySelector("#status")?.textContent.includes("Learner build")')
            selector = f'#challenge-{challenge} p'
            await wait(f'document.querySelector("{selector}")?.textContent.includes("{expected}")')
            report = await js('JSON.parse(document.querySelector("#evidence").textContent)')
            assert report['wallet'] == journal.data['owner']
            return report

        async def workspace():
            await page('/scaffold', 'document.querySelector("#node")?.textContent.includes("devnet")')

        async def execute(label, operation, value=None, point=None):
            past = journal.data.get('transactions', {})
            if label in past:
                return await step(label, 'submit', {})
            draft = await request('preview', {'template': 'counter', 'operation': operation, 'value': value, 'outpoint': point})
            assert not draft['signed']
            ref = {'id': draft['id'], 'txid': draft['txid']}
            signed = await request('sign', ref)
            assert signed['signed'] and signed['fingerprint'] == draft['fingerprint']
            return await step(label, 'submit', ref)

        await workspace()
        initial = await request('status')
        if not initial['ledger']:
            assert not journal.data, 'Expected the original learner profile.'
            await wallet()
            await workspace()
            initial = await request('status')
        owner = initial['ledger']['address']
        assert journal.data.get('owner', owner) == owner
        journal.set('owner', owner)
        await dashboard('00', 'Completed')
        await fund('transfer-owner', owner, 5)
        await page('/transfer', 'document.body.innerText.includes("Transfer")')
        faucet = (await get_api('faucet'))['address']
        if 'transfer' not in journal.data:
            available = (await account(owner))['utxos']
            point = next(row['outpoint'] for row in available if row['spendable'])
            await negative('invalid-address', '/preview', {'destination': 'kaspa:invalid', 'amount': '1'}, 400)
            await negative('insufficient', '/preview', {'destination': faucet, 'amount': '6'}, 409)
            await negative('stale-input', '/preview', {'destination': faucet, 'amount': '1', 'input': 'cd'*32 + ':0'}, 409)
            draft = await request('/preview', {'destination': faucet, 'amount': '1', 'input': point})
            assert not draft['signed'] and int(draft['change']) > 0
            signed = await request('/sign', {'id': draft['id']})
            assert signed['signed'] and signed['inputs'] == draft['inputs'] and signed['fee'] == draft['fee']
            journal.set('transfer', {'pending': True})
            sent = await request('/submit', {'id': draft['id']})
            journal.set('transfer', {'txid': sent['txid'], 'fee': draft['fee'], 'payment': draft['amount'], 'change': draft['change']})
        assert journal.data['transfer'].get('txid')
        await accepted(journal.data['transfer']['txid'])
        if 'transfer_balances' not in journal.data:
            report = await dashboard('01', 'Verified')
            assert report['transfer']['observed']['payment'] and report['transfer']['observed']['change']
            await workspace()
            await sweep({'owner': owner}, 'transfer')
        await dashboard('01', 'Completed')

        await fund('counter-owner', owner, 7)
        await workspace()
        await js('document.querySelector("#compile").click()')
        await wait('document.querySelector("#abi").textContent.includes("dispatch_tag")')
        genesis = (await execute('counter-genesis', 'genesis', '0'))['created'][0]
        assert genesis['state']['count'] == 0 and genesis['kas'] == '300000000'
        await negative('counter-successor', 'test', {'template':'counter','outpoint':genesis['outpoint'],'scenario':'successor'})
        if 'counter-increment' not in journal.data.get('transactions', {}):
            await workspace()
            await wait('!document.querySelector("#increment").disabled')
            await js('document.querySelector("#increment").click()')
            await wait('!document.querySelector("#sign").disabled')
            await js('document.querySelector("#sign").click()')
            await wait('!document.querySelector("#submit").disabled')
            draft = (await request('status'))['draft']
            steps = journal.data.get('transactions', {})
            journal.set('transactions', {**steps, 'counter-increment': {'pending': 'submit'}})
            await js('document.querySelector("#submit").click()')
            txid = await wait('document.querySelector("#status").textContent.match(/^[0-9a-f]{64}/)?.[0]')
            assert txid == draft['txid']
            steps['counter-increment'] = next(row for row in (await request('status'))['history'] if row['txid'] == txid)
            journal.set('transactions', steps)
        row = await step('counter-increment', 'submit', {})
        successor = row['created'][0]
        assert successor['state']['count'] == 1 and successor['covenantId'] == genesis['covenantId']
        if 'scaffold_balances' not in journal.data:
            report = await dashboard('02', 'Verified')
            assert report['counter']['covenantId'] == successor['covenantId'] and report['counter']['rejected']
            await workspace()
            close = await execute('counter-close', 'close', point=successor['outpoint'])
            assert close['created'][0]['address'] == owner and close['created'][0]['kas'] == '300000000'
            await sweep({'owner': owner}, 'scaffold')
        report = await dashboard('02', 'Completed')
        assert report['counter']['returned']
        assert await js('JSON.parse(localStorage.getItem("speedrun-kaspa/progress/v1"))["02"] === 4')
        journal.set('completion', {'00': True, '01': True, '02': True})


if __name__ == '__main__':
    asyncio.run(main())
