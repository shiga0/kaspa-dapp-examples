import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8805}"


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
                result = await observe(lambda: browser_api('dao/' + action), lambda r: r['status'] == 200)
            else:
                result = await browser_api('dao/' + action, body)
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
            await accepted(row['txid'])

            async def inspect():
                data = await request('status')
                proposal = next(item for item in data['proposals'] if item['id'] == row['proposalId'])
                history = proposal['history']
                if not any(item['outpoint'] == row['outpoint'] for item in history):
                    return {'ready': False}
                for spent in (item for item in history if item['spent'] == row['outpoint']):
                    if spent['confirmation']['state'] == 'accepted':
                        break
                else:
                    if proposal['current'] is None:
                        return {'ready': False}
                    if proposal['current']['outpoint'] != row['outpoint']:
                        return {'ready': False}
                state = await account(row['address'])
                if row['spent']:
                    old = next(item for item in history if item['outpoint'] == row['spent'])
                    before = await account(old['address'])
                    if any(item['outpoint'] == row['spent'] for item in before['utxos']):
                        return {'ready': False}
                if proposal['current'] and proposal['current']['outpoint'] == row['outpoint']:
                    if not any(item['outpoint'] == row['outpoint'] and item['amount'] == row['kas'] and
                               item['covenantId'] == row['covenantId'] for item in state['utxos']):
                        return {'ready': False}
                return {'ready': True}

            await observe(inspect, lambda result: result['ready'])
            assert row['mask'].bit_count() == row['yes'] + row['no']
            print(row['action'], row['txid'], row['yes'], row['no'], row['status'], row['mass'], row['fee'], flush=True)

        async def step(label, action, body):
            steps = journal.data.get('transactions', {})
            if label not in steps:
                steps[label] = {'pending': action}
                journal.set('transactions', steps)
                steps[label] = await request(action, body)
                journal.set('transactions', steps)
            row = steps[label]
            if not row.get('txid'):
                raise RuntimeError(f'Pending operation {label}. Reconcile its public TXID before resuming.')
            await verify(row)
            return row

        def turn(row, member, choice):
            return dict(proposalId=row['proposalId'], outpoint=row['outpoint'], member=member, choice=choice)

        async def reject(label, row, member, scenario):
            checks = journal.data.get('rejections', {})
            if label not in checks:
                result = await request('test', {**turn(row, member, 1), 'scenario': scenario})
                assert result['state'] == 'node-rejected', result
                checks[label] = result
                journal.set('rejections', checks)
            print('node-rejected', label, checks[label]['txid'], flush=True)

        async def race(label, row, votes):
            races = journal.data.get('races', {})
            if label not in races:
                races[label] = {'pending': True}
                journal.set('races', races)
                races[label] = await request('race', {**turn(row, 'alice', 1), 'votes': votes})
                journal.set('races', races)
            result = races[label]
            assert not result.get('pending'), f'Pending race {label}. Reconcile both candidates.'
            assert sorted(entry['state'] for entry in result['outcomes']) == ['node-rejected', 'submitted'], result
            winner = result['row']
            assert winner['covenantId'] == row['covenantId']
            await verify(winner)
            rejected = next(entry for entry in result['outcomes'] if entry['state'] == 'node-rejected')
            indexed = await browser_api('acceptance?txid=' + rejected['txid'])
            assert indexed['status'] == 200 and indexed['body']['state'] != 'accepted', indexed
            print('race', label, result['outcomes'], flush=True)
            return winner

        await page('/dao', 'Boolean(document.querySelector("#dao-proposal"))')
        data = await request('status')
        if not data.get('roles'):
            if journal.data.get('roles'):
                raise RuntimeError('Original browser session expired.')
            await wallet()
            data = await request('generate', {})
        if journal.data.get('roles') and journal.data['roles'] != data['roles']:
            raise RuntimeError('The browser has a different wallet session.')
        journal.set('roles', data['roles'])
        for role, amount in [('founder', 8), ('executor', 3)]:
            await fund(role, data['roles'][role], amount)

        def metadata(title):
            return dict(title=title, description='Public verification of fixed membership and a committed 2 KAS payment.')

        a0 = await step('a0', 'create', metadata('Fund Kaspa Developer Education'))
        for scenario in ['outsider', 'signature', 'inflate', 'rollback', 'commitment', 'principal']:
            await reject(scenario, a0, 'alice', scenario)
        a1 = await step('a1', 'vote', turn(a0, 'alice', 1))
        await reject('duplicate', a1, 'alice', 'duplicate')
        a2 = await step('a2', 'vote', turn(a1, 'bob', 1))
        a3 = await step('a3', 'vote', turn(a2, 'carol', 1))
        assert (a3['yes'], a3['no'], a3['status']) == (3, 0, 'Approved')
        assert a3['covenantId'] == a0['covenantId']
        await reject('closed', a3, 'dave', 'closed')

        closed = await browser_api('dao/vote', turn(a3, 'dave', 1))
        assert closed['status'] == 409, closed
        stale = await browser_api('dao/vote', turn(a0, 'dave', 1))
        assert stale['status'] == 409, stale

        b0 = await step('b0', 'create', metadata('Second Proposal'))
        assert b0['covenantId'] != a0['covenantId'] and b0['proposalId'] != a0['proposalId']
        assert b0['daoId'] == a0['daoId']
        if 'b1' not in journal.data['transactions']:
            outsider = await browser_api('dao/vote', turn(b0, 'executor', 1))
            assert outsider['status'] == 400, outsider
        b1 = await step('b1', 'vote', turn(b0, 'alice', 0))
        b2 = await step('b2', 'vote', turn(b1, 'bob', 0))
        assert (b2['yes'], b2['no'], b2['status']) == (0, 2, 'Rejected')

        c0 = await step('c0', 'create', metadata('Concurrent Proposal'))
        c1 = await race('same member', c0, [dict(member='alice', choice=1), dict(member='alice', choice=0)])
        c2 = await race('different members', c1, [dict(member='bob', choice=1), dict(member='carol', choice=1)])
        loser = 'carol' if c2['member'] == 'bob' else 'bob'
        await step('c3', 'vote', turn(c2, loser, 1))

        await page('/dao', 'document.querySelectorAll("#dao-proposal option").length === 3')
        assert await js('document.querySelector("#dao-overview").textContent.includes("Approved 1")')
        assert await js('document.querySelector("#dao-yes").disabled')

        sweeps = journal.data.get('sweeps', {})
        for role in ('founder', 'executor'):
            if role not in sweeps:
                sweeps[role] = {'pending': True}
                journal.set('sweeps', sweeps)
                sweeps[role] = await request('sweep', dict(role=role))
                journal.set('sweeps', sweeps)
            assert sweeps[role].get('txid'), f'Pending sweep for {role}'
            await accepted(sweeps[role]['txid'])
            await observe(lambda: account(data['roles'][role]), lambda state: state['total'] == '0')
            print('returned', role, sweeps[role]['amount'], flush=True)


if __name__ == '__main__':
    asyncio.run(main())
