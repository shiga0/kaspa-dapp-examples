const learner = process.env.KASPA_SPEEDRUN_LEARNER === '1';

export async function readChallengeEvidence({ wallet, rpc, info, signal, acceptance, indexer, withUtxos, getFaucet, runWorkspace }) {
  let indexed;
  try { indexed = await indexer(rpc, signal); }
  catch { indexed = { state: 'unavailable' }; }
  const node = { version: info.serverVersion, network: info.networkId, synced: info.isSynced };
  const result = { node, indexed, learner, transfer: null, counter: null };
  if (!wallet) return result;
  const transfer = wallet.speedrunTransfer;
  const readWallet = callback => withUtxos(rpc, info, wallet.address, (_, rows) => callback(rows));
  const ledger = await readWallet(rows => ({
    zero: rows.length === 0, total: rows.reduce((sum, row) => sum + BigInt(row.amount), 0n).toString(),
    spendable: rows.reduce((sum, row) => sum + (row.spendable ? BigInt(row.amount) : 0n), 0n).toString(),
    utxos: rows.map(({ outpoint, amount, spendable }) => ({ outpoint, amount, spendable })),
  }));
  result.wallet = { address: wallet.address, ...ledger };
  const workspace = await runWorkspace({ action: 'status', rpc, info, signal, wallet, localRpc: true });
  const reclaims = workspace.sweeps;
  const returnsAfter = async evidence => {
    if (!ledger.zero) return false;
    const rows = reclaims.slice(evidence.returnOffset);
    if (!rows.length) return false;
    const observed = await Promise.all(rows.map(row => acceptance(rpc, signal, row.txid)));
    return observed.every(row => row.state === 'accepted');
  };

  if (transfer && transfer.to === getFaucet().address) {
    const approved = await acceptance(rpc, signal, transfer.txid);
    if (approved.state === 'accepted' && !transfer.observed && transfer.change !== '0') {
      const paid = await withUtxos(rpc, info, transfer.to, (_, rows) =>
        rows.find(row => row.outpoint.startsWith(transfer.txid + ':') && row.amount === transfer.payment));
      const change = ledger.utxos.find(row => row.outpoint.startsWith(transfer.txid + ':') && row.amount === transfer.change);
      if (paid && change && transfer.inputs.every(point => !ledger.utxos.some(row => row.outpoint === point))) {
        transfer.observed = { payment: paid.outpoint, change: change.outpoint, returnOffset: reclaims.length };
      }
    }
    result.transfer = { txid: transfer.txid, acceptance: approved.state, observed: transfer.observed ?? null,
      plan: { input: transfer.input, payment: transfer.payment, fee: transfer.fee, change: transfer.change },
      returned: transfer.observed ? await returnsAfter(transfer.observed) : false };
  }

  if (!learner) return result;
  const update = workspace.history.findLast(row => row.template === 'counter' && row.action === 'increment' &&
    row.confirmation?.state === 'accepted' && row.previous?.count === 0 && row.created[0]?.state?.count === 1);
  if (!update) return result;
  const successor = update.created[0];
  const genesis = workspace.history.find(row => row.template === 'counter' && row.action === 'genesis' &&
    row.confirmation?.state === 'accepted' && row.created[0]?.outpoint === successor.genesisOutpoint);
  if (!genesis || update.spent !== genesis.created[0].outpoint || successor.covenantId !== genesis.created[0].covenantId ||
      successor.kas !== '300000000' || genesis.created[0].kas !== successor.kas) return result;
  if (!wallet.speedrunCounter || wallet.speedrunCounter.txid !== update.txid) {
    if (workspace.active.some(row => row.outpoint === successor.outpoint && row.live && row.covenantId === successor.covenantId)) {
      // The workspace's live flag reconciles the actual P2SH, amount, ID and outpoint.
      wallet.speedrunCounter = { txid: update.txid, outpoint: successor.outpoint, returnOffset: reclaims.length };
    }
  }
  const observed = wallet.speedrunCounter?.txid === update.txid ? wallet.speedrunCounter : null;
  const close = workspace.history.find(row => row.template === 'counter' && row.action === 'close' &&
    row.confirmation?.state === 'accepted' && row.spent === successor.outpoint && row.created[0]?.kas === successor.kas &&
    row.created[0]?.address === wallet.address);
  const rejected = workspace.rejections?.some(row => row.covenantId === successor.covenantId && row.scenario === 'successor');
  result.counter = { genesis: genesis.txid, increment: update.txid, covenantId: successor.covenantId,
    observed: Boolean(observed), rejected: Boolean(rejected), close: close?.txid ?? null,
    returned: close && observed && !workspace.active.length ? await returnsAfter(observed) : false };
  return result;
}
