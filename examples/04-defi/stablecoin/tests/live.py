import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8833}"
sample = "stablecoin"
page_path = "/stablecoin"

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
            oracle = await request('stableoracle/status')
            old = {output['outpoint']: output for prior in status['history'] + oracle['history'] for output in prior['created']}
            for outpoint in row['spent']:
                address = old[outpoint]['address']
                assert (await observe(lambda: account(address), lambda ledger:
                    not any(item['outpoint'] == outpoint for item in ledger['utxos']))) is not None
            for output in row['created']:
                await observe(lambda: account(output['address']), lambda ledger:
                    any(item['outpoint'] == output['outpoint'] and item['amount'] == output['kas'] and
                        item.get('covenantId') == output.get('covenantId') for item in ledger['utxos']))
            for authority in (item for item in status['live'] if item['name']=='authority'):
                same = [item for item in status['live'] if item['covenantId']==authority['covenantId']]
                supply = sum(item['units'] for item in same if item['name']=='token')
                debt = sum(item['units'] for item in same if item['name']=='position')
                assert 0 <= authority['minted']-authority['burned'] == supply == debt <= 1000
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

        await page(page_path, 'document.querySelector("#stablecoin-wallet")?.textContent.length>0')
        if not await js('document.querySelector("#stablecoin-wallet").textContent.includes("expires")'):
            if journal.data:
                raise RuntimeError('Existing wallet session is unavailable.')
            await wallet()
            await page(page_path, 'document.querySelector("#stablecoin-wallet")?.textContent.includes("expires")')
        state = await request('status')
        if not state['roles']:
            if journal.data:
                raise RuntimeError('Existing participants are unavailable.')
            await js('document.querySelector("#stablecoin-generate").click()')
            await wait('document.querySelectorAll("#stablecoin-roles li").length === 6')
            state = await request('status')
        roles = state['roles']
        assert journal.data.get('roles', roles) == roles
        journal.set('roles', roles)

        if '--recover-only' in sys.argv[4:]:
            state = await request('status')
            assert not any(item['name'] in ('position','token') for item in state['live']), 'Repay positions before recovery.'
            for authority in state['live']:
                await step('recover-'+authority['outpoint'],'close',{'asset':authority['covenantId'],'authority':authority['outpoint']})
            feed = (await request('stableoracle/status')).get('feed')
            if feed:
                await step('recover-feed','stableoracle/close',{'outpoint':feed['outpoint']})
            await sweep(roles)
            return

        if '--race-only' in sys.argv[4:]:
            for role, amount in [('issuer', 8), ('alice', 12), ('bob', 12)]:
                await fund(role, roles[role], amount)
            await page(page_path, 'document.querySelector("#stablecoin-wallet")?.textContent.includes("expires")')
            oracle = await request('stableoracle/status')
            if not oracle['roles']:
                await request('stableoracle/generate', {})
            await step('feed','stableoracle/initialize',{'price':'90000000'})
            authority = (await step('genesis','genesis',{}))['created'][0]

            async def race(mode, body):
                races = journal.data.get('races', {})
                if mode not in races:
                    journal.set('races', {**races,mode:{'pending':True}})
                    races[mode] = await request('race', {**body,'mode':mode})
                    journal.set('races', races)
                assert sorted(row['state'] for row in races[mode]) == ['node-rejected','submitted'], races[mode]
                winner = next(row['record'] for row in races[mode] if row['state']=='submitted')
                await verify(winner)
                return winner

            mint = {'authority':authority['outpoint'],'units':'100','collateral':'200000000'}
            authority, _, position, token = (await race('mintmint',mint))['created']
            repayment = {'authority':authority['outpoint'],'position':position['outpoint'],'token':token['outpoint']}
            authority = (await race('burnburn',repayment))['created'][0]
            authority, _, position, token = (await step('mixed-position','mint',{
                **mint,'authority':authority['outpoint'],'role':'alice'}))['created']
            winner = await race('mintburn', {**mint,'authority':authority['outpoint'],'position':position['outpoint'],'token':token['outpoint']})
            authority = winner['created'][0]
            if winner['action'] == 'mint':
                await step('mixed-cleanup-alice','repay',{'authority':authority['outpoint'],
                    'position':position['outpoint'],'token':token['outpoint']})
                authority = journal.data['transactions']['mixed-cleanup-alice']['created'][0]
                await step('mixed-cleanup-bob','repay',{'authority':authority['outpoint'],
                    'position':winner['created'][2]['outpoint'],'token':winner['created'][3]['outpoint']})
                authority = journal.data['transactions']['mixed-cleanup-bob']['created'][0]
            feed = (await request('stableoracle/status'))['feed']
            await step('close-feed','stableoracle/close',{'outpoint':feed['outpoint']})
            await step('close-authority','close',{'authority':authority['outpoint']})
            assert not (await request('status'))['live']
            await sweep(roles)
            return

        for role, amount in [('issuer', 16), ('alice', 17), ('bob', 10)]:
            await fund(role, roles[role], amount)
        await page(page_path, 'document.querySelector("#stablecoin-wallet")?.textContent.includes("expires")')
        oracle = await request('stableoracle/status')
        if not oracle['roles']:
            await request('stableoracle/generate', {})
        feed = (await step('feed','stableoracle/initialize',{'price':'90000000'}))['created'][0]
        genesis = (await step('genesis','genesis',{}))['created'][0]
        assert genesis['minted']==genesis['burned']==genesis['units']==0
        issue = {'authority':genesis['outpoint'],'role':'alice','units':'300','collateral':'500000000'}
        if 'alice' not in journal.data['transactions']:
            for case in ('signer','excess','fabricate'):
                await negative(case,'test',{**issue,'scenario':case})
            await negative('ratio','test',{**issue,'collateral':'499999999','scenario':'ratio'})
            await negative('one-sompi-under','mint',{**issue,'collateral':'499999999'},409)
            await negative('no-collateral','mint',{**issue,'collateral':'1'},400)
            await negative('supply-bound','mint',{**issue,'units':'1001'},400)
        oracle_clone = (await step('oracle-clone','stableoracle/clone',{'outpoint':feed['outpoint']}))['created'][0]
        assert oracle_clone['script']==feed['script'] and oracle_clone['covenantId']!=feed['covenantId']
        if 'alice' not in journal.data['transactions']:
            await negative('fake-oracle','test',{**issue,'scenario':'fakeoracle','clone':oracle_clone['outpoint']})
        authority, feed, alice, coin = (await step('alice','mint',issue))['created']
        assert authority['minted']==300 and authority['burned']==0 and coin['units']==alice['units']==300
        await negative('stale-authority','mint',issue,409)
        authority, feed, bob, bob_coin = (await step('bob','mint',{'authority':authority['outpoint'],
            'role':'bob','units':'200','collateral':'400000000'}))['created']
        assert authority['minted']==500 and alice['covenantId']==bob['covenantId']==genesis['covenantId']
        assert alice['position'] != bob['position']
        await negative('close-with-debt','close',{'authority':authority['outpoint']},409)
        if 'add' not in journal.data['transactions']:
            await negative('collateral','test',{'position':alice['outpoint'],'collateral':'100000000','scenario':'collateral'})
        alice = (await step('add','add',{'position':alice['outpoint'],'collateral':'100000000'}))['created'][0]
        assert alice['kas']=='600000000' and alice['units']==300
        if 'split' not in journal.data['transactions']:
            for case in ('coin','id'):
                await negative(case,'test',{'token':coin['outpoint'],'role':'carol','units':'100','scenario':case})
        carol, remaining = (await step('split','move',{'token':coin['outpoint'],'role':'carol','units':'100'}))['created']
        returned = (await step('transfer','move',{'token':carol['outpoint'],'role':'alice','units':'100'}))['created'][0]
        merged = (await step('merge','merge',{'token':returned['outpoint'],'second':remaining['outpoint']}))['created'][0]
        assert merged['units']==300 and merged['covenantId']==genesis['covenantId']
        partial, balance = (await step('split-for-repayment','move',{'token':merged['outpoint'],'role':'alice','units':'100'}))['created']

        clone = (await step('asset-clone','clone',{'authority':authority['outpoint']}))['created'][0]
        assert clone['covenantId']!=authority['covenantId']
        cloned_auth, feed, cloned_position, cloned_token = (await step('cloned-mint','mint',{
            'asset':clone['covenantId'],'authority':clone['outpoint'],'role':'alice','units':'100','collateral':'200000000'}))['created']
        assert cloned_token['script']==partial['script'] and cloned_token['covenantId']!=partial['covenantId']
        normal = {'authority':authority['outpoint'],'position':alice['outpoint'],'token':partial['outpoint']}
        if 'partial-burn' not in journal.data['transactions']:
            await negative('foreign-token','test',{**normal,'token':cloned_token['outpoint'],'scenario':'asset'})
            for case in ('short','borrower','supply'):
                await negative(case,'test',{**normal,'scenario':case})
        feed = (await step('price-update','stableoracle/publish',{'outpoint':feed['outpoint'],
            'price':'62500000','approvals':['a','b']}))['created'][0]
        assert feed['round']==2
        await step('close-clone-feed','stableoracle/closeclone',{'clone':oracle_clone['outpoint']})
        await step('close-feed','stableoracle/close',{'outpoint':feed['outpoint']})
        authority, alice, _ = (await step('partial-burn','repay',normal))['created']
        assert authority['burned']==100 and alice['units']==200 and alice['kas']=='600000000'
        await negative('used-burn','repay',normal,409)
        final_pay = {'authority':authority['outpoint'],'position':alice['outpoint'],'token':balance['outpoint']}
        if 'alice-close' not in journal.data['transactions']:
            await negative('recovery-recipient','test',{**final_pay,'scenario':'recipient'})
        authority, collateral, _ = (await step('alice-close','repay',final_pay))['created']
        assert authority['burned']==300 and collateral['kas']=='600000000' and collateral['address']==roles['alice']
        authority, collateral, _ = (await step('bob-close','repay',{'authority':authority['outpoint'],
            'position':bob['outpoint'],'token':bob_coin['outpoint']}))['created']
        assert authority['burned']==500 and collateral['kas']=='400000000' and collateral['address']==roles['bob']
        cloned_auth = (await step('cloned-recovery','repay',{'asset':clone['covenantId'],'authority':cloned_auth['outpoint'],
            'position':cloned_position['outpoint'],'token':cloned_token['outpoint']}))['created'][0]
        await step('close-cloned-authority','close',{'asset':clone['covenantId'],'authority':cloned_auth['outpoint']})
        await step('close-authority','close',{'authority':authority['outpoint']})
        assert not (await request('status'))['live']
        await sweep(roles)


if __name__ == '__main__':
    asyncio.run(main())
