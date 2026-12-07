import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8842}"


async def main():
    sample = "commit-reveal"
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
                    values = f'{{...{values},...((({{message,salt}})=>({{message,salt}}))(JSON.parse(sessionStorage.getItem({json.dumps(opening)}))))}}'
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

        async def open_sample():
            await page('/' + sample, 'document.querySelector("#privacy-domain")?.textContent.length>0')
            state = await request('status')
            if not state['roles']:
                state = await request('generate', {})
                await page('/' + sample, 'document.querySelectorAll("#privacy-roles li").length>0')
            return state

        async def ui_commit(label, button, member=None, message='01', delay='300'):
            if label in journal.data.get('transactions', {}):
                row = journal.data['transactions'][label]
                if not row.get('txid'):
                    raise RuntimeError(f'Reconcile {label} from public app history.')
                await verify(row)
                return row
            await open_sample()
            if member:
                await js(f'document.querySelector("#privacy-member").value={json.dumps(member)}; document.querySelector("#privacy-member").dispatchEvent(new Event("change"))')
            await wait(f'!document.querySelector("#privacy-{button}").disabled')
            await js(f'document.querySelector("#privacy-message").value={json.dumps(message)}; document.querySelector("#privacy-delay").value={json.dumps(delay)}')
            await js('document.querySelector("#privacy-random").click()')
            await js('document.querySelector("#privacy-verify").click()')
            first = await wait('document.querySelector("#privacy-digest").textContent.slice(0,64) || false')
            await js('document.querySelector("#privacy-random").click(); document.querySelector("#privacy-verify").click()')
            second = await wait(f'document.querySelector("#privacy-digest").textContent.slice(0,64) !== {json.dumps(first)} && document.querySelector("#privacy-digest").textContent')
            assert second[:64] != first
            steps = journal.data.get('transactions', {})
            journal.set('transactions', {**steps, label: {'pending': button}})
            await js(f'document.querySelector("#privacy-{button}").click()')
            txid = await wait('document.querySelector("#privacy-status").textContent.match(/^[0-9a-f]{64}/)?.[0]')
            state = await request('status')
            row = next(row for row in state['history'] if row['txid'] == txid)
            key = '/'.join([sample, state['context'], state['keys'][member or 'owner']])
            raw = json.dumps(row['publicTransaction']).lower()
            assert await js(f"""(()=>{{const opening=JSON.parse(sessionStorage.getItem({json.dumps(key)}));
                return opening.salt.length===64 && !{json.dumps(raw)}.includes(opening.salt);}})()""")
            steps[label] = row
            journal.set('transactions', steps)
            await verify(row)
            return row

        def opening(state, role):
            return '/'.join([sample, state['context'], state['keys'][role]])

        async def compete(label, body):
            races = journal.data.get('races', {})
            if label not in races:
                journal.set('races', {**races, label: {'pending': True}})
                races[label] = await request('race', body)
                journal.set('races', races)
            candidates = races[label]
            assert sorted(item['state'] for item in candidates) == ['node-rejected', 'submitted'], candidates
            winner = next(item['record'] for item in candidates if item['state'] == 'submitted')
            assert len({item['record']['feeInput'] for item in candidates}) == 2
            await verify(winner)
            print(label, [(item['state'], item['record']['txid']) for item in candidates], flush=True)
            return winner

        await page('/' + sample, 'document.querySelector("#privacy-domain")?.textContent.length>0')
        if not (await request('status'))['roles']:
            if not journal.data:
                await wallet()
            await open_sample()
        state = await open_sample()
        assert journal.data.get('standalone_roles', state['roles']) == state['roles']
        journal.set('standalone_roles', state['roles'])
        await fund('owner', state['roles']['owner'], 10)
        await fund('commit-executor', state['roles']['executor'], 2)
        racing = '--race' in sys.argv[4:] or '--cancel-race' in sys.argv[4:]
        if racing:
            await fund('commit-outsider', state['roles']['outsider'], 2)
        await open_sample()
        row = await ui_commit('standalone-commit', 'create', delay='30' if racing else '300')
        point = row['outpoint']
        reveal = {'outpoint': point, '_opening': opening(state, 'owner')}
        if '--cancel' in sys.argv[4:]:
            await step('cancel', 'cancel', {'outpoint': point})
            await sweep(state['roles'], 'cancel')
            return
        if racing:
            mode = 'cancel-reveal' if '--cancel-race' in sys.argv[4:] else 'reveal-reveal'
            if mode not in journal.data.get('races', {}):
                await observe(lambda: request('status'), lambda status: status.get('live') is not None and
                    int(status['daa']) >= int(status['live']['readyDaa']), seconds=180)
            await compete(mode, {**reveal, 'mode': mode})
            if mode == 'cancel-reveal':
                await sweep(state['roles'], 'cancel_race')
                return
            await sweep({role: state['roles'][role] for role in ['executor', 'outsider']}, 'standalone')
            sample = 'secret-voting'
            state = await open_sample()
            await fund('vote-executor', state['roles']['executor'], 2)
            await fund('vote-outsider', state['roles']['outsider'], 2)
            await open_sample()
            row = await step('proposal', 'create', {'delay': '30'})
            row = await compete('commit-commit', {'outpoint': row['outpoint'], 'mode': 'commit-commit',
                'member': 'alice', 'digest': 'ac' * 32, 'otherMember': 'bob', 'otherDigest': 'bd' * 32})
            assert row['created'][0]['state']['committed'] in (1, 2)
            if 'refund' not in journal.data.get('transactions', {}):
                await observe(lambda: request('status'), lambda status: status.get('live') is not None and
                    int(status['daa']) >= int(status['live']['readyDaa']), seconds=180)
            await step('refund', 'refund', {'outpoint': row['outpoint']})
            await sweep(state['roles'], 'vote_race')
            return
        await negative('early', 'test', {**reveal, 'scenario': 'early'})
        await negative('zero', 'test', {**reveal, 'scenario': 'zero'})
        await negative('disabled', 'test', {**reveal, 'scenario': 'disabled'})
        if 'standalone-reveal' not in journal.data.get('transactions', {}):
            await observe(lambda: request('status'), lambda status: status.get('live') is not None and
                int(status['daa']) >= int(status['live']['readyDaa']), seconds=180)
        for scenario in ('message', 'salt', 'owner', 'drain'):
            await negative('standalone-' + scenario, 'test', {**reveal, 'scenario': scenario})
        await step('standalone-reveal', 'reveal', reveal)
        await negative('standalone-replay', 'reveal', reveal, 409)
        await sweep({'executor': state['roles']['executor']}, 'standalone')

        sample = 'secret-voting'
        state = await open_sample()
        assert journal.data.get('vote_roles', state['roles']) == state['roles']
        journal.set('vote_roles', state['roles'])
        await fund('vote-executor', state['roles']['executor'], 3)
        await open_sample()
        row = await step('proposal', 'create', {'delay': '300'})
        covenant_id = row['created'][0]['covenantId']
        await negative('premature-open', 'test', {'outpoint': row['outpoint'], 'scenario': 'phase'})
        for member, vote in [('alice', '01'), ('bob', '00'), ('carol', '01')]:
            row = await ui_commit('commit-' + member, 'commit', member, vote)
            assert row['created'][0]['state']['yes'] == row['created'][0]['state']['no'] == 0
            if member == 'alice':
                await negative('duplicate-commit', 'test', {'outpoint': row['outpoint'], 'member': member,
                    'digest': 'aa' * 32, 'scenario': 'duplicate'})
            if member == 'bob':
                await negative('binding-id', 'test', {'outpoint': row['outpoint'], 'member': 'carol',
                    'digest': 'aa' * 32, 'scenario': 'id'})
        row = await step('open', 'open', {'outpoint': row['outpoint']})
        await negative('late-commit', 'commit', {'outpoint': row['outpoint'], 'member': 'alice', 'digest': 'aa' * 32}, 409)
        for member in ('alice', 'bob', 'carol'):
            vote = {'outpoint': row['outpoint'], 'member': member, '_opening': opening(state, member)}
            if member == 'alice':
                for scenario in ('message', 'salt', 'owner', 'tally', 'bitmap', 'drain'):
                    await negative('vote-' + scenario, 'test', {**vote, 'scenario': scenario})
            row = await step('reveal-' + member, 'reveal', vote)
            if member == 'alice':
                await negative('vote-replay', 'reveal', {**vote, 'outpoint': row['outpoint']}, 409)
        row = await step('finalize', 'finalize', {'outpoint': row['outpoint']})
        result = row['created'][0]
        assert result['covenantId'] == covenant_id and result['state']['yes'] == 2 and result['state']['no'] == 1
        await step('close', 'close', {'outpoint': row['outpoint']})
        await sweep(state['roles'], 'vote')


if __name__ == '__main__':
    asyncio.run(main())
