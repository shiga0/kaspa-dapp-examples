import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8847}"


async def main():
    sample = "dice"
    journal = PublicJournal(sys.argv[2])
    with urllib.request.urlopen(f"http://127.0.0.1:{int(sys.argv[1])}/json/list", timeout=10) as res:
        pages = [item for item in json.load(res) if item["type"] == "page"]
        target = next((item["webSocketDebuggerUrl"] for item in pages if item["url"].startswith(app)),
                      pages[0]["webSocketDebuggerUrl"])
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
            params = dict(body) if body is not None else None
            opening = params.pop('_opening', None) if params is not None else None
            opts = '{}'
            if params is not None:
                values = json.dumps(params)
                if opening:
                    values = f'{{...{values},...((({{share,salt}})=>({{share,salt}}))(JSON.parse(sessionStorage.getItem({json.dumps(opening)}))))}}'
                opts = f'{{method:"POST",headers:{{"Content-Type":"application/json"}},body:JSON.stringify({values})}}'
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
            old = {output['outpoint']: output for prior in status['history'] for output in prior['created']}
            for outpoint in ([row['spent']] if row.get('spent') else []):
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

        async def sweep(roles, prefix):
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
            balances = {role:(await account(address))['total'] for role,address in roles.items() if not role.startswith('voter-')}
            assert set(balances.values()) == {'0'}, balances
            journal.set(prefix + '_balances', balances)
            print('All role balances are zero', balances, flush=True)

        async def show_draw():
            await page('/' + sample, 'document.querySelector("#draw-state")?.textContent.includes("Current DAA")')
            state = await request('status')
            if not state['roles']:
                state = await request('generate', {})
                await page('/' + sample, 'document.querySelectorAll("#draw-roles li").length>0')
            return state

        async def commit(round_state, role):
            label = sample + '-commit-' + role
            if label in journal.data.get('transactions', {}):
                return await step(label, 'commit', {})
            await show_draw()
            await js(f'document.querySelector("#draw-member").value={json.dumps(role)}; document.querySelector("#draw-member").dispatchEvent(new Event("change"))')
            await wait('!document.querySelector("#draw-commit").disabled')
            steps = journal.data.get('transactions', {})
            journal.set('transactions', {**steps, label: {'pending': 'commit'}})
            await js('document.querySelector("#draw-commit").click()')
            txid = await wait('document.querySelector("#draw-status").textContent.match(/^[0-9a-f]{64}/)?.[0]')
            state = await request('status')
            row = next(row for row in state['history'] if row['txid'] == txid)
            key = '/'.join([sample, round_state['id'], state['keys'][role]])
            assert await js(f"""(()=>{{const saved=JSON.parse(sessionStorage.getItem({json.dumps(key)}));
              return !JSON.stringify({json.dumps(row)}).includes(saved.salt);}})()""")
            steps[label] = row
            journal.set('transactions', steps)
            await verify(row)
            return row

        async def race(label, body):
            races = journal.data.get('races', {})
            if label not in races:
                journal.set('races', {**races, label: {'pending': True}})
                races[label] = await request('race', body)
                journal.set('races', races)
            outcomes = races[label]
            assert sorted(item['state'] for item in outcomes) == ['node-rejected', 'submitted'], outcomes
            winner = next(item['record'] for item in outcomes if item['state'] == 'submitted')
            assert len({item['record']['feeInput'] for item in outcomes}) == 2
            await verify(winner)
            print(label, [(item['state'], item['record']['txid']) for item in outcomes], flush=True)
            return winner

        await page('/dice', 'document.querySelector("#draw-state")?.textContent.includes("Current DAA")')
        if not (await request('status'))['roles']:
            assert not journal.data, 'Existing wallet session is missing.'
            await wallet()
        for sample in ('dice', 'lottery'):
            state = await show_draw()
            assert journal.data.get(sample + '_roles', state['roles']) == state['roles']
            journal.set(sample + '_roles', state['roles'])
            if sample == 'dice':
                await fund('owner', state['roles']['owner'], 12)
            for role, amount in [('executor', 4), ('attacker', 2)]:
                await fund(sample+'-'+role, state['roles'][role], amount)
            await show_draw()
            row = await step(sample+'-create', 'create', {'delay': '300'})
            round_state = row['created'][0]['state']
            covenant_id = row['created'][0]['covenantId']
            if sample == 'lottery':
                await negative('invalid-ticket', 'test', {'outpoint': row['outpoint'], 'member': 'alice', 'scenario': 'ticket'})
                row = await race('registration-registration', {'outpoint': row['outpoint'], 'member': 'alice', 'other': 'bob'})
                bit = row['created'][0]['state']['registered']
                winner = 'alice' if bit == 1 else 'bob'
                await negative('duplicate-ticket', 'test', {'outpoint': row['outpoint'], 'member': winner, 'scenario': 'duplicate'})
                for member in (('bob' if winner == 'alice' else 'alice'), 'carol'):
                    row = await step('registered-'+member, 'register', {'outpoint': row['outpoint'], 'member': member})
                row = await step('registration-seal', 'seal', {'outpoint': row['outpoint']})
                await negative('late-ticket', 'register', {'outpoint': row['outpoint'], 'member': 'alice'}, 409)
            for member in state['members']:
                row = await commit(round_state, member)
                if member == 'alice':
                    await negative(sample+'-duplicate-commit', 'commit', {'outpoint': row['outpoint'], 'member': member, 'digest': 'aa'*32}, 409)
            row = await step(sample+'-open', 'open', {'outpoint': row['outpoint']})
            for member in state['members']:
                key = '/'.join([sample, round_state['id'], state['keys'][member]])
                body = {'outpoint': row['outpoint'], 'member': member, '_opening': key}
                if member == 'alice':
                    for fault in ('share', 'salt', 'signer', 'result'):
                        await negative(sample+'-'+fault, 'test', {**body, 'scenario': fault})
                if sample == 'dice' and member == 'alice':
                    row = await race('dice-reveal-reveal', body)
                else:
                    row = await step(sample+'-reveal-'+member, 'reveal', body)
                if member == 'alice':
                    await negative(sample+'-duplicate-reveal', 'reveal', {**body, 'outpoint': row['outpoint']}, 409)
            row = await step(sample+'-resolve', 'resolve', {'outpoint': row['outpoint']})
            result = row['created'][0]
            keys = ['/'.join([sample, round_state['id'], state['keys'][member]]) for member in state['members']]
            expected = await js(f"{json.dumps(keys)}.reduce((sum,key)=>sum+parseInt(JSON.parse(sessionStorage.getItem(key)).share,16),0)%{state['faces']}")
            assert result['state']['total'] == expected and result['covenantId'] == covenant_id
            assert result['state']['phase'] == 3 and result['kas'] == '300000000'
            journal.set(sample+'_result', expected+1)
            await negative(sample+'-double-resolution', 'resolve', {'outpoint': row['outpoint']}, 409)
            await step(sample+'-close', 'close', {'outpoint': row['outpoint']})
            return_roles = state['roles'] if sample == 'lottery' else {k:v for k,v in state['roles'].items() if k != 'owner'}
            await sweep(return_roles, sample)


if __name__ == '__main__':
    asyncio.run(main())
