import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8809}"


async def main():
    journal = PublicJournal(sys.argv[2])
    with urllib.request.urlopen(f"http://127.0.0.1:{int(sys.argv[1])}/json/list", timeout=10) as res:
        target = next(item["webSocketDebuggerUrl"] for item in json.load(res) if item["type"] == "page")
    if not target.startswith("ws://127.0.0.1:"):
        raise RuntimeError("Use a local verification browser.")
    async with connect(target) as ws:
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
        async def js(code):
            r = await call('Runtime.evaluate', expression=code, returnByValue=True)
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
            opts=json.dumps({'method':'POST','headers':{'Content-Type':'application/json'},'body':json.dumps(body)}) if body is not None else '{}'
            await js(f'window.apiResult=null; fetch({endpoint},{{...{opts},signal:AbortSignal.timeout(10000)}}).then(async r=>window.apiResult={{status:r.status,body:await r.json()}}).catch(()=>window.apiResult={{status:502,body:{{}}}})')
            return await wait('window.apiResult')
        async def accepted(txid):
            return (await observe(lambda: browser_api('acceptance?txid=' + txid), lambda result:
                result['status'] == 200 and result['body']['state'] == 'accepted'))['body']

        async def request(action, body=None):
            if body is None:
                result = await observe(lambda: browser_api('composability/' + action), lambda r: r['status'] == 200)
            else:
                result = await browser_api('composability/' + action, body)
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

        async def verify(row):
            await accepted(row['txid'])

            async def inspect():
                status = await request('status')
                available = {item['outpoint'] for item in status['utxos']}
                confirmed = [item for item in status['history'] if item.get('confirmation', {}).get('state') == 'accepted']
                spent = {point for item in confirmed for point in item['spent']}
                if status['total'] != 1000 or status['tokenId'] != row['covenantId']:
                    return {}
                if not {item['outpoint'] for item in row['outputs']} <= (available | spent):
                    return {}
                for point in row['spent']:
                    previous = next(item for operation in confirmed for item in operation['outputs'] if item['outpoint'] == point)
                    if any(item['outpoint'] == point for item in (await account(previous['address']))['utxos']):
                        return {}
                return {'ready': True}

            await observe(inspect, lambda result: result.get('ready'))
            print(row['action'], row['txid'], row['mass'], row['fee'], flush=True)

        async def step(label, action, body):
            steps = journal.data.get('transactions', {})
            if label not in steps:
                steps[label] = {'pending': action}
                journal.set('transactions', steps)
                steps[label] = await request(action, body)
                journal.set('transactions', steps)
            row = steps[label]
            if not row.get('txid'):
                raise RuntimeError(f'Pending {label}. Reconcile the public TXID before resuming.')
            await verify(row)
            return row

        async def reject(label, action, body):
            checks = journal.data.get('rejections', {})
            if label not in checks:
                result = await request(action, body)
                assert result['state'] == 'node-rejected', result
                checks[label] = result
                journal.set('rejections', checks)
            print('node-rejected', label, checks[label]['txid'], flush=True)

        await page('/asset-composability', 'document.querySelector("#ket-heading")?.textContent === "Asset Composability"')
        data = await request('status')
        if not data.get('roles'):
            if journal.data.get('roles'):
                raise RuntimeError('Original browser session expired.')
            await wallet()
            data = await request('generate', {})
        roles = {role: row['address'] for role, row in data['roles'].items()}
        if journal.data.get('roles') and roles != journal.data['roles']:
            raise RuntimeError('Keep the original wallet session.')
        journal.set('roles', roles)
        for label, role, amount in [('issuer', 'issuer', 5), ('alice', 'alice', 3), ('bob', 'bob', 3),
                                    ('Carol exact payment', 'carol', '2.08'), ('Carol fees', 'carol', 3)]:
            await fund(label, roles[role], amount)

        if not (await request('status'))['deployed']:
            await request('deploy', {})
        minted = await step('mint', 'mint', {})
        initial = minted['outpoint']
        alice = await step('issuer sends 600', 'transfer', dict(inputs=[initial], recipient='alice', quantity='600'))
        bob = await step('Alice sends 200', 'transfer', dict(inputs=[alice['outpoint']], recipient='bob', quantity='200'))
        split = await step('Bob splits', 'split', dict(inputs=[bob['outpoint']], quantity='100'))
        funding = journal.data['funding']['Carol exact payment']['txid'] + ':0'
        terms = dict(inputs=[split['outpoint']], funding=funding)
        for label, action in [('wrong signature', 'testowner'), ('increase', 'testmint'), ('decrease', 'testburn'), ('id replacement', 'testid')]:
            await reject(label, action, terms)
        for scenario in ['destination', 'amount']:
            await reject(scenario, 'testswap', {**terms, 'scenario': scenario})
        settled = await step('settled', 'swap', terms)
        assert settled['payment'] == '200000000' and settled['payee'] == roles['bob']
        assert settled['outputs'][0]['quantity'] == 100 and settled['outputs'][0]['role'] == 'carol'
        assert not any(item['outpoint'] == funding for item in (await account(roles['carol']))['utxos'])
        if not journal.data.get('payment_checked'):
            await observe(lambda: account(roles['bob']), lambda ledger:
                any(item['outpoint'] == settled['txid'] + ':1' and item['amount'] == settled['payment'] for item in ledger['utxos']))
            journal.set('payment_checked', True)
        replay = await browser_api('composability/swap', terms)
        assert replay['status'] == 409, replay
        unknown = await browser_api('composability/transfer', dict(inputs=['ff' * 32 + ':0'], recipient='alice', quantity='1'))
        assert unknown['status'] == 409, unknown
        remint = await browser_api('composability/mint', {})
        assert remint['status'] == 409, remint
        received = await step('Carol sends exchanged KCT', 'transfer', dict(inputs=[settled['outpoint']], recipient='alice', quantity='100'))
        await step('Alice merges', 'merge', dict(inputs=[received['outpoint'], bob['outputs'][1]['outpoint']], recipient='alice'))
        final = await request('status')
        actual = {role: sum(item['quantity'] for item in final['utxos'] if item['role'] == role) for role in roles}
        assert actual == {'issuer': 400, 'alice': 500, 'bob': 100, 'carol': 0}, actual
        assert all(item['covenantId'] == minted['covenantId'] and item['kas'] == '100000000' for item in final['utxos'])
        journal.set('remaining', final['utxos'])
        await page('/asset-composability', 'document.querySelector("#ket-id")?.textContent.includes("1000 KCT")')
        assert await js('document.querySelector("#ket-history").textContent.includes("KAS settlement")')
        await page('/token', 'document.querySelector("#ket-id")?.textContent.includes("No token issuance")')
        assert await js('document.querySelector("#ket-composability").hidden')

        returns = journal.data.get('returns', {})
        for role, address in roles.items():
            for _ in range(10):
                if int((await account(address))['total']) == 0:
                    break
                if 'pending' in returns:
                    raise RuntimeError('Pending sweep. Reconcile before continuing.')
                journal.set('returns', {**returns, 'pending': role})
                row = await request('sweep', {'role': role})
                returns[row['txid']] = row
                journal.set('returns', returns)
                await accepted(row['txid'])
        balances = {role: (await account(address))['total'] for role, address in roles.items()}
        assert not any(int(value) for value in balances.values()), balances
        journal.set('balances', balances)
        print('KCT totals', actual, 'Normal KAS balances', balances, flush=True)


if __name__ == '__main__':
    asyncio.run(main())
