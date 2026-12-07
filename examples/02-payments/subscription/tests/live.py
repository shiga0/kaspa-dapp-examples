import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8815}"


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
                result = await observe(lambda: browser_api('subscription/' + action), lambda r: r['status'] == 200)
            else:
                result = await browser_api('subscription/' + action, body)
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

        async def step(key, action, body):
            steps = journal.data.get('steps', {})
            if key not in steps:
                steps[key] = {'pending': True}
                journal.set('steps', steps)
                steps[key] = await request(action, body)
                journal.set('steps', steps)
            row = steps[key]
            if row.get('pending') is True:
                raise RuntimeError(f'Pending operation {key}; reconcile the public history first.')
            if row.get('txid'):
                await accepted(row['txid'])
                print(key, row['txid'], row.get('mass'), row.get('fee'), flush=True)
            return row

        def params(row):
            return dict(id=row['subscriptionId'], outpoint=row['outpoint'])

        async def snapshot(row, mature=False):
            async def load():
                return await request('status')

            def ready(data):
                item = next(contract for contract in data['contracts'] if contract['id'] == row['subscriptionId'])
                record = next((entry for entry in item['history'] if entry['txid'] == row['txid']), None)
                if not record or record.get('confirmation', {}).get('state') != 'accepted':
                    return False
                if mature:
                    current = item['current']
                    return current and current['txid'] == row['txid'] and int(data['daa']) >= int(current['nextDaa'])
                return True

            data = await observe(load, ready)
            return next(item for item in data['contracts'] if item['id'] == row['subscriptionId'])

        async def verify(row):
            await accepted(row['txid'])
            c = await snapshot(row)
            if row.get('kas') and c['history'][-1]['txid'] == row['txid']:
                await observe(lambda: account(row['address']), lambda record:
                    any(item['outpoint'] == row['outpoint'] and item['amount'] == row['kas'] and
                        item['covenantId'] == row['covenantId'] for item in record['utxos']))
            if row.get('spent'):
                old = next(item for item in c['history'] if item['outpoint'] == row['spent'])
                await observe(lambda: account(old['address']), lambda record:
                    all(item['outpoint'] != row['spent'] for item in record['utxos']))
            checked = journal.data.get('payouts', {})
            if row.get('destination') and row['txid'] not in checked:
                await observe(lambda: account(row['destination']), lambda record:
                    any(item['outpoint'] == f"{row['txid']}:{row['payoutIndex']}" and item['amount'] == row['paid']
                        for item in record['utxos']))
                checked[row['txid']] = row['paid']
                journal.set('payouts', checked)

        async def reject(label, row, scenario):
            checks = journal.data.get('rejections', {})
            if label not in checks:
                result = await request('test', {**params(row), 'scenario': scenario})
                assert result['state'] == 'node-rejected', result
                checks[label] = result
                journal.set('rejections', checks)
            print('rejected', label, checks[label]['txid'], flush=True)

        async def race(label, row, action):
            races = journal.data.get('races', {})
            if label not in races:
                await snapshot(row, mature=True)
                races[label] = {'pending': True}
                journal.set('races', races)
                races[label] = await request(action, params(row))
                journal.set('races', races)
            result = races[label]
            assert not result.get('pending'), f'Unknown race {label}'
            assert sorted(item['state'] for item in result['outcomes']) == ['node-rejected', 'submitted'], result
            await verify(result['row'])
            rejected = next(item for item in result['outcomes'] if item['state'] == 'node-rejected')
            indexed = await browser_api('acceptance?txid=' + rejected['txid'])
            assert indexed['status'] == 200 and indexed['body']['state'] != 'accepted', indexed
            print('race', label, result['outcomes'], flush=True)
            return result['row']

        await page('/subscription', 'document.querySelector("#sub-source")?.textContent.includes("contract Subscription")')
        data = await request('status')
        if not data.get('roles'):
            if journal.data.get('roles'):
                raise RuntimeError('Original browser session expired.')
            await wallet()
            data = await request('setup', {})
        roles = {name: item['address'] for name, item in data['roles'].items()}
        if journal.data.get('roles') and journal.data['roles'] != roles:
            raise RuntimeError('Use the original wallet session.')
        journal.set('roles', roles)
        for role, amount in [('subscriber', 25), ('provider', 2), ('executor', 4), ('attacker', 2)]:
            await fund(role, roles[role], amount)

        plan = await step('plan', 'plan', dict(name='Kaspa Developer Membership', delay=240))
        manual = await step('manual', 'subscribe', dict(planId=plan['id'], mode='manual'))
        prepaid = await step('prepaid', 'subscribe', dict(planId=plan['id'], mode='prepaid'))

        async def invoice(label, item, amount):
            subscription_id = item['id']
            invoice = await step(label + ' invoice', 'invoice', dict(id=subscription_id))
            key = label + ' payment'
            if key not in journal.data['steps']:
                duplicate = await browser_api('subscription/invoice', dict(id=subscription_id))
                assert duplicate['status'] == 409, duplicate
                draft = await request('preview', dict(id=subscription_id))
                assert int(draft['amount']) == amount and draft['to'] == invoice['address'], draft
                row = await step(key, 'submit', dict(id=subscription_id, draftId=draft['id']))
            else:
                row = await step(key, 'submit', {})
            await observe(lambda: request('status'), lambda data:
                any(i['id'] == invoice['id'] and i['status'] == 'Paid' for sub in data['manual'] for i in sub['invoices']))
            return row

        await invoice('initial', manual, 200000000)
        await invoice('renewal', manual, 200000000)
        await invoice('prepaid', prepaid, 600000000)
        await step('manual stopped', 'stop', dict(id=manual['id']))
        status = await request('status')
        assert {item['mode']: item['status'] for item in status['manual']} == {'manual': 'Cancelled', 'prepaid': 'Completed'}

        a0 = await step('deposit A', 'deposit', dict(planId=plan['id']))
        await verify(a0)
        await reject('early', a0, 'early')
        if 'race payment' not in journal.data.get('races', {}):
            await snapshot(a0, mature=True)
            for fault in ('destination', 'amount', 'id', 'state', 'thirdparty'):
                await reject(fault, a0, fault)
        a1 = await race('race payment', a0, 'race')
        assert a1['remaining'] == 2
        if 'A pay 2' not in journal.data['steps']:
            premature = await browser_api('subscription/pay', params(a0))
            assert premature['status'] == 409, premature
            await snapshot(a1, mature=True)
        a2 = await step('A pay 2', 'pay', params(a1))
        await verify(a2)
        if 'A pay 3' not in journal.data['steps']:
            await snapshot(a2, mature=True)
        a3 = await step('A pay 3', 'pay', params(a2))
        await verify(a3)
        assert a3['status'] == 'Completed' and a3['remaining'] == 0
        completed = await browser_api('subscription/pay', params(a3))
        assert completed['status'] == 409

        b0 = await step('deposit B', 'deposit', dict(planId=plan['id']))
        await verify(b0)
        if 'B pay 1' not in journal.data['steps']:
            await snapshot(b0, mature=True)
        b1 = await step('B pay 1', 'pay', params(b0))
        await verify(b1)
        b2 = await race('race cancel', b1, 'racecancel')
        if b2['status'] != 'Cancelled':
            b2 = await step('cancel B', 'cancel', params(b2))
            await verify(b2)
        assert b2['status'] == 'Cancelled'
        stopped = await browser_api('subscription/pay', params(b2))
        assert stopped['status'] == 409

        data = await request('status')
        assert all(item['current'] is None for item in data['contracts'])
        wallets = [(role, address, {'role': role}) for role, address in roles.items()]
        wallets += [(item['id'], item['address'], {'invoiceId': item['id']})
                    for sub in data['manual'] for item in sub['invoices']]
        for name, address, options in wallets:
            for number in range(12):
                key = f'return {name} {number}'
                if key not in journal.data['steps'] and int((await account(address))['total']) == 0:
                    break
                row = await step(key, 'sweep', options)
                await observe(lambda: account(address), lambda record:
                    not set(row['inputs']) & {item['outpoint'] for item in record['utxos']})
            else:
                raise RuntimeError(f'Unresolved normal KAS: {name}')
        balances = {name: (await account(address))['total'] for name, address, _ in wallets}
        assert not any(int(value) for value in balances.values())
        journal.set('balances', balances)
        print('zero remaining normal KAS and no live contract', flush=True)


if __name__ == '__main__':
    asyncio.run(main())
