import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8800}"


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
                result = await observe(lambda: browser_api('swap/' + action), lambda r: r['status'] == 200)
            else:
                result = await browser_api('swap/' + action, body)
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
            async def read():
                response = await browser_api('swap/status')
                if response['status'] != 200:
                    return response
                state = response['body']
                items = {item['outpoint']: item for item in state['live']}
                required = {item['outpoint'] for item in row['outputs']}
                # Earlier outputs may already be spent on replay. Their consuming transaction must be recorded.
                spent = {point for record in state['history'] if record.get('confirmation', {}).get('state') == 'accepted'
                         for point in record['spent']}
                if not required <= (items.keys() | spent) or any(point in items for point in row['spent']):
                    return {}
                recorded = {out['outpoint']: out for record in state['history'] for out in record['outputs']}
                for point in row['spent']:
                    previous = recorded[point]
                    if any(item['outpoint'] == point for item in (await account(previous['address']))['utxos']):
                        return {}
                for symbol in {item['symbol'] for item in items.values()}:
                    if sum(item['quantity'] for item in items.values() if item['symbol'] == symbol) != 1000:
                        return {}
                return {'ready': True}
            approval = await accepted(row['txid'])
            await observe(read, lambda result: result.get('ready'))
            if row.get('payment'):
                account_row = await account(row['payment'])
                outpoint = row['txid'] + ':' + str(len(row['outputs']))
                if not journal.data.get('balances'):
                    assert any(item['outpoint'] == outpoint and item['amount'] == '5000000000' for item in account_row['utxos'])
            print(row['action'], row['txid'], row['mass'], row['fee'], approval['state'], flush=True)

        async def step(label, name, body):
            steps = journal.data.get('transactions', {})
            if label not in steps:
                steps[label] = {'pending': name}
                journal.set('transactions', steps)
                steps[label] = await request(name, body)
                journal.set('transactions', steps)
            row = steps[label]
            if 'txid' not in row:
                raise RuntimeError(f'Pending mutation {label}. Reconcile the public app history before resuming.')
            await verify(row)
            return row

        async def negative(label, action, body, expected):
            tests = journal.data.get('negative', {})
            if label not in tests:
                tests[label] = await browser_api('swap/' + action, body)
                journal.set('negative', tests)
            result = tests[label]
            print(label, result, flush=True)
            assert result['status'] == expected and (expected != 200 or result['body'].get('state') == 'node-rejected'), result

        async def trade(label, mode):
            steps = journal.data.get('transactions', {})
            if label not in steps:
                payload = {'mode': mode, 'taker': 'bob'}
                draft = await request('plan', payload)
                params = {'txid': draft['txid']}
                await request('signalice', params)
                if mode == 'kas':
                    await negative('single-approval', 'execute', params, 409)
                await request('signbob', params)
            else:
                params = {}
            return await step(label, 'execute', params)

        await page('/atomic-swap', 'document.querySelector("#swap-wallet")?.textContent.length>0')
        has_wallet = await js('document.querySelector("#swap-wallet").textContent.includes("expires")')
        if not has_wallet:
            if journal.data:
                raise RuntimeError('Existing wallet session is unavailable; refusing to recreate it.')
            await wallet()
            await page('/atomic-swap', 'document.querySelector("#swap-wallet")?.textContent.includes("expires")')
        state = await request('status')
        if not state['roles']:
            if journal.data:
                raise RuntimeError('Existing participants are unavailable.')
            state = await request('generate', {})
        participants = {role: entry['address'] for role,entry in state['roles'].items()}
        if journal.data.get('roles', participants) != participants:
            raise RuntimeError('Wallet session does not match the journal.')
        journal.set('roles', participants)
        for role, amount in [('issuer', 9), ('bob', 65), ('carol', 60)]:
            await fund(role, participants[role], amount)
        await page('/atomic-swap', 'document.querySelector("#swap-wallet")?.textContent.includes("expires")')
        await step('ket-genesis', 'deploy', {'symbol': 'KET'})
        await step('ket-a', 'distribute', {'symbol': 'KET'})
        if 'swap-kas' not in journal.data['transactions']:
            for case in ('inflation', 'wrongid', 'missing', 'changed'):
                await negative(case, 'test', {'mode': 'kas', 'scenario': case}, 200)
        kas_swap = await trade('swap-kas', 'kas')
        assert kas_swap['outputs'][0]['role'] == 'bob' and kas_swap['outputs'][0]['quantity'] == 100
        keu = await step('keu-genesis', 'deploy', {'symbol': 'KEU'})
        assert keu['outputs'][0]['covenantId'] != kas_swap['outputs'][0]['covenantId']
        await step('ket-b', 'distribute', {'symbol': 'KET'})
        await step('keu-b', 'distribute', {'symbol': 'KEU'})
        paired = await trade('swap-token', 'token')
        assert [(r['symbol'], r['role'], r['quantity']) for r in paired['outputs']] == [('KET', 'bob', 100), ('KEU', 'alice', 200)]
        await step('ket-c', 'distribute', {'symbol': 'KET'})
        if 'race' not in journal.data:
            journal.set('race', {'pending': True})
            journal.set('race', await request('race', {'mode': 'kas', 'taker': 'carol'}))
        race = journal.data['race']
        assert sum(row['accepted'] for row in race['results']) == 1 and any(row.get('rejected') for row in race['results'])
        await verify(next(row['record'] for row in race['results'] if row['accepted']))
        returns = journal.data.get('returns', {})
        for role, address in participants.items():
            for _ in range(20):
                if int((await account(address))['total']) == 0:
                    break
                if 'pending' in returns:
                    raise RuntimeError('Pending sweep. Reconcile before continuing.')
                journal.set('returns', {**returns, 'pending': role})
                tx = await request('sweep', {'role': role})
                returns[tx['txid']] = tx
                journal.set('returns', returns)
                await accepted(tx['txid'])
        balances = {role: (await account(address))['total'] for role, address in participants.items()}
        journal.set('balances', balances)
        journal.set('remaining', (await request('status'))['live'])
        assert not any(int(value) for value in balances.values()), balances
        print('Normal KAS balances', balances, flush=True)


asyncio.run(main())
