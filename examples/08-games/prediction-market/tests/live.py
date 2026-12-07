import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8848}"
sample = "prediction-market"
page_path = "/prediction-market"

async def main():
    journal = PublicJournal(sys.argv[2])
    with urllib.request.urlopen(f"http://127.0.0.1:{int(sys.argv[1])}/json/list", timeout=10) as res:
        target = next(item["webSocketDebuggerUrl"] for item in json.load(res) if item["type"] == "page")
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
            old = {output['outpoint']: output for prior in [*status['history'], *status['oracleHistory']] for output in prior['created']}
            for outpoint in row.get('spent', []):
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
            print('All role balances are zero', balances, flush=True)

        async def refresh_market():
            await page(page_path, 'document.querySelector("#market-state")?.textContent.includes("Current DAA")')

        await refresh_market()
        state = await request('status')
        if not state['roles']:
            assert not journal.data, 'Expected the original market verification session.'
            await wallet()
            await refresh_market()
            await js('document.querySelector("#market-generate").click()')
            await wait('document.querySelectorAll("#market-roles li").length === 5')
            state = await request('status')
        roles = state['roles']
        assert journal.data.get('roles', roles) == roles
        journal.set('roles', roles)
        await fund('owner', roles['owner'], 12)
        await fund('executor', roles['executor'], 4)
        await refresh_market()
        feed = (await step('round-one', 'feedinitialize', {'price': '4000000'}))['created'][0]
        market = (await step('create', 'create', {}))['created'][0]
        covenant = market['covenantId']
        assert market['state']['oracle']['id'] == feed['covenantId']
        await negative('cannot-publish-before-seal', 'feedpublish',
            {'outpoint': feed['outpoint'], 'price': '5000000', 'approvals': ['a', 'b']}, 409)
        for member, choice in [('alice', '2'), ('bob', '1')]:
            market = (await step('predict-'+member, 'predict',
                {'outpoint': market['outpoint'], 'member': member, 'choice': choice}))['created'][0]
        assert market['state']['choices'] == [2, 1]
        row = await step('seal', 'seal', {'outpoint': market['outpoint']})
        feed, market = row['created']
        await negative('early-round', 'test', {'outpoint': market['outpoint'], 'scenario': 'round'})
        await negative('late-prediction', 'predict', {'outpoint': market['outpoint'], 'member': 'alice', 'choice': '1'}, 409)
        feed = (await step('publish', 'feedpublish',
            {'outpoint': feed['outpoint'], 'price': '5000000', 'approvals': ['a', 'b']}))['created'][0]
        clone = (await step('clone', 'feedclone', {'outpoint': feed['outpoint']}))['created'][0]
        assert clone['covenantId'] != feed['covenantId'] and clone['price'] == feed['price']
        await negative('clone', 'test', {'outpoint': market['outpoint'], 'scenario': 'genesis', 'clone': clone['outpoint']})
        await negative('altered-outcome', 'test', {'outpoint': market['outpoint'], 'scenario': 'outcome'})
        row = await step('resolve', 'resolve', {'outpoint': market['outpoint']})
        feed, market = row['created']
        assert market['covenantId'] == covenant and market['state']['outcome'] == 2 and feed['round'] == 2
        await negative('repeated-resolution', 'resolve', {'outpoint': market['outpoint']}, 409)
        await step('recover', 'recover', {'outpoint': market['outpoint']})
        await step('close-clone', 'feedcloseclone', {'clone': clone['outpoint']})
        await step('close-feed', 'feedclose', {'outpoint': feed['outpoint']})
        await sweep(roles)


if __name__ == '__main__':
    asyncio.run(main())
