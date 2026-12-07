import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8802}"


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
                result = await observe(lambda: browser_api('orderbook/' + action), lambda r: r['status'] == 200)
            else:
                result = await browser_api('orderbook/' + action, body)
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
                response = await browser_api('orderbook/status')
                if response['status'] != 200:
                    return response
                state = response['body']
                items = {item['outpoint']: item for item in state['live']}
                active = [record for record in state['history'] if record.get('confirmation', {}).get('state') == 'accepted']
                spent = {record.get('spent') for record in active}
                if not {item['outpoint'] for item in row['outputs']} <= (items.keys() | spent):
                    return {}
                if sum(item['quantity'] for item in items.values()) != 1000:
                    return {}
                if row.get('spent'):
                    previous = next(item for record in active for item in record['outputs'] if item['outpoint'] == row['spent'])
                    if any(item['outpoint'] == row['spent'] for item in (await account(previous['address']))['utxos']):
                        return {}
                return {'ready': True}
            approval = await accepted(row['txid'])
            await observe(read, lambda result: result.get('ready'))
            if row.get('paid') and not journal.data.get('balances'):
                outpoint = row['txid'] + ':' + str(row['paymentIndex'])
                await observe(lambda: account(row['seller']), lambda account_row:
                    any(item['outpoint'] == outpoint and item['amount'] == row['paid'] for item in account_row['utxos']))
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
                tests[label] = await browser_api('orderbook/' + action, body)
                journal.set('negative', tests)
            result = tests[label]
            print(label, result, flush=True)
            assert result['status'] == expected and (expected != 200 or result['body'].get('state') == 'node-rejected'), result

        await page('/orderbook', 'document.querySelector("#book-wallet")?.textContent.length>0')
        has_wallet = await js('document.querySelector("#book-wallet").textContent.includes("expires")')
        if not has_wallet:
            if journal.data:
                raise RuntimeError('Existing wallet session is unavailable; refusing to recreate it.')
            await wallet()
            await page('/orderbook', 'document.querySelector("#book-wallet")?.textContent.includes("expires")')
        state = await request('status')
        if not state['balances']:
            if journal.data:
                raise RuntimeError('Existing participants are unavailable.')
            state = await request('generate', {})
        participants = {role: entry['address'] for role,entry in state['balances'].items()}
        if journal.data.get('roles', participants) != participants:
            raise RuntimeError('Wallet session does not match the journal.')
        journal.set('roles', participants)
        if not journal.data.get('funding'):
            await negative('unfunded', 'mint', {}, 409)
        for role, amount in [('issuer', 12), ('alice', 8), ('bob', 225), ('carol', 65)]:
            await fund(role, participants[role], amount)
        await page('/orderbook', 'document.querySelector("#book-wallet")?.textContent.includes("expires")')
        reserve = (await step('mint', 'mint', {}))['outputs'][0]
        for scenario in ('A', 'C', 'D', 'E', 'F'):
            allocated = await step(scenario+'-allocate', 'allocate', {'outpoint':reserve['outpoint'],'role':'alice','amount':'100'})
            reserve = allocated['outputs'][1]
            order = await step(scenario+'-place', 'place', {'outpoint':allocated['outputs'][0]['outpoint'],'price':'0.5'})
            listed = order['outputs'][0]
            request_body = {'outpoint':listed['outpoint'],'role':'bob','amount':'100'}
            if scenario == 'A':
                if 'A-fill' not in journal.data['transactions']:
                    for case in ('underpay','redirect','omit','inflate','wrongid','cancel','remainder','reprice'):
                        fixture = {**request_body, 'scenario':case}
                        if case in ('remainder','reprice'): fixture['amount']='30'
                        await negative(case,'test',fixture,200)
                    await negative('zero-quantity','fill',{**request_body,'amount':'0'},400)
                    await negative('negative-quantity','fill',{**request_body,'amount':'-1'},400)
                result = await step('A-fill','fill',request_body)
                assert result['paid']=='5000000000' and result['outputs'][0]['quantity']==100
            elif scenario == 'C':
                result = await step('C-cancel','cancel',request_body)
                assert result['outputs'][0]['role']=='alice' and result['status']=='Cancelled'
            elif scenario == 'D':
                original = listed['orderId']
                for amount, remaining in [(30,70),(20,50),(50,0)]:
                    result = await step(f'D-fill-{amount}','fill',{**request_body,'amount':str(amount),'outpoint':listed['outpoint']})
                    assert int(result['paid'])==amount*50_000_000 and result['orderId']==original
                    if remaining:
                        listed=result['outputs'][1]
                        assert listed['quantity']==remaining and listed['orderId']==original
            else:
                key='race-'+scenario
                if key not in journal.data:
                    journal.set(key, {'pending': listed['outpoint']})
                    journal.set(key,await request('race' if scenario=='E' else 'racecancel',request_body))
                race=journal.data[key]
                assert sum(item['accepted'] for item in race['results'])==1 and any(item.get('rejected') for item in race['results']),race
                await verify(next(item['record'] for item in race['results'] if item['accepted']))
            await negative(scenario+'-stale','fill',request_body,409)
        final = await request('status')
        assert not final['orders']
        journal.set('remaining',final['live'])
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
