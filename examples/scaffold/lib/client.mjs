const HASH = /^[0-9a-f]{64}$/;

export function createReadClient(restUrl) {
  async function indexer(rpc, signal) {
    const status = await rest('/info/network', signal);
    if (status.networkName !== 'kaspa-devnet' || !HASH.test(status.sink)) throw new Error('REST node mismatch.');
    signal.throwIfAborted();
    await rpc.getBlock({ hash: status.sink, includeTransactions: false });
    return { network: status.networkName, sink: status.sink, state: 'verified', source: 'REST indexer' };
  }

  async function rest(path, signal, options) {
    const result = await fetch(new URL(path, restUrl), {
      ...options, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
    });
    if (!result.ok) throw new Error('REST request failed.');
    return result.json();
  }

  async function acceptance(rpc, signal, txid, withTimestamp = false) {
    try {
      const dag = await rpc.getBlockDagInfo();
      if (dag.network !== 'devnet') throw new Error('Unexpected RPC network.');
      await indexer(rpc, signal);
      const results = await rest('/transactions/acceptance', signal, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionIds: [txid] }),
      });
      const record = results.find(row => row.transactionId === txid);
      if (!record || typeof record.accepted !== 'boolean') throw new Error('Invalid acceptance response.');
      if (record.accepted && HASH.test(record.acceptingBlockHash)) {
        signal.throwIfAborted();
        const block = await rpc.getBlock({ hash: record.acceptingBlockHash, includeTransactions: false });
        if (block.block?.verboseData?.isChainBlock) {
          return { txid, state: 'accepted', block: record.acceptingBlockHash, source: 'REST indexer and wRPC',
            ...(withTimestamp ? { acceptedAt: Number(block.block.header?.timestamp) } : {}) };
        }
      }
    } catch {
      return { txid, state: 'indexer-unavailable' };
    }
    return { txid, state: 'not-yet-indexed' };
  }

  return { rest, indexer, acceptance };
}
