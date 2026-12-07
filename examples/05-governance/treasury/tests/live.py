import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8838}"
sample = "treasury"
page_path = "/treasury"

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

        await page(page_path, 'document.querySelector("#treasury-wallet")?.textContent.length>0')
        if not await js('document.querySelector("#treasury-wallet").textContent.includes("expires")'):
            if journal.data:
                raise RuntimeError('Existing wallet session is unavailable.')
            await wallet()
            await page(page_path, 'document.querySelector("#treasury-wallet")?.textContent.includes("expires")')
        state = await request('status')
        if not state['roles']:
            if journal.data:
                raise RuntimeError('Existing participants are unavailable.')
            await js('document.querySelector("#treasury-generate").click()')
            await wait('document.querySelectorAll("#treasury-roles li").length === 7')
            state = await request('status')
        roles = state['roles']
        assert journal.data.get('roles', roles) == roles
        journal.set('roles', roles)

        if '--timelock-only' in sys.argv[4:]:
            for role, amount in [('founder',10),('executor',2)]:
                await fund(role,roles[role],amount)
            await page(page_path,'document.querySelector("#treasury-wallet")?.textContent.includes("expires")')
            await step('registry','registry',{})
            treasury = (await step('initialize','initialize',{'amount':'100000000'}))['created'][0]
            p = (await step('close-proposal','propose',{'treasury':treasury['outpoint'],'member':'alice','recipient':'recipient',
                 'title':'Timed full recovery','description':'Relative maturity fixture','delay':'300','close':True}))['created'][1]
            p = (await step('yes-a','vote',{'proposal':p['outpoint'],'member':'alice','choice':'1'}))['created'][0]
            p = (await step('yes-b','vote',{'proposal':p['outpoint'],'member':'bob','choice':'1'}))['created'][0]
            execute = {'treasury':treasury['outpoint'],'proposal':p['outpoint']}
            await negative('maturity','test',{**execute,'scenario':'wait'})
            await observe(lambda:request('status'),lambda state:any(row['outpoint']==p['outpoint'] and
                int(state['daa']) >= int(row['daa'])+row['delay'] for row in state['live']), seconds=180)
            row = await step('close','execute',execute)
            assert row['created'][0]['address']==roles['recipient'] and row['created'][0]['kas']=='100000000'
            await step('retire-registry','retireregistry',{})
            await sweep(roles)
            return

        for role, amount in [('founder',48),('executor',5),('attacker',5)]:
            await fund(role,roles[role],amount)
        await page(page_path,'document.querySelector("#treasury-wallet")?.textContent.includes("expires")')
        registry = (await step('registry','registry',{}))['created'][0]
        treasury = (await step('initialize','initialize',{'amount':'1000000000'}))['created'][0]
        assert treasury['kas']=='1000000000' and treasury['governanceId']==registry['covenantId']
        await negative('deposit-reduction','test',{'treasury':treasury['outpoint'],'amount':'200000000','scenario':'reduce'})
        treasury = (await step('deposit','deposit',{'treasury':treasury['outpoint'],'amount':'200000000'}))['created'][0]
        assert treasury['kas']=='1200000000'

        def config(t, g):
            return {'treasuryId':t['covenantId'],'governanceId':g['covenantId'],'treasury':t['outpoint']}

        async def propose(label, t, g, amount, delay=0, close=False):
            row = await step(label,'propose',{**config(t,g),'member':'alice','recipient':'recipient',
                'amount':str(amount),'title':'Development grant','description':'Verified demo payment',
                'delay':str(delay),'close':close})
            return row['created'][1]

        async def vote(label, p, member, choice):
            return (await step(label,'vote',{'proposal':p['outpoint'],'member':member,'choice':str(choice)}))['created'][0]

        async def approved(label, p):
            p = await vote(label+'-a',p,'alice',1)
            return await vote(label+'-b',p,'bob',1)

        async def wait_ready(p):
            def ready(state):
                return any(row['outpoint']==p['outpoint'] and int(state['daa']) >= int(row['daa']) + row['delay']
                           for row in state['live'])
            await observe(lambda:request('status'), ready, seconds=180)

        async def race(label, args):
            races = journal.data.get('races', {})
            if label not in races:
                journal.set('races',{**races,label:{'pending':True}})
                races[label] = await request('race',args)
                journal.set('races',races)
            result = races[label]
            assert sorted(row['state'] for row in result)==['node-rejected','submitted'],result
            winner=next(row['record'] for row in result if row['state']=='submitted')
            await verify(winner)
            return winner

        a = await propose('proposal-a',treasury,registry,200000000,120)
        b = await propose('proposal-b',treasury,registry,300000000)
        denied = await propose('proposal-no',treasury,registry,100000000)
        assert a['id']!=b['id'] and a['description']==b['description']
        await negative('unapproved','test',{'treasury':treasury['outpoint'],'proposal':a['outpoint'],'scenario':'active'})
        a = await vote('a-first',a,'alice',1)
        for case, member in [('duplicate','alice'),('bitmap','bob'),('tally','bob'),('signer','bob'),('terms','bob')]:
            await negative(case,'test',{'proposal':a['outpoint'],'member':member,'choice':'1','scenario':case})
        a = await vote('a-second',a,'bob',1)
        await negative('early','test',{'treasury':treasury['outpoint'],'proposal':a['outpoint'],'scenario':'early'})
        denied = await vote('no-first',denied,'alice',0)
        denied = await vote('no-second',denied,'carol',0)
        await negative('rejected','test',{'treasury':treasury['outpoint'],'proposal':denied['outpoint'],'scenario':'rejected'})
        await step('retire-rejected','retire',{'proposal':denied['outpoint']})
        b = await approved('approve-b',b)
        if 'same' not in journal.data.get('races', {}):
            await wait_ready(a)
        for case in ('recipient','overpay','underpay','drain','id','omission'):
            await negative(case,'test',{'treasury':treasury['outpoint'],'proposal':a['outpoint'],'scenario':case})
        cloned_registry = (await step('clone-governance','cloneregistry',{}))['created'][0]
        assert cloned_registry['script']==registry['script'] and cloned_registry['covenantId']!=registry['covenantId']
        cloned_treasury = (await step('clone-treasury','clonetreasury',{'governanceId':cloned_registry['covenantId'],
             'amount':'300000000'}))['created'][0]
        fake = await approved('approve-fake',await propose('clone-proposal',cloned_treasury,cloned_registry,200000000))
        await negative('fake-lineage','test',{'treasury':treasury['outpoint'],'proposal':fake['outpoint'],'scenario':'fake'})

        if 'same' in journal.data.get('races',{}):
            winner = next(x['record'] for x in journal.data['races']['same'] if x['state']=='submitted')
        else:
            winner = await race('same',{'treasury':treasury['outpoint'],'proposal':a['outpoint']})
        assert winner['created'][0]['kas']=='1000000000'
        assert winner['created'][1]['kas']=='200000000' and winner['created'][1]['address']==roles['recipient']
        await negative('used-proposal','execute',{'treasury':winner['created'][0]['outpoint'],'proposal':a['outpoint']},409)
        current = winner['created'][0]
        c = await approved('approve-c',await propose('proposal-c',current,registry,100000000))
        both = await race('different',{'treasury':current['outpoint'],'proposal':b['outpoint'],'other':c['outpoint']})
        unpaid = c if both['proposalId']==b['id'] else b
        current = (await step('competing-rebuild','execute',{'treasury':both['created'][0]['outpoint'],
            'proposal':unpaid['outpoint']}))['created'][0]
        assert current['kas']=='600000000'
        d = await approved('approve-d',await propose('proposal-d',current,registry,100000000))
        either = await race('deposit',{'treasury':current['outpoint'],'proposal':d['outpoint'],'mode':'deposit','amount':'100000000'})
        if either['action']=='execute':
            current = (await step('after-race-deposit','deposit',{'treasury':either['created'][0]['outpoint'],'amount':'100000000'}))['created'][0]
        else:
            current = (await step('after-race-execute','execute',{'treasury':either['created'][0]['outpoint'],'proposal':d['outpoint']}))['created'][0]
        assert current['kas']=='600000000'
        cloned_treasury = (await step('settle-clone','execute',{**config(cloned_treasury,cloned_registry),
           'proposal':fake['outpoint']}))['created'][0]
        assert cloned_treasury['kas']=='100000000'
        close_clone = await approved('approve-clone-close',await propose('clone-close-proposal',
            cloned_treasury,cloned_registry,100000000,close=True))
        await step('clone-close','execute',{**config(cloned_treasury,cloned_registry),'proposal':close_clone['outpoint']})
        await step('retire-clone','retireregistry',{'governanceId':cloned_registry['covenantId']})
        closure = await approved('approve-close',await propose('close-proposal',current,registry,600000000,close=True))
        row = await step('close','execute',{'treasury':current['outpoint'],'proposal':closure['outpoint']})
        assert row['created'][0]['kas']=='600000000' and row['created'][0]['address']==roles['recipient']
        await step('retire-registry','retireregistry',{})
        assert not (await request('status'))['live']
        await sweep(roles)


if __name__ == '__main__':
    asyncio.run(main())
