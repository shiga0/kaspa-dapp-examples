import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8850}"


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
                result = await observe(lambda: browser_api(action if '/' in action else sample + '/' + action), lambda r: r['status'] == 200)
            else:
                result = await browser_api(action if '/' in action else sample + '/' + action, body)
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
                tests[label] = await browser_api(action if '/' in action else sample + '/' + action, body)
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

        async def dashboard():
            await page('/scaffold', 'document.querySelector("#node")?.textContent.includes("devnet")')

        async def visit_template(name, value):
            await dashboard()
            await js(f'document.querySelector("#template").value={json.dumps(name)}; document.querySelector("#template").dispatchEvent(new Event("change")); document.querySelector("#parameter").value={json.dumps(value)}')

        async def lifecycle(label, name, operation, value=None, current=None, ui=False):
            steps = journal.data.get('transactions', {})
            if label in steps:
                return await step(label, 'submit', {})
            params = {'template': name, 'operation': operation, 'value': value, 'outpoint': current}
            if ui:
                await visit_template(name, value or '0')
                await js(f'document.querySelector("#{operation}").click()')
                await wait('!document.querySelector("#sign").disabled')
                draft = (await request('status'))['draft']
            else:
                draft = await request('preview', params)
            assert not draft['signed'] and draft['fingerprint'] and draft['outputs'] and int(draft['fee']) > 0
            token = {'id': draft['id'], 'txid': draft['txid']}
            await negative(label + '-unsigned', 'submit', token, 409)
            if ui:
                await js('document.querySelector("#sign").click()')
                await wait('!document.querySelector("#submit").disabled')
                signed = (await request('status'))['draft']
            else:
                signed = await request('sign', token)
            assert signed['signed'] and signed['txid'] == draft['txid'] and signed['fingerprint'] == draft['fingerprint']
            await negative(label + '-other-txid', 'submit', {**token, 'txid': 'ab' * 32}, 409)
            if not ui:
                return await step(label, 'submit', token)
            journal.set('transactions', {**steps, label: {'pending': 'submit'}})
            await js('document.querySelector("#submit").click()')
            txid = await wait('document.querySelector("#status").textContent.match(/^[0-9a-f]{64}/)?.[0]')
            assert txid == draft['txid']
            row = next(row for row in (await request('status'))['history'] if row['txid'] == txid)
            steps[label] = row
            journal.set('transactions', steps)
            await verify(row)
            return row

        await dashboard()
        state = await request('status')
        assert state['indexed']['state'] == 'verified'
        if not state['ledger']:
            assert not journal.data, 'Expected the original Scaffold session.'
            await wallet()
            await dashboard()
            state = await request('status')
        address = state['ledger']['address']
        assert journal.data.get('owner', address) == address
        journal.set('owner', address)
        if 'owner' not in journal.data.get('funding', {}):
            await negative('insufficient-before-funding', 'preview', {'template':'counter','operation':'genesis','value':'0'}, 409)
        await fund('owner', address, 9)

        await visit_template('counter', '0')
        await js('document.querySelector("#compile").click()')
        await wait('document.querySelector("#artifact").textContent.includes("2.1.0")')
        initial = await lifecycle('counter-genesis', 'counter', 'genesis', '0', ui=True)
        live = initial['created'][0]
        assert live['state']['count'] == 0 and live['kas'] == '300000000'
        for name in ('signature', 'successor', 'amount', 'covenant'):
            await negative(name, 'test', {'template': 'counter', 'outpoint': live['outpoint'], 'scenario': name})
        row = await lifecycle('counter-increment', 'counter', 'increment', '1', live['outpoint'], ui=True)
        assert row['created'][0]['state']['count'] == 1 and row['created'][0]['covenantId'] == live['covenantId']
        current = row['created'][0]
        await negative('stale', 'preview', {'template':'counter','operation':'increment','value':'1','outpoint':live['outpoint']}, 409)
        closed = await lifecycle('counter-close', 'counter', 'close', current=current['outpoint'])
        assert closed['created'][0]['address'] == address and closed['created'][0]['kas'] == '300000000'

        held = (await lifecycle('timelock-genesis', 'timelock', 'genesis', '300'))['created'][0]
        await negative('early-close', 'preview', {'template':'timelock','operation':'close','outpoint':held['outpoint']}, 409)
        if 'timelock-close' not in journal.data.get('transactions', {}):
            await observe(lambda: request('status'), lambda result:
                any(item['outpoint'] == held['outpoint'] and item['live'] and int(item['readyDaa']) <= int(result['node']['daa'])
                    for item in result['active']), seconds=180)
        closed = await lifecycle('timelock-close', 'timelock', 'close', current=held['outpoint'])
        assert closed['created'][0]['address'] == address and closed['created'][0]['kas'] == '300000000'
        assert not (await request('status'))['active']
        await sweep({'owner': address}, 'scaffold')


if __name__ == '__main__':
    asyncio.run(main())
