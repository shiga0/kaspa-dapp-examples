import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8830}"
sample = "lending"
page_path = "/lending"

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
            oracle = await request('oracle/status')
            old = {output['outpoint']: output for prior in status['history'] + oracle['history'] for output in prior['created']}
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

        await page(page_path, 'document.querySelector("#lending-wallet")?.textContent.length>0')
        if not await js('document.querySelector("#lending-wallet").textContent.includes("expires")'):
            if journal.data:
                raise RuntimeError('Existing wallet session is unavailable.')
            await wallet()
            await page(page_path, 'document.querySelector("#lending-wallet")?.textContent.includes("expires")')
        state = await request('status')
        if not state['roles']:
            if journal.data:
                raise RuntimeError('Existing participants are unavailable.')
            await js('document.querySelector("#lending-generate").click()')
            await wait('document.querySelectorAll("#lending-roles li").length === 5')
            state = await request('status')
        roles = state['roles']
        assert journal.data.get('roles', roles) == roles
        journal.set('roles', roles)

        async def create_offer(label, token, collateral, delay, with_oracle=False, interest=10):
            offers = journal.data.get('offers', {})
            if label not in offers:
                journal.set('offers', {**offers, label: {'pending': True}})
                offers[label] = await request('offer', {'token':token['outpoint'], 'interest':str(interest),
                    'collateral':str(collateral), 'delay':str(delay), 'oracle':with_oracle})
                journal.set('offers', offers)
            return offers[label]

        if '--race-only' in sys.argv[4:]:
            for role, amount in [('issuer', 6), ('borrower', 4)]:
                await fund(role, roles[role], amount)
            await page(page_path, 'document.querySelector("#lending-wallet")?.textContent.includes("expires")')
            issuer = (await step('mint','mint',{}))['created'][0]
            for label, opponent, delay in [('two-repayments','repay',20000),('repayment-and-default','default',50)]:
                funded = await step(label+'-allocate','allocate',{'token':issuer['outpoint'],'units':'100','role':'lender'})
                lender, issuer = funded['created']
                offer = await create_offer(label,lender,100_000_000,delay,interest=0)
                principal, loan = (await step(label+'-accept','accept',{'offer':offer['id']}))['created']
                if opponent == 'default':
                    await observe(lambda:request('status'),lambda state:int(state['daa'])>loan['deadline'],seconds=240)
                races = journal.data.get('races',{})
                if label not in races:
                    journal.set('races',{**races,label:{'pending':True}})
                    races[label] = await request('race',{'loan':loan['outpoint'],'token':principal['outpoint'],'opponent':opponent})
                    journal.set('races',races)
                assert sorted(row['state'] for row in races[label])==['node-rejected','submitted']
                winner = next(row['record'] for row in races[label] if row['state']=='submitted')
                await verify(winner)
                await negative(label+'-spent','repay',{'loan':loan['outpoint'],'token':principal['outpoint']},409)
            final = await request('status')
            assert not any(row['name']=='loan' for row in final['live'])
            for token in final['live']:
                await step('retire-'+token['outpoint'],'retire',{'token':token['outpoint']})
            await sweep(roles)
            return

        for role, amount in [('issuer', 9), ('borrower', 14)]:
            await fund(role, roles[role], amount)
        await page(page_path, 'document.querySelector("#lending-wallet")?.textContent.includes("expires")')
        oracle = await request('oracle/status')
        if not oracle['roles']:
            await request('oracle/generate', {})
        feed = (await step('feed','oracle/initialize',{'price':'15000000'}))['created'][0]
        issuer = (await step('mint','mint',{}))['created'][0]
        split = await step('lender-lot','allocate',{'token':issuer['outpoint'],'units':'100','role':'lender'})
        lender, remaining = split['created']
        split = await step('interest-lot','allocate',{'token':remaining['outpoint'],'units':'10','role':'borrower'})
        interest = split['created'][0]

        cancelled = await create_offer('cancelled',lender,1_000_000_000,20000)
        if 'cancelled' not in journal.data:
            await request('cancel',{'offer':cancelled['id']})
            journal.set('cancelled',True)
        await negative('cancelled-offer','accept',{'offer':cancelled['id']},409)
        opened = await create_offer('normal',lender,1_000_000_000,20000,True)
        position = await step('origination','accept',{'offer':opened['id']})
        principal, loan = position['created']
        assert principal['quantity'] == 100 and principal['role'] == 'borrower'
        assert loan['debt'] == 110 and loan['kas'] == '1000000000'
        assert principal['covenantId'] == loan['asset'] == issuer['covenantId']
        assert loan['covenantId'] != loan['asset'] and loan['oracleId'] == feed['covenantId']
        await negative('offer-used','accept',{'offer':opened['id']},409)
        await negative('early-default','test',{'loan':loan['outpoint'],'scenario':'default'})
        await negative('early-app','default',{'loan':loan['outpoint']},409)
        addition = {'loan':loan['outpoint'],'amount':'200000000'}
        for case in ('collateral','adddebt','loanid'):
            await negative(case,'test',{**addition,'scenario':case})
        added = (await step('add','add',addition))['created'][0]
        assert added['kas'] == '1200000000' and added['debt']==110 and added['covenantId']==loan['covenantId']
        clone = (await step('feed-clone','oracle/clone',{'outpoint':feed['outpoint']}))['created'][0]
        assert clone['script'] == feed['script'] and clone['covenantId'] != feed['covenantId']
        await negative('fake-oracle','test',{'loan':added['outpoint'],'scenario':'oracle','clone':clone['outpoint']})
        certified = await step('certify','certify',{'loan':added['outpoint']})
        feed, loan = certified['created']
        assert loan['kas'] == added['kas'] and loan['covenantId'] == added['covenantId']
        assert feed['round']==1 and feed['price']==15000000
        lowered = (await step('price-drop','oracle/publish',{'outpoint':feed['outpoint'],'price':'10000000','approvals':['a','b']}))['created'][0]
        assert lowered['round']==2
        await negative('ratio','test',{'loan':loan['outpoint'],'scenario':'ratio'})
        await negative('ratio-app','certify',{'loan':loan['outpoint']},409)
        await step('close-clone','oracle/closeclone',{'clone':clone['outpoint']})
        await step('close-feed','oracle/close',{'outpoint':lowered['outpoint']})

        merged = (await step('merge-interest','merge',{'token':principal['outpoint'],'second':interest['outpoint']}))['created'][0]
        under, extra = (await step('underpayment-lot','allocate',{'token':merged['outpoint'],'units':'109','role':'borrower'}))['created']
        await negative('underpayment','test',{'loan':loan['outpoint'],'token':under['outpoint'],'scenario':'shortpay'})
        exact = (await step('merge-exact','merge',{'token':under['outpoint'],'second':extra['outpoint']}))['created'][0]
        false_lot = (await step('fake-token','mintclone',{'units':'110'}))['created'][0]
        assert false_lot['script']==exact['script'] and false_lot['covenantId']!=exact['covenantId']
        await negative('fake-token','test',{'loan':loan['outpoint'],'token':false_lot['outpoint'],'scenario':'wrongasset'})
        pay = {'loan':loan['outpoint'],'token':exact['outpoint']}
        for case in ('destination','reduction','borrower'):
            await negative(case,'test',{**pay,'scenario':case})
        settled = await step('repay-with-oracle-offline','repay',pay)
        paid, recovered = settled['created']
        assert paid['quantity']==110 and paid['role']=='lender' and paid['covenantId']==issuer['covenantId']
        assert recovered['kas']=='1200000000' and recovered['address']==roles['borrower']
        await negative('double-repay','repay',pay,409)
        moved = await step('new-lender-lot','allocate',{'token':paid['outpoint'],'units':'100','role':'lender'})
        second = await create_offer('fixed-default',moved['created'][0],100_000_000,50)
        defaulted = (await step('default-loan','accept',{'offer':second['id']}))['created'][1]
        await observe(lambda: request('status'),lambda state:int(state['daa'])>defaulted['deadline'],seconds=240)
        await negative('foreign-default','test',{'loan':defaulted['outpoint'],'scenario':'lender'})
        result = await step('default','default',{'loan':defaulted['outpoint']})
        assert result['created'][0]['address']==roles['lender'] and result['created'][0]['kas']=='100000000'
        final = await request('status')
        assert not any(row['name']=='loan' for row in final['live'])
        tokens = final['live']
        retired = [row['created'][0] for row in journal.data['transactions'].values() if row['action']=='retire']
        if not retired:
            assert sum(row['quantity'] for row in tokens if row['covenantId']==issuer['covenantId']) == 1000
        for token in tokens:
            await step('retire-'+token['outpoint'],'retire',{'token':token['outpoint']})
        assert not (await request('status'))['live']
        await sweep(roles)


if __name__ == '__main__':
    asyncio.run(main())
