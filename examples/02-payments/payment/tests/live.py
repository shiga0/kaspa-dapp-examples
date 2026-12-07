import asyncio
import json
import sys
import urllib.parse as u
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal, observe

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8812}"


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
                result = await observe(lambda: browser_api('payments/' + action), lambda r: r['status'] == 200)
            else:
                result = await browser_api('payments/' + action, body)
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

        async def checkpoint(key, factory):
            steps = journal.data.get('steps', {})
            if key not in steps:
                steps[key] = {'pending': True}
                journal.set('steps', steps)
                steps[key] = await factory()
                journal.set('steps', steps)
            value = steps[key]
            if value.get('pending') is True:
                raise RuntimeError(f'Pending operation {key}; reconcile the public history before resuming.')
            return value

        async def new_invoice(name, seconds=600):
            return await checkpoint('invoice ' + name, lambda: request('invoice',
                dict(description=name, amount='2', seconds=seconds)))

        async def send(label, **body):
            async def execute():
                draft = await request('preview', body)
                assert draft['network'] == 'devnet' and len(draft['outputs']) <= 2
                return await request('submit', {'id': draft['id']})
            row = await checkpoint('payment ' + label, execute)
            await accepted(row['txid'])
            await observe(lambda: request('status'), lambda data:
                any(item['txid'] == row['txid'] and item.get('acceptedAt') for item in data['payments']))
            if not journal.data.get('balance_checked', {}).get(label):
                await observe(lambda: account(row['to']), lambda ledger:
                    any(item['outpoint'] == f"{row['txid']}:{row['outputIndex']}" and item['amount'] == row['amount']
                        for item in ledger['utxos']))
                journal.set('balance_checked', {**journal.data.get('balance_checked', {}), label: True})
            print(label, row['txid'], row['amount'], row['mass'], row['fee'], flush=True)
            return row

        async def invoice_state(invoice, expected):
            await observe(lambda: request('status'), lambda data:
                any(item['id'] == invoice['id'] and item['status'] == expected for item in data['invoices']))

        await page('/payment', 'Boolean(document.querySelector("#pay-setup"))')
        data = await request('status')
        if not data.get('roles'):
            if journal.data.get('roles'):
                raise RuntimeError('Original session expired.')
            await wallet()
            data = await request('setup', {})
        roles = data['roles']
        if journal.data.get('roles') and roles != journal.data['roles']:
            raise RuntimeError('Use the original payment session.')
        journal.set('roles', roles)
        for role, amount in [('customer', 15), ('supporter', 5)]:
            await fund(role, roles[role], amount)
        await fund('small input', roles['customer'], 1)

        exact = await new_invoice('Kaspa Developer Book')
        under = await new_invoice('Underpayment')
        over = await new_invoice('Overpayment')
        timed = await new_invoice('Expiry', 1)
        assert exact['qr'].startswith('data:image/svg+xml;base64,')
        if 'payment late' not in journal.data['steps']:
            await invoice_state(timed, 'Expired')

        def payment(invoice, amount):
            return dict(kind='payment', invoiceId=invoice['id'], amount=amount)

        if not journal.data.get('negative_initial'):
            forged = await request('verify', dict(invoiceId=exact['id'], txid='bb' * 32, outputIndex=0))
            assert forged['status'] == 'Unpaid' and forged['confirmation']['state'] != 'accepted'
            for amount in ('0', '-1', '0.000000001', '999999999999999999999', '9999'):
                result = await browser_api('payments/preview', payment(exact, amount))
                assert result['status'] in (400, 409), result
            for destination in ('x', 'kaspa:' + exact['address'].split(':')[1]):
                result = await browser_api('payments/preview', dict(kind='micropayment', amount='1', destination=destination))
                assert result['status'] == 400, result
            journal.set('negative_initial', True)

        row = await send('exact', **payment(exact, '2'))
        await invoice_state(exact, 'Paid')
        valid = dict(invoiceId=exact['id'], txid=row['txid'], outputIndex=row['outputIndex'])
        assert (await request('verify', valid))['status'] == 'Paid'
        mismatch = await browser_api('payments/verify', {**valid, 'invoiceId': under['id']})
        assert mismatch['status'] == 409, mismatch
        await send('under', **payment(under, '1'))
        await invoice_state(under, 'Underpaid')
        await send('over', **payment(over, '3'))
        await invoice_state(over, 'Overpaid')
        await send('late', **payment(timed, '2'))
        await invoice_state(timed, 'Late Payment')

        await send('tip supporter', kind='tipping', payer='supporter', amount='1')
        await send('tip customer', kind='tipping', payer='customer', amount='0.5')
        profile = (await request('status'))['creator']
        assert profile['count'] == 2 and profile['total'] == '150000000', profile
        source = journal.data.get('measurement_input')
        if source is None:
            coins = (await account(roles['customer']))['utxos']
            source = max((item for item in coins if item['spendable']), key=lambda item: int(item['amount']))
            journal.set('measurement_input', source)
        fresh = source['outpoint']
        measurements = journal.data.get('measurements')
        if measurements is None:
            measurements = await request('measure', dict(kind='micropayment', input=fresh))
            journal.set('measurements', measurements)
        print('measurement', [(row['kas'], row['sdk'], row.get('mass'), row.get('fee')) for row in measurements], flush=True)
        for amount, select in [('0.01', None), ('0.1', fresh), ('0.2', fresh), ('0.5', None)]:
            key = 'micro ' + amount
            if key not in journal.data.get('micro_outcomes', {}):
                candidate = await browser_api('payments/preview', dict(kind='micropayment', amount=amount, input=select))
                if candidate['status'] != 200:
                    assert candidate['status'] in (409, 422), candidate
                    journal.set('micro_outcomes', {**journal.data.get('micro_outcomes', {}), key: candidate})
                    continue
                journal.set('micro_outcomes', {**journal.data.get('micro_outcomes', {}), key: {'status': 200}})
            if journal.data['micro_outcomes'][key]['status'] == 200:
                await send(key, kind='micropayment', amount=amount, input=select)
        assert any(row['status'] == 200 for row in journal.data['micro_outcomes'].values())
        replay = await browser_api('payments/submit', {'id': row['id']})
        assert replay['status'] == 409, replay
        await page('/payment', 'document.querySelector("#pay-selected")?.options.length === 4')
        assert await js('!document.querySelector("#pay-qr").hidden')
        await page('/tipping', 'document.querySelector("#pay-creator")?.textContent.includes("2 accepted tips")')

        sweep_wallets = [(role, addr, {'role': role}) for role, addr in roles.items()]
        sweep_wallets += [(inv['id'], inv['address'], {'invoiceId': inv['id']}) for inv in (exact, under, over, timed)]
        for label, addr, arguments in sweep_wallets:
            for attempt in range(12):
                key = f'sweep {label}' + (f' {attempt + 1}' if attempt else '')
                recorded = journal.data['steps'].get(key)
                if not recorded and int((await account(addr))['total']) == 0:
                    break
                returned = await checkpoint(key, lambda: request('sweep', arguments))
                await accepted(returned['txid'])
                await observe(lambda: account(addr), lambda ledger:
                    not set(returned['inputs']) & {coin['outpoint'] for coin in ledger['utxos']})
            else:
                raise RuntimeError(f'Unresolved remaining balance for {label}.')
        balances = {label: (await account(addr))['total'] for label, addr, _ in sweep_wallets}
        journal.set('balances', balances)
        assert all(int(amount) == 0 for amount in balances.values()), balances
        print('all test wallets cleared', flush=True)


if __name__ == '__main__':
    asyncio.run(main())
