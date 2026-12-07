import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8820}"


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

        async def step(label, action, body):
            rows = journal.data.get('steps', {})
            if label not in rows:
                rows[label] = {'pending': action}
                journal.set('steps', rows)
                rows[label] = await request(action, body)
                journal.set('steps', rows)
            row = rows[label]
            if not row.get('txid'):
                raise RuntimeError(f'Pending {label}. Reconcile TXID before resuming.')
            await accepted(row['txid'])
            await observe(lambda: request('status'), lambda state: sum(item['quantity'] for item in state['live']) == 1000)
            print(label, row['txid'], row['mass'], row['fee'], flush=True)
            return row

        async def check_output(label, txid, index, address, amount):
            checked = journal.data.get('checked', [])
            if label not in checked:
                await observe(lambda: account(address), lambda result:
                    any(item['outpoint'] == f'{txid}:{index}' and item['amount'] == amount for item in result['utxos']))
                journal.set('checked', checked + [label])

        await page('/orderbook', 'Boolean(document.querySelector("#book-bid"))')
        data = await request('status')
        if not data.get('balances'):
            if journal.data.get('roles'):
                raise RuntimeError('Original session expired.')
            await wallet()
            data = await request('generate', {})
        roles = {role: item['address'] for role, item in data['balances'].items()}
        if journal.data.get('roles') and journal.data['roles'] != roles:
            raise RuntimeError('Keep the original wallet session.')
        journal.set('roles', roles)
        for role, amount in [('issuer', 5), ('alice', 4), ('bob', 15), ('carol', 10)]:
            await fund(role, roles[role], amount)

        minted = await step('mint', 'mint', {})
        first = await step('allocate 20', 'allocate', dict(outpoint=minted['outpoint'], role='alice', amount='20'))
        ask = await step('place 20', 'place', dict(outpoint=first['outpoint'], price='0.5'))
        partly = await step('legacy partial 5', 'fill', dict(outpoint=ask['outpoint'], role='carol', amount='5'))
        assert partly['outputs'][1]['quantity'] == 15
        listing = partly['outputs'][1]['outpoint']
        bid = await step('bid on remaining 15', 'bid', dict(outpoint=listing, role='bob'))
        await check_output('locked bid', bid['txid'], 0, bid['bid']['address'], bid['bid']['kas'])
        for scenario in ('refund', 'recipient', 'payment', 'asset'):
            checks = journal.data.get('rejections', {})
            if scenario not in checks:
                result = await request('testbid', dict(bidId=bid['bidId'], scenario=scenario))
                assert result['state'] == 'node-rejected', result
                checks[scenario] = result
                journal.set('rejections', checks)
            print('node rejected', scenario, checks[scenario]['txid'], flush=True)
        match = await step('atomic match', 'match', dict(bidId=bid['bidId']))
        assert match['outputs'][0]['role'] == 'bob' and match['outputs'][0]['quantity'] == 15
        assert match['covenantId'] == minted['covenantId']
        await check_output('seller payout', match['txid'], 1, roles['alice'], '750000000')
        await check_output('buyer fee reserve refund', match['txid'], 2, roles['bob'], '100000000')
        for coin in (bid['bid'], partly['outputs'][1]):
            await observe(lambda: account(coin['address']), lambda result:
                all(item['outpoint'] != coin['outpoint'] for item in result['utxos']))
        duplicate = await browser_api('orderbook/match', dict(bidId=bid['bidId']))
        assert duplicate['status'] == 409

        second = await step('allocate 10', 'allocate', dict(outpoint=first['outputs'][1]['outpoint'], role='alice', amount='10'))
        ask2 = await step('place 10', 'place', dict(outpoint=second['outpoint'], price='0.5'))
        bid2 = await step('bid on 10', 'bid', dict(outpoint=ask2['outpoint'], role='carol'))
        await step('legacy cancel', 'cancel', dict(outpoint=ask2['outpoint']))
        stale = await request('status')
        if 'refund stale bid' not in journal.data['steps']:
            assert any(item['id'] == bid2['bidId'] and item['status'] == 'Stale' for item in stale['bids'])
            rejected = await browser_api('orderbook/match', dict(bidId=bid2['bidId']))
            assert rejected['status'] == 409
        cancelled = await step('refund stale bid', 'cancelbid', dict(bidId=bid2['bidId']))
        await check_output('bid total refund', cancelled['txid'], 0, roles['carol'], bid2['bid']['kas'])
        final = await request('status')
        assert {item['status'] for item in final['bids']} == {'Filled', 'Cancelled'}
        journal.set('remaining', final['live'])
        await page('/orderbook', 'document.querySelector("#book-buyhistory")?.textContent.includes("cancelbid")')
        assert await js('document.querySelector("#book-depth").textContent.includes("Best bid")')
        for role, address in roles.items():
            for number in range(12):
                key = f'return {role} {number}'
                rows = journal.data.get('returns', {})
                if key not in rows:
                    if int((await account(address))['total']) == 0:
                        break
                    rows[key] = {'pending': True}
                    journal.set('returns', rows)
                    rows[key] = await request('sweep', {'role': role})
                    journal.set('returns', rows)
                row = rows[key]
                assert row.get('txid'), f'Pending {key}'
                await accepted(row['txid'])
                await observe(lambda: account(address), lambda ledger:
                    all(item['outpoint'] != row['spent'] for item in ledger['utxos']))
            else:
                raise RuntimeError(f'Unresolved balance {role}')
        balances = {role: (await account(address))['total'] for role, address in roles.items()}
        assert not any(int(value) for value in balances.values())
        journal.set('balances', balances)
        print('normal KAS zero, bids fully spent', flush=True)


if __name__ == '__main__':
    asyncio.run(main())
