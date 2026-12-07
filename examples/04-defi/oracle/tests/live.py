import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8826}"
sample = "oracle"
page_path = "/oracle"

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
            opts=json.dumps({'method':'POST','headers':{'Content-Type':'application/json'},'body':json.dumps(body)}) if body is not None else '{}'
            result = await js(f'fetch({endpoint},{{...{opts},signal:AbortSignal.timeout(10000)}}).then(async r=>({{status:r.status,body:await r.json()}})).catch(()=>({{status:502,body:{{}}}}))', promise=True)
            return result or {'status':502,'body':{}}
        async def accepted(txid):
            return (await observe(lambda: browser_api('acceptance?txid=' + txid), lambda result:
                result['status'] == 200 and result['body'].get('state') == 'accepted'))['body']

        async def request(action, body=None):
            if body is None:
                result = await observe(lambda: browser_api(sample + '/' + action), lambda r: r['status'] == 200)
            else:
                result = await browser_api(sample + '/' + action, body)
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
            for outpoint in row['spent']:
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
                tests[label] = await browser_api(sample + '/' + action, body)
                journal.set('negative', tests)
            result = tests[label]
            print(label, result, flush=True)
            assert result['status'] == expected and (expected != 200 or result['body'].get('state') == 'node-rejected'), result

        async def sweep(roles):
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
            balances = {role:(await account(address))['total'] for role,address in roles.items()}
            assert set(balances.values()) == {'0'}, balances
            journal.set('balances', balances)
            print('All protected and ordinary principal recovered', balances, flush=True)

        await page(page_path, 'document.querySelector("#oracle-wallet")?.textContent.length>0')
        if not await js('document.querySelector("#oracle-wallet").textContent.includes("expires")'):
            if journal.data:
                raise RuntimeError('Existing wallet session is unavailable.')
            await wallet()
            await page(page_path, 'document.querySelector("#oracle-wallet")?.textContent.includes("expires")')
        state = await request('status')
        if not state['roles']:
            if journal.data:
                raise RuntimeError('Existing participants are unavailable.')
            await js('document.querySelector("#oracle-generate").click()')
            await wait('document.querySelectorAll("#oracle-roles li").length === 6')
            state = await request('status')
        roles = state['roles']
        assert journal.data.get('roles', roles) == roles
        journal.set('roles', roles)

        if '--recover-only' in sys.argv[4:]:
            if int((await account(roles['aggregator']))['total']) < 100_000_000:
                await fund('recovery-fees', roles['aggregator'], 2)
            await page(page_path, 'document.querySelector("#oracle-wallet")?.textContent.includes("expires")')
            for item in (await request('status'))['payments']:
                await step('recovery-' + item['outpoint'], 'refund', {'payment':item['outpoint']})
            remaining = (await request('status')).get('feed')
            if remaining:
                await step('recovery-feed', 'close', {'outpoint':remaining['outpoint']})
            assert not (await request('status'))['payments']
            await sweep(roles)
            return

        if '--sweep-only' in sys.argv[4:]:
            await sweep(roles)
            return

        if '--threshold-only' in sys.argv[4:]:
            await fund('aggregator', roles['aggregator'], 5)
            await page(page_path, 'document.querySelector("#oracle-wallet")?.textContent.includes("expires")')
            feed = (await step('initialize','initialize',{'price':'5000000'}))['created'][0]
            for label, threshold, minimum in [('price-only','4000000','1'), ('round-only','6000000','2')]:
                payment = (await step(label,'lock',{'outpoint':feed['outpoint'],
                    'threshold':threshold,'minimumRound':minimum}))['created'][0]
                await negative(label,'test',{'scenario':'condition','outpoint':feed['outpoint'],
                    'payment':payment['outpoint']})
                await step(label+'-refund','refund',{'payment':payment['outpoint']})
            await step('close','close',{'outpoint':feed['outpoint']})
            await sweep(roles)
            return

        reports = journal.data.get('reports')
        if not reports:
            reports = [await request('sign', {'role': role, 'round':'1', 'price': str(price)})
                       for role, price in [('a', 5000000), ('b', 5100000), ('c', 20000000)]]
            assert (await request('aggregate', {'round':'1', 'reports':reports}))['median'] == 5100000
            journal.set('reports', reports)
            for name, fields in [('tamper', {'price': 12345}),('signature', {'signature':'00'*64}),
                                 ('network', {'network':'testnet'}),('pair', {'pair':'KAS/EUR'}),
                                 ('scale', {'scale':100}),('oracle', {'oracle':'fe'*32}),
                                 ('round', {'round':2}),('stale', {'observed':1}),
                                 ('future', {'observed':4102444799})]:
                await negative('report-'+name,'aggregate',{'round':'1','reports':[{**reports[0],**fields},*reports[1:]]},400)
            await negative('report-duplicate','aggregate',{'round':'1','reports':[reports[0],reports[0],reports[2]]},400)
        for role, amount in [('aggregator', 10), ('a', 2), ('b', 2)]:
            await fund(role, roles[role], amount)
        await page(page_path, 'document.querySelector("#oracle-wallet")?.textContent.includes("expires")')
        feed = (await step('initialize','initialize',{'price':'5000000'}))['created'][0]
        init = feed
        assert (init['price'], init['round'], init['kas']) == (5000000, 1, '100000000')
        lock = {'outpoint':feed['outpoint'], 'threshold':'4000000', 'minimumRound':'3'}
        payment_a = (await step('payment-a','lock',lock))['created'][0]
        payment_b = (await step('payment-b','lock',lock))['created'][0]
        pay = {'outpoint':feed['outpoint'], 'payment':payment_a['outpoint']}
        if 'round-2' not in journal.data['transactions']:
            await negative('threshold-app','pay',pay,409)
            await negative('threshold-node','test',{**pay,'scenario':'condition'})
            group = {'outpoint':feed['outpoint'],'price':'5200000','approvals':['a','b']}
            for case in ('rollback','price','principal','duplicate','signature','id'):
                await negative(case,'test',{**group,'scenario':case})
            await negative('approvals','publish',{**group,'approvals':['a']},400)
        update = {'outpoint':feed['outpoint'],'price':'5200000','approvals':['a','b']}
        feed = (await step('round-2','publish',update))['created'][0]
        await negative('spent-update','publish',update,409)
        feed = (await step('round-3','publish',{'outpoint':feed['outpoint'],'price':'4800000','approvals':['a','c']}))['created'][0]
        if 'race' not in journal.data:
            journal.set('race', {'pending':feed['outpoint']})
            journal.set('race',await request('race',{'outpoint':feed['outpoint'],'price':'3900000','approvals':['b','c']}))
        race = journal.data['race']
        assert isinstance(race,list), 'Reconcile unknown competing submissions.'
        assert sorted(item['state'] for item in race) == ['node-rejected','submitted']
        winner = next(item['record'] for item in race if item['state']=='submitted')
        await verify(winner)
        feed = winner['created'][0]
        assert feed['round'] == 4 and feed['price'] in (3900000,3900001)
        assert feed['covenantId'] == init['covenantId']
        clone = (await step('clone','clone',{'outpoint':feed['outpoint']}))['created'][0]
        assert clone['script'] == feed['script'] and clone['covenantId'] != feed['covenantId']
        pay = {'outpoint':feed['outpoint'], 'payment':payment_a['outpoint']}
        if 'pay-a' not in journal.data['transactions']:
            await negative('same-script-fake-genesis','test',{**pay,'scenario':'genesis','clone':clone['outpoint']})
            await negative('beneficiary','test',{**pay,'scenario':'recipient'})
            await negative('amount','test',{**pay,'scenario':'amount'})
        old_feed = feed
        paid = await step('pay-a','pay',pay)
        feed = paid['created'][0]
        assert paid['created'][1]['address'] == roles['consumer']
        assert feed['script'] == old_feed['script'] and feed['round'] == old_feed['round'] and feed['kas'] == old_feed['kas']
        await negative('spent-feed','pay',pay,409)
        await negative('spent-payment','pay',{**pay,'outpoint':feed['outpoint']},409)
        feed = (await step('pay-b','pay',{'outpoint':feed['outpoint'],'payment':payment_b['outpoint']}))['created'][0]
        refund = (await step('lock-refund','lock',{**lock,'outpoint':feed['outpoint']}))['created'][0]
        await step('refund','refund',{'payment':refund['outpoint']})
        await step('close-clone','closeclone',{'clone':clone['outpoint']})
        await step('close','close',{'outpoint':feed['outpoint']})
        final = await request('status')
        assert not final.get('feed') and not final['payments']
        await sweep(roles)


if __name__ == '__main__':
    asyncio.run(main())
