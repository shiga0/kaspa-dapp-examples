import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

advanced = "--advanced" in sys.argv[3:]
port = int(sys.argv[4]) if len(sys.argv) > 4 and sys.argv[4].isdigit() else (8822 if advanced else 8804)
app = f"http://127.0.0.1:{port}"
sample = "advancedamm" if advanced else "amm"
page_path = "/advanced-amm" if advanced else "/amm"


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

        async def verify(row):
            verified = journal.data.get('verified', {})
            if row['txid'] in verified:
                return
            async def read():
                response = await browser_api(sample + '/status')
                if response['status'] != 200:
                    return response
                state = response['body']
                items = {item['outpoint']: item for item in state['live']}
                active = [record for record in state['history'] if record.get('confirmation', {}).get('state') == 'accepted']
                spent = {point for record in active for point in record.get('spent', [])}
                if not {item['outpoint'] for item in row['outputs']} <= (items.keys() | spent):
                    return {}
                if sum(item['quantity'] for item in items.values()) != 10000:
                    return {}
                for point in row.get('spent', []):
                    previous = next(item for record in active for item in record['outputs'] if item['outpoint'] == point)
                    if any(item['outpoint'] == point for item in (await account(previous['address']))['utxos']):
                        return {}
                if row.get('before') and int(row['after']) < int(row['before']):
                    raise RuntimeError('Constant product fell.')
                return {'ready': True}
            approval = await accepted(row['txid'])
            await observe(read, lambda result: result.get('ready'))
            if row.get('payment') and (row.get('recipient') or row.get('trader')):
                outpoint = row['txid'] + ':' + str(row.get('paymentIndex', 1))
                recipient = row.get('recipient') or journal.data['roles'][row['trader']]
                await observe(lambda: account(recipient), lambda ledger:
                    any(item['outpoint'] == outpoint and item['amount'] == row['payment'] for item in ledger['utxos']))
            journal.set('verified', {**verified, row['txid']: approval})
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
                tests[label] = await browser_api(sample + '/' + action, body)
                journal.set('negative', tests)
            result = tests[label]
            print(label, result, flush=True)
            assert result['status'] == expected and (expected != 200 or result['body'].get('state') == 'node-rejected'), result

        await page(page_path, 'document.querySelector("#amm-wallet")?.textContent.length>0')
        has_wallet = await js('document.querySelector("#amm-wallet").textContent.includes("expires")')
        if not has_wallet:
            if journal.data:
                raise RuntimeError('Existing wallet session is unavailable; refusing to recreate it.')
            await wallet()
            await page(page_path, 'document.querySelector("#amm-wallet")?.textContent.includes("expires")')
        state = await request('status')
        if not state['roles']:
            if journal.data:
                raise RuntimeError('Existing participants are unavailable.')
            state = await request('generate', {})
        participants = {role: entry for role,entry in state['roles'].items()}
        if journal.data.get('roles', participants) != participants:
            raise RuntimeError('Wallet session does not match the journal.')
        journal.set('roles', participants)
        if not journal.data.get('funding'):
            await negative('unfunded', 'mint', {}, 409)
        amounts = [('issuer',3),('alice',12),('bob',8 if advanced else 6),('carol',6)]
        if advanced and '--full' in sys.argv[3:]:
            amounts.append(('dave',5))
        for role, amount in amounts:
            await fund(role, participants[role], amount)
        await page(page_path, 'document.querySelector("#amm-wallet")?.textContent.includes("expires")')
        await step('mint','mint',{})
        initial = await step('initialize','initialize',{})
        pool = initial['outputs'][0]
        assert pool['kas']=='1000000000' and pool['quantity']==1000
        buy = {'outpoint':pool['outpoint'],'direction':'buy','role':'bob','amount':'100000000','minimum':'89'}
        if advanced:
            assert (pool['a'], pool['b']) == (1000, 0)
            allocation = await step('allocate', 'allocate', {'token':initial['outputs'][1]['outpoint'],'amount':'500'})
            liquidity = await step('add', 'add', {'outpoint':pool['outpoint'],'token':allocation['outputs'][0]['outpoint'],'role':'bob'})
            pool = liquidity['outputs'][0]
            assert (pool['quantity'], pool['kas'], pool['a'], pool['b']) == (1500,'1500000000',1000,500)
            buy = {**buy, 'outpoint':pool['outpoint'], 'role':'carol','minimum':'1'}
            if '--full' in sys.argv[3:] and 'buy' not in journal.data['transactions']:
                for case in ('inflate', 'deflate', 'reserve', 'id', 'minimum', 'fee', 'shares'):
                    await negative(case,'test',{**buy,'amount':'300000000','scenario':case},200)
                await negative('upper-bound','quote',{**buy,'amount':'100000000001'},400)
                await negative('minimum-app','swap',{**buy,'minimum':'10000'},409)
            purchased = await step('buy','swap',buy)
            assert purchased['received'] == str(1500 * 997 * 100000000 // (1000 * 1500000000 + 997 * 100000000))
            await negative('stale-swap','swap',buy,409)
            sold = await step('sell','swap',{'outpoint':purchased['outputs'][0]['outpoint'],'token':purchased['outputs'][1]['outpoint'],
                                           'direction':'sell','role':'carol','minimum':'1'})
            x, y, deposit = map(int,(sold['previousQuantity'],sold['previousReserve'],sold['input']))
            assert sold['received'] == str(y * deposit * 997 // (x * 1000 + deposit * 997))
            previous = sold
            if '--full' in sys.argv[3:]:
                dave = await step('dave-buy','swap',{**buy,'outpoint':sold['outputs'][0]['outpoint'],'role':'dave'})
                dave_sale = await step('dave-sell','swap',{
                    'outpoint':dave['outputs'][0]['outpoint'],'token':dave['outputs'][1]['outpoint'],
                    'direction':'sell','role':'dave','minimum':'1'})
                if 'race' not in journal.data:
                    journal.set('race', {'pending': dave_sale['outputs'][0]['outpoint']})
                    journal.set('race', await request('race',{**buy,'outpoint':dave_sale['outputs'][0]['outpoint']}))
                race = journal.data['race']
                if 'results' not in race:
                    raise RuntimeError('Reconcile the public race participants before resuming.')
                assert sum(result['accepted'] for result in race['results']) == 1
                assert any(result.get('rejected') for result in race['results'])
                winner = next(result['record'] for result in race['results'] if result['accepted'])
                await verify(winner)
                previous = await step('race-sell','swap',{
                    'outpoint':winner['outputs'][0]['outpoint'],'token':winner['outputs'][1]['outpoint'],
                    'direction':'sell','role':winner['trader'],'minimum':'1'})
            withdrawal = {'outpoint':previous['outputs'][0]['outpoint'],'role':'alice','shares':'200'}
            if 'alice-partial' not in journal.data['transactions']:
                for case in ('signer','recipient','amount'):
                    await negative(case,'testlp',{**withdrawal,'scenario':case},200)
                await negative('excess','remove',{**withdrawal,'shares':'1001'},409)
                await negative('outsider','remove',{**withdrawal,'role':'dave'},400)
                await negative('zero-shares','remove',{**withdrawal,'shares':'0'},400)
            partial = await step('alice-partial','remove',withdrawal)
            await negative('stale-withdrawal','remove',withdrawal,409)
            if journal.data['funding']['bob']['amount'] < 8:
                await fund('bob-withdrawal', participants['bob'], 3)
                await page(page_path, 'document.querySelector("#amm-wallet")?.textContent.includes("expires")')
            bob = await step('bob-exit','remove',{'outpoint':partial['outputs'][0]['outpoint'],'role':'bob','shares':'500'})
            alice = await step('alice-exit','remove',{'outpoint':bob['outputs'][0]['outpoint'],'role':'alice','shares':'800'})
            for row, supply, burn in ((partial,1500,200),(bob,1300,500),(alice,800,800)):
                assert row['covenantId'] == initial['covenantId']
                assert row['outputs'][-1]['quantity'] == row['previousQuantity'] * burn // supply
                assert int(row['payment']) == int(row['previousReserve']) * burn // supply
            assert alice['nextShares'] == {'a':0,'b':0}
            assert (await request('status'))['pool'] is None
        else:
            await legacy(buy, step, negative, request, verify, journal)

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


async def legacy(buy, step, negative, request, verify, journal):
    if 'buy' not in journal.data['transactions']:
        quote = await request('quote',buy)
        assert quote['received']=='90' and quote['nextX']=='910' and quote['nextY']=='1100000000'
        for case in ('inflate','reserve','id','minimum'):
            await negative(case,'test',{**buy,'scenario':case},200)
        await negative('minimum-app','swap',{**buy,'minimum':'91'},409)
        await negative('zero','quote',{**buy,'amount':'0'},400)
        await negative('negative','quote',{**buy,'amount':'-1'},400)
    purchased = await step('buy','swap',buy)
    assert purchased['received']=='90'
    await negative('stale','swap',buy,409)
    sold = await step('sell','swap',{'outpoint':purchased['outputs'][0]['outpoint'],'token':purchased['outputs'][1]['outpoint'],
                                    'direction':'sell','role':'bob','minimum':'98000000'})
    assert sold['received']=='99000000'
    sequential = await step('sequential','swap',{**buy,'outpoint':sold['outputs'][0]['outpoint'],'role':'carol'})
    request_body = {**buy,'outpoint':sequential['outputs'][0]['outpoint'],'minimum':'1'}
    if 'race' not in journal.data:
        journal.set('race',{'pending':request_body['outpoint']})
        journal.set('race',await request('race',request_body))
    race=journal.data['race']
    assert sum(row['accepted'] for row in race['results'])==1 and any(row.get('rejected') for row in race['results'])
    winner=next(item['record'] for item in race['results'] if item['accepted'])
    await verify(winner)
    updated = await request('quote',{**request_body,'outpoint':winner['outputs'][0]['outpoint'],
                                     'role':'carol' if winner['trader']=='bob' else 'bob'})
    assert updated['outpoint'] != request_body['outpoint']
    journal.set('requote',updated)
    final=await request('status')
    journal.set('remaining',final['live'])
    journal.set('pool',final['pool'])
asyncio.run(main())
