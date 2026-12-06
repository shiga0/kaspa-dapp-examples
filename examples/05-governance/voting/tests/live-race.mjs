// This test spends 3 test KAS from the local Faucet in a separate Voting session.
// docker compose exec -T node-connection node --input-type=module < examples/05-governance/voting/tests/live-race.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setTimeout as pause } from 'node:timers/promises';
import { createStateCovenant } from './counter/counter.mjs';
import { voting } from './05-governance/voting/scripts/voting.mjs';

const sdk = createRequire(import.meta.url)('./sdk/kaspa.js');
const origin = 'http://127.0.0.1:8787';
let cookie;

async function api(path, body) {
  const headers = { Origin: origin };
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(origin + '/api/devnet/' + path, {
    headers, method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12_000),
  });
  cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
  const data = await response.json();
  assert.ok(response.ok, `${path}: ${JSON.stringify(data)}`);
  return data;
}

async function waitFor(get) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const result = await get();
    if (result) return result;
    await pause(1000);
  }
  assert.fail('Timed out waiting for Devnet acceptance.');
}

assert.equal(process.env.KASPA_NETWORK, 'devnet');
const url = new URL(process.env.KASPA_RPC_URL ||
  `ws://${process.env.KASPA_RPC_HOST}:${process.env.KASPA_RPC_PORT}`);
assert.ok(['host.docker.internal', 'localhost', '127.0.0.1'].includes(url.hostname));
const rpc = new sdk.RpcClient({ url: url.href, networkId: 'devnet', encoding: sdk.Encoding.Borsh });
const candidates = [];
try {
  await rpc.connect({ strategy: sdk.ConnectStrategy.Fallback, timeoutDuration: 4000 });
  const info = await rpc.getServerInfo();
  assert.equal(info.networkId, 'devnet');

  const wallet = await api('wallet', {});
  const funding = await api('faucet', { destination: wallet.address, amount: '3' });
  const acceptance = (_, __, txid) => api('acceptance?txid=' + txid);
  await waitFor(async () => (await acceptance(null, null, funding.txid)).state === 'accepted');
  const genesis = await api('voting/create', {});
  const current = await waitFor(async () => {
    const { current } = await api('voting/status');
    return current.unspent && current;
  });

  function inputId(entry) {
    const outpoint = entry.outpoint;
    try {
      return `${outpoint.transactionId}:${outpoint.index}`;
    } finally {
      outpoint.free();
    }
  }

  async function withUtxos(_, __, address, use) {
    const { entries } = await rpc.getUtxosByAddresses([address]);
    try {
      const rows = entries.map(entry => {
        const utxo = entry.entry;
        const covenantId = utxo.covenantId;
        try {
          return { outpoint: inputId(entry), amount: String(entry.amount), coinbase: entry.isCoinbase,
            covenantId: covenantId?.toString() };
        } finally {
          covenantId?.free();
          utxo.free();
        }
      });
      return await use(entries, rows);
    } finally {
      for (const entry of entries) entry.free();
    }
  }

  class RequestError extends Error {
    constructor(status, message) {
      super(message);
      this.status = status;
    }
  }

  const run = createStateCovenant({ sdk, RequestError, withUtxos, inputId, acceptance }, voting);
  const buildOnly = {
    getFeeEstimate: () => rpc.getFeeEstimate(),
    async submitTransaction({ transaction }) {
      const candidate = new sdk.Transaction(transaction);
      candidates.push(candidate);
      return { transactionId: candidate.id };
    },
  };
  await Promise.all(['yes', 'no'].map(choice => run({
    action: 'add', rpc: buildOnly, info, signal: AbortSignal.timeout(15_000),
    wallet: { voting: [structuredClone(genesis)] }, expectedOutpoint: current.outpoint, choice,
  })));

  const results = await Promise.allSettled(candidates.map(transaction =>
    rpc.submitTransaction({ transaction, allowOrphan: false })));
  const winner = results.find(result => result.status === 'fulfilled');
  const loser = results.find(result => result.status === 'rejected');
  assert.ok(winner && loser, JSON.stringify(results));
  assert.match(String(loser.reason), /double.spend|already spent|missing (?:tx )?outpoint|orphan|conflict/i);
  const winnerId = winner.value.transactionId;
  const loserId = candidates.find(candidate => candidate.id !== winnerId).id;
  const confirmed = await waitFor(async () => {
    const result = await acceptance(null, null, winnerId);
    return result.state === 'accepted' && result;
  });
  assert.equal((await acceptance(null, null, loserId)).state, 'not-yet-indexed');
  console.log(JSON.stringify({ outpoint: current.outpoint, winnerId, loserId,
    acceptingBlock: confirmed.block, rejection: String(loser.reason) }));
} finally {
  for (const candidate of candidates) candidate.free();
  await rpc.disconnect();
  rpc.free();
}
