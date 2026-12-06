// docker compose exec -T node-connection node --input-type=module < examples/01-basics/tests/devnet.test.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { createDevnetApi } from './wallet/devnet.mjs';

const sdk = createRequire(import.meta.url)('./sdk/kaspa.js');
const hash = 'a'.repeat(64);
let account;
let entries = [];

function utxo({ transactionId = hash, amount, blockDaaScore, isCoinbase }) {
  const script = sdk.payToAddressScript(account);
  const scriptPublicKey = { version: script.version, script: script.script };
  script.free();
  return {
    amount, blockDaaScore, isCoinbase, scriptPublicKey,
    get outpoint() { return { transactionId, index: 0, free() {} }; },
    entry: { free() {} },
    free() {},
  };
}

test('Devnet wallet, maturity, preview and checked signing', async t => {
  const rpc = { getUtxosByAddresses: async () => ({ entries }) };
  const info = { hasUtxoIndex: true, virtualDaaScore: 2000n };
  const signal = new AbortController().signal;
  const handler = createDevnetApi({
    sdk, network: 'devnet', restUrl: 'http://127.0.0.1:1/',
    withNode: action => action(rpc, info, signal),
  });
  const server = createServer((req, res) => handler(req, res, new URL(req.url, 'http://localhost')));
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let cookie;
  async function request(path, status, body, requestOrigin = origin) {
    const headers = { Origin: requestOrigin };
    if (cookie) headers.Cookie = cookie;
    const options = { headers };
    if (body !== undefined) {
      options.method = 'POST';
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    const response = await fetch(origin + '/api/devnet/' + path, options);
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    return { data, response };
  }

  await request('wallet', 403, {}, 'http://example.com');
  const { data: wallet, response } = await request('wallet', 201, {});
  assert.deepEqual(Object.keys(wallet).sort(), ['address', 'draft', 'expiresAt', 'lastTransfer']);
  account = wallet.address;
  assert.match(account, /^kaspadev:/);
  assert.match(response.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  cookie = response.headers.get('set-cookie').split(';')[0];

  const keypair = sdk.Keypair.random();
  const recipient = keypair.toAddress('devnet');
  const mainnet = keypair.toAddress('mainnet');
  const destination = recipient.toString();
  const mainnetAddress = mainnet.toString();
  recipient.free();
  mainnet.free();
  keypair.free();

  await request('preview', 400, { destination: mainnetAddress, amount: '1' });
  await request('preview', 400, { destination, amount: '0.000000001' });
  await request('preview', 409, { destination, amount: '1' });

  entries = [
    utxo({ amount: 500_000_000n, blockDaaScore: 1000n, isCoinbase: true }),
    utxo({ transactionId: 'b'.repeat(64), amount: 700_000_000n, blockDaaScore: 1001n, isCoinbase: true }),
  ];
  const { data: balance } = await request('account', 200);
  assert.equal(balance.total, '1200000000');
  assert.equal(balance.spendable, '500000000');
  assert.deepEqual(balance.utxos.map(row => row.remaining), ['0', '1']);
  await request('preview', 409, { destination, amount: '1', input: 'b'.repeat(64) + ':0' });
  const { data: draft } = await request('preview', 200, { destination, amount: '1', input: hash + ':0' });
  assert.equal(draft.amount, '100000000');
  assert.deepEqual(draft.inputs, [hash + ':0']);
  assert.equal(BigInt(draft.amount) + BigInt(draft.change) + BigInt(draft.fee), 500_000_000n);
  await request('submit', 409, { id: draft.id });
  const { data: signed } = await request('sign', 200, { id: draft.id });
  assert.equal(signed.signed, true);
  entries = [];
  await request('submit', 409, { id: draft.id });
  for (let i = 0; i < 101; i++) {
    entries.push(utxo({ transactionId: i.toString(16).padStart(64, '0'),
      amount: 1n, blockDaaScore: 1000n, isCoinbase: false }));
  }
  const { data: secondPage } = await request('account?page=2', 200);
  assert.equal(secondPage.spendable, '101');
  assert.equal(secondPage.utxoCount, 101);
  assert.equal(secondPage.pages, 2);
  assert.equal(secondPage.utxos.length, 1);
  await request('account?page=0', 400);
});
