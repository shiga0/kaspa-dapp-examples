import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8798}"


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

        async def ticket(action, body=None):
            if body is None:
                result = await observe(lambda: browser_api('ticket/' + action), lambda r: r['status'] == 200)
            else:
                result = await browser_api('ticket/' + action, body)
                if result['status'] != 200:
                    raise RuntimeError(f'{action}: {result}')
            return result['body']

        async def settled(record, previous=None):
            async def read():
                status = await browser_api('ticket/status')
                if status['status'] != 200:
                    return status
                for asset in status['body']['assets']:
                    if asset['history'][-1]['outpoint'] == record['outpoint'] and asset['live']:
                        current = await account(record['address'])
                        if any(u['outpoint'] == record['outpoint'] and u['covenantId'] == record['covenantId']
                               and u['amount'] == '100000000' for u in current['utxos']):
                            if not previous or not any(u['outpoint'] == previous['outpoint'] for u in
                                                       (await account(previous['address']))['utxos']):
                                return {'verified': True}
                return {}
            await observe(read, lambda result: result.get('verified'), seconds=100)
            await accepted(record['txid'])
            print(record['action'], record['txid'], flush=True)

        async def fund(role, address, amount):
            funding = journal.data.get('funding', {})
            item = funding.get(role)
            if item:
                if 'txid' not in item:
                    raise RuntimeError(f'Pending Faucet request for {role}. Reconcile it before continuing.')
                await accepted(item['txid'])
                return
            await page('/faucet?' + u.urlencode({'address': address}), 'document.querySelector("#request-kas")?.disabled===false')
            funding[role] = {'address': address, 'amount': amount}
            journal.set('funding', funding)
            await js(f'document.querySelector("#faucet-amount").value="{amount}"; document.querySelector("#faucet-form").requestSubmit()')
            item = funding[role]
            item['txid'] = await wait('document.querySelector("#faucet-txid")?.textContent || ""')
            journal.set('funding', funding)
            await accepted(item['txid'])

        async def movement(label, action, body, previous=None):
            rows = journal.data.get('transactions', {})
            if label in rows:
                record = rows[label]
                if 'txid' not in record:
                    raise RuntimeError(f'Pending mutation {label}. Reconcile it before continuing.')
            else:
                rows[label] = {'pending': action, 'outpoint': previous and previous['outpoint']}
                journal.set('transactions', rows)
                record = await ticket(action, body)
                rows[label] = record
                journal.set('transactions', rows)
            state = await ticket('status')
            history = next((asset['history'] for asset in state['assets']
                            if any(item['txid'] == record['txid'] for item in asset['history'])), None)
            if not history or history[-1]['txid'] == record['txid']:
                await settled(record, previous)
            return record

        await page('/ticket', 'document.querySelector("#ticket-wallet")?.textContent.length>0')
        has_wallet = await js('document.querySelector("#ticket-wallet").textContent.includes("expires")')
        if not has_wallet:
            if journal.data:
                raise RuntimeError('Existing wallet session is unavailable. No new wallet or Faucet request was attempted.')
            await wallet()
            await page('/ticket', 'document.querySelector("#ticket-wallet")?.textContent.includes("expires")')
        state = await ticket('status')
        if not state['roles']:
            if journal.data:
                raise RuntimeError('Existing participants are unavailable.')
            state = await ticket('generate', {})
        participants = state['roles']
        if journal.data.get('roles', participants) != participants:
            raise RuntimeError('Wallet session does not match the journal.')
        journal.set('roles', participants)
        if not state.get('event'):
            await ticket('create', {})
        await ticket('compile', {})
        for role in ('organizer', 'alice', 'bob'):
            await fund(role, participants[role]['address'], 5)
        await page('/ticket', 'document.querySelector("#ticket-wallet")?.textContent.includes("expires")')
        first = await movement('issue-a', 'issue', {})
        def params(record, **extra):
            return dict(asset=record['covenantId'], outpoint=record['outpoint'], **extra)
        moved = await movement('transfer-a', 'transfer', params(first, role='bob'), first)
        negatives = journal.data.get('negative', {})
        async def negative(label, action, body, expected):
            if label in negatives:
                return
            result = await browser_api('ticket/' + action, body)
            negatives[label] = result
            journal.set('negative', negatives)
            print(label, result, flush=True)
            if result['status'] != expected or (expected == 200 and result['body'].get('state') != 'node-rejected'):
                raise RuntimeError(f'Unexpected negative result: {label}')
        if 'redeem-a' not in journal.data['transactions']:
            for scenario in ('owner-only', 'validator-only', 'wrong-validator', 'duplicate', 'metadata', 'event', 'validator', 'id', 'collateral'):
                await negative(scenario, 'test', params(moved, scenario=scenario), 200)
            await ticket('signowner', params(moved))
            await negative('one-approval', 'redeem', params(moved), 409)
            await ticket('signvalidator', params(moved))
        used = await movement('redeem-a', 'redeem', params(moved), moved)
        assert used['used'] == 1 and used['metadataHash'] == first['metadataHash']
        await negative('rollback', 'test', params(used, scenario='rollback'), 200)
        await negative('used-transfer', 'transfer', params(used, role='alice'), 409)
        await negative('stale-redeem', 'redeem', params(moved), 409)
        other = await movement('issue-b', 'issue', {})
        assert other['covenantId'] != first['covenantId'] and other['used'] == 0
        competing = await movement('issue-c', 'issue', {})
        if 'race' not in journal.data:
            journal.set('race', {'pending': competing['outpoint']})
            race = await ticket('race', params(competing))
            journal.set('race', race)
        race = journal.data['race']
        assert sum(item['accepted'] for item in race['results']) == 1 and any(item.get('rejected') for item in race['results'])
        winner = next(item['record'] for item in race['results'] if item['accepted'])
        await settled(winner, competing)
        verified = await ticket('verify')
        assert len(verified['assets']) == 3 and all(a['verified'] for a in verified['assets'])
        journal.set('assets', verified['assets'])
        await js('document.querySelector("#ticket-refresh").click()')
        await wait('document.querySelector("#ticket-verify")?.disabled===false')
        await js('document.querySelector("#ticket-verify").click()')
        await wait('document.querySelector("#ticket-summary")?.textContent.includes("Genesis, live covenant and metadata verified.")')
        journal.set('browserMetadataVerified', True)
        returns = journal.data.get('returns', {})
        for role, participant in participants.items():
            for _ in range(20):
                ledger = await account(participant['address'])
                if int(ledger['total']) == 0:
                    break
                if 'pending' in returns:
                    raise RuntimeError('Pending sweep. Reconcile before continuing.')
                journal.set('returns', {**returns, 'pending': role})
                tx = await ticket('sweep', {'role': role})
                returns[tx['txid']] = tx
                journal.set('returns', returns)
                await accepted(tx['txid'])
        balances = {role: (await account(participant['address']))['total'] for role, participant in participants.items()}
        journal.set('balances', balances)
        assert all(value == '0' for value in balances.values()), balances
        print('Normal KAS balances', balances, flush=True)


asyncio.run(main())
