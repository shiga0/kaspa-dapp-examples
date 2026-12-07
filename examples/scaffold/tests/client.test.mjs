import assert from 'node:assert/strict';
import test from 'node:test';
import { createReadClient } from './scaffold/lib/client.mjs';

const txid = 'a'.repeat(64);
const sink = 'b'.repeat(64);
const acceptingBlockHash = 'c'.repeat(64);

test('acceptance requires the indexer and a wRPC chain block', async t => {
  const rpc = { getBlockDagInfo: async () => ({ network: 'devnet' }),
    getBlock: async () => ({ block: { verboseData: { isChainBlock: true }, header: { timestamp: 100n } } }) };
  t.mock.method(globalThis, 'fetch', async url => new Response(JSON.stringify(url.pathname === '/info/network'
    ? { networkName: 'kaspa-devnet', sink } : [{ transactionId: txid, accepted: true, acceptingBlockHash }])));
  const { acceptance } = createReadClient('http://localhost:8000');
  const signal = new AbortController().signal;
  assert.deepEqual(await acceptance(rpc, signal, txid, true), {
    txid, state: 'accepted', block: acceptingBlockHash, source: 'REST indexer and wRPC', acceptedAt: 100,
  });
  rpc.getBlock = async () => ({ block: { verboseData: { isChainBlock: false } } });
  assert.deepEqual(await acceptance(rpc, signal, txid), { txid, state: 'not-yet-indexed' });
});

test('a negative indexer result and an unavailable indexer differ', async t => {
  let networkName = 'kaspa-devnet';
  t.mock.method(globalThis, 'fetch', async url => new Response(JSON.stringify(url.pathname === '/info/network'
    ? { networkName, sink } : [{ transactionId: txid, accepted: false }])));
  const { acceptance } = createReadClient('http://localhost:8000');
  const rpc = { getBlockDagInfo: async () => ({ network: 'devnet' }), getBlock: async () => ({}) };
  const signal = new AbortController().signal;
  assert.equal((await acceptance(rpc, signal, txid)).state, 'not-yet-indexed');
  networkName = 'kaspa-mainnet';
  assert.equal((await acceptance(rpc, signal, txid)).state, 'indexer-unavailable');
});
