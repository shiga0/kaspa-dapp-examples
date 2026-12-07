import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8840}"
sample = "recovery"
page_path = "/recovery"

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

        connected = 'document.querySelector("#recovery-wallet")?.textContent.includes("connected")'
        await page(page_path, 'document.querySelector("#recovery-wallet")?.textContent.length>0')
        if not await js(connected):
            assert not journal.data, 'Existing wallet keys are unavailable.'
            await wallet()
            await page(page_path, connected)
        if not (await request('status'))['roles']:
            assert not journal.data, 'Existing role keys are unavailable.'
            await js('document.querySelector("#recovery-generate").click()')
            await wait('document.querySelectorAll("#recovery-roles li").length === 9')
        roles = (await request('status'))['roles']
        assert journal.data.get('roles', roles) == roles
        journal.set('roles', roles)
        for role, amount in [('owner', 16), ('executor', 4), ('outsider', 3)]:
            await fund(role, roles[role], amount)
        await page(page_path, connected)
        assert await wait('!document.querySelector("#recovery-compile").disabled')
        await js('document.querySelector("#recovery-compile").click()')
        await wait('document.querySelector("#recovery-compiled").textContent.includes("bytes")')
        compiled = await request('compile', {'delay': '300'})
        journal.set('compiled_bytes', len(compiled['bytecode']) // 2)
        if 'create' not in journal.data.get('transactions', {}):
            assert (await browser_api('recovery/create', {'amount': '10000000000', 'delay': '300'}))['status'] == 409
        initial = (await step('create', 'create', {'amount': '1000000000', 'delay': '300'}))['created'][0]
        covenant_id = initial['covenantId']
        assert initial['kas'] == '1000000000' and initial['state']['nonce'] == 0
        active = (await step('deposit', 'deposit', {'outpoint': initial['outpoint'], 'amount': '200000000'}))['created'][0]
        assert active['kas'] == '1200000000'
        active = (await step('pay-original', 'pay', {'outpoint': active['outpoint'], 'amount': '100000000',
            'recipient': 'recipient'}))['created'][0]
        assert active['kas'] == '1100000000'

        def args(row, pair='alice,bob', candidate='candidate'):
            return {'outpoint': row['outpoint'], 'pair': pair, 'candidate': candidate, 'amount': '100000000',
                    'recipient': 'recipient'}

        async def approved_request(label, row, pair, candidate):
            saved = journal.data.get('transactions', {}).get(label)
            if saved:
                assert 'txid' in saved, f'Reconcile {label} in public history.'
                await verify(saved)
                return saved['created'][0]
            params = args(row, pair, candidate)
            # Exercise browser controls on the first approval flow.
            if label == 'request-ab':
                await page(page_path, connected)
                await js('document.querySelector("#recovery-prepare").click()')
                await wait('!document.querySelector("#recovery-alice").disabled')
                draft = (await request('status'))['draft']
            else:
                draft = await request('prepare', params)
            tx = {'txid': draft['txid']}
            await negative(label + '-zero-approvals', 'submit', tx, 409)
            first, second = pair.split(',')
            if label == 'request-ab':
                await js('document.querySelector("#recovery-alice").click()')
                await wait('document.querySelector("#recovery-draft").textContent.includes("1/2")')
            else:
                await request('approve', {**tx, 'guardian': first})
            await negative(label + '-one-approval', 'submit', tx, 409)
            await negative(label + '-duplicate', 'approve', {**tx, 'guardian': first}, 409)
            await request('approve', {**tx, 'guardian': second})
            assert (await request('status'))['draft']['approvals'] == [first, second]
            submitted = await step(label, 'submit', tx)
            assert submitted['txid'] == draft['txid']
            assert submitted['created'][0]['kas'] == row['kas']
            assert submitted['created'][0]['covenantId'] == covenant_id
            return submitted['created'][0]

        async def wait_ready(row):
            state = await observe(lambda: request('status'), lambda state: state.get('live') is not None and
                state['live']['outpoint'] == row['outpoint'] and int(state['daa']) >= int(state['live']['readyDaa']), seconds=180)
            return {'daa': state['daa'], 'ready': state['live']['readyDaa'], 'created': state['live']['creationDaa']}

        async def race(label, active, mode, pair='alice,bob', candidate='candidate'):
            races = journal.data.get('races', {})
            if label not in races:
                journal.set('races', {**races, label: {'pending': True}})
                races[label] = await request('race', {**args(active, pair, candidate), 'mode': mode})
                journal.set('races', races)
            result = races[label]
            assert sorted(row['state'] for row in result) == ['node-rejected', 'submitted'], result
            winner = next(row['record'] for row in result if row['state'] == 'submitted')
            await verify(winner)
            print(mode, [(row['state'], row['record']['txid']) for row in result], flush=True)
            return winner['created'][0]

        for scenario in ['single', 'duplicate', 'unknown', 'proof', 'candidate', 'nonce', 'policy', 'tag', 'id', 'drain', 'replay', 'guardianpay']:
            await negative(scenario, 'test', {**args(active), 'scenario': scenario})
        pending = await approved_request('request-ab', active, 'alice,bob', 'candidate')
        await negative('stale-outpoint', 'prepare', args(active), 409)
        await negative('early-application', 'finalize', args(pending), 409)
        for scenario in ['early', 'zero', 'disabled', 'unauthorized', 'guardiancancel']:
            await negative(scenario, 'test', {**args(pending), 'scenario': scenario})
        active = (await step('cancel', 'cancel', args(pending)))['created'][0]
        assert active['state']['owner'] == 'owner' and active['state']['nonce'] == 1
        await negative('replayed-draft', 'submit', {'txid': pending['outpoint'].split(':')[0]}, 409)
        pending = await approved_request('request-ac', active, 'alice,carol', 'candidate')
        if 'finalize-first' not in journal.data.get('transactions', {}):
            journal.set('first_maturity', await wait_ready(pending))
        for scenario in ['finalizecandidate', 'finalizedrain']:
            await negative(scenario, 'test', {**args(pending), 'scenario': scenario})
        active = (await step('finalize-first', 'finalize', args(pending)))['created'][0]
        assert active['state']['owner'] == 'candidate' and active['state']['nonce'] == 2
        await negative('oldowner', 'test', {**args(active), 'scenario': 'oldowner'})
        active = (await step('replacement-pay', 'pay', args(active)))['created'][0]
        pending = await approved_request('request-bc', active, 'bob,carol', 'next')
        if 'finalize-race' not in journal.data.get('races', {}):
            journal.set('second_maturity', await wait_ready(pending))
        active = await race('finalize-race', pending, 'finalize-finalize')
        assert active['state']['owner'] == 'next' and active['state']['nonce'] == 3
        competing = await race('payment-race', active, 'pay-request')
        active = (await step('cancel-payment-race', 'cancel', args(competing)))['created'][0] if competing['state']['pending'] else competing
        pending = await race('request-race', active, 'request-request')
        if 'cancel-finalize-race' not in journal.data.get('races', {}):
            journal.set('third_maturity', await wait_ready(pending))
        active = await race('cancel-finalize-race', pending, 'cancel-finalize')
        row = await step('close', 'close', args(active))
        assert row['created'][0]['address'] == roles[active['state']['owner']]
        assert row['created'][0]['kas'] == active['kas']
        assert (await request('status')).get('live') is None
        await sweep(roles)


if __name__ == '__main__':
    asyncio.run(main())
