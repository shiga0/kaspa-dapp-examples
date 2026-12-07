import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8846}"
sample = "tic-tac-toe"
page_path = "/tic-tac-toe"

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

        async def refresh_board():
            await page(page_path, 'document.querySelector("#game-state")?.textContent.includes("Current DAA")')

        def next_args(row, cell=0):
            return {'outpoint': row['outpoint'], 'cell': str(cell), 'x': True, 'o': True}

        async def game(name, delay='300'):
            return (await step(name + '-create', 'create', {'delay': delay}))['created'][0]

        async def browser_move(label, live, cell):
            if label in journal.data.get('transactions', {}):
                return (await step(label, 'move', next_args(live, cell)))['created'][0]
            await refresh_board()
            await wait(f'!document.querySelectorAll("#game-board button")[{cell}].disabled')
            steps = journal.data.get('transactions', {})
            journal.set('transactions', {**steps, label: {'pending': 'move'}})
            await js(f'document.querySelectorAll("#game-board button")[{cell}].click()')
            txid = await wait('document.querySelector("#game-status").textContent.match(/^[0-9a-f]{64}/)?.[0]')
            state = await request('status')
            row = next(row for row in state['history'] if row['txid'] == txid)
            steps[label] = row
            journal.set('transactions', steps)
            await verify(row)
            return row['created'][0]

        async def wait_ready(live):
            state = await observe(lambda: request('status'), lambda state: state.get('live') is not None and
                state['live']['outpoint'] == live['outpoint'] and int(state['daa']) >= int(state['live']['readyDaa']), seconds=180)
            return {'daa': state['daa'], 'ready': state['live']['readyDaa'], 'created': state['live']['creationDaa']}

        async def race(label, live, mode):
            races = journal.data.get('races', {})
            if label not in races:
                journal.set('races', {**races, label: {'pending': True}})
                races[label] = await request('race', {**next_args(live), 'other': '1', 'mode': mode})
                journal.set('races', races)
            outcomes = races[label]
            assert sorted(item['state'] for item in outcomes) == ['node-rejected', 'submitted'], outcomes
            assert len({item['record']['feeInput'] for item in outcomes}) == 2
            winner = next(item['record'] for item in outcomes if item['state'] == 'submitted')
            await verify(winner)
            print(label, [(item['state'], item['record']['txid']) for item in outcomes], flush=True)
            return winner

        await refresh_board()
        state = await request('status')
        if not state['roles']:
            assert not journal.data, 'Expected the original verification session.'
            await wallet()
            await refresh_board()
            await js('document.querySelector("#game-generate").click()')
            await wait('document.querySelectorAll("#game-roles li").length === 5')
            state = await request('status')
        roles = state['roles']
        assert journal.data.get('roles', roles) == roles
        journal.set('roles', roles)
        await fund('owner', roles['owner'], 30)
        if journal.data['funding']['owner']['amount'] < 30:
            await fund('owner-topup', roles['owner'], 24)
        await fund('executor', roles['executor'], 4)
        await fund('attacker', roles['attacker'], 3)
        await refresh_board()

        for name, moves, outcome in [
            ('x-win', [0, 3, 1, 4, 2], 1),
            ('o-win', [0, 3, 1, 4, 8, 5], 2),
            ('draw', [0, 1, 2, 4, 3, 5, 7, 6, 8], 3),
        ]:
            live = await game(name)
            covenant = live['covenantId']
            if name == 'x-win':
                for scenario in ('wrongturn', 'attacker', 'range', 'multiple', 'rollback', 'count', 'winner', 'id', 'game', 'drain', 'omission'):
                    await negative(scenario, 'test', {**next_args(live), 'scenario': scenario})
            for index, cell in enumerate(moves):
                label = f'{name}-{index + 1}'
                if name == 'x-win' and index == 0:
                    old = live
                    live = await browser_move(label, live, cell)
                    await negative('occupied', 'test', {**next_args(live), 'scenario': 'occupied'})
                    await negative('stale', 'move', next_args(old), 409)
                else:
                    live = (await step(label, 'move', next_args(live, cell)))['created'][0]
                assert live['state']['moves'] == index + 1 and live['covenantId'] == covenant and live['kas'] == '300000000'
            assert live['state']['result'] == outcome, live
            if name == 'x-win':
                await negative('terminal', 'test', {**next_args(live, 5), 'scenario': 'terminal'})
            elif name == 'draw':
                await negative('draw-terminal', 'move', next_args(live), 409)
            row = await step(name + '-close', 'close', next_args(live))
            assert row['created'][0]['address'] == roles['owner'] and row['created'][0]['kas'] == '300000000'

        live = await game('cancel')
        await negative('unilateral', 'test', {**next_args(live), 'scenario': 'unilateral'})
        await step('cancel', 'cancel', next_args(live))
        live = await game('timeout')
        for scenario in ('early', 'zero', 'disabled'):
            await negative(scenario, 'test', {**next_args(live), 'scenario': scenario})
        if 'timeout' not in journal.data.get('transactions', {}):
            journal.set('timeout_maturity', await wait_ready(live))
        await step('timeout', 'timeout', next_args(live))

        for mode in ('movemove', 'movetimeout', 'cancelmove'):
            live = await game(mode, '30')
            if mode == 'movetimeout' and mode not in journal.data.get('races', {}):
                journal.set('race_maturity', await wait_ready(live))
            row = await race(mode, live, mode)
            if 'state' in row['created'][0]:
                await step(mode + '-cancel', 'cancel', next_args(row['created'][0]))

        assert (await request('status')).get('live') is None
        await sweep(roles)


if __name__ == '__main__':
    asyncio.run(main())
