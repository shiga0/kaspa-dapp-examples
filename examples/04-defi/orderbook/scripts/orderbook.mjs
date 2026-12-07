import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const bidCompiler = fileURLToPath(new URL('compile_bid.py', import.meta.url));
const bidSource = readFileSync(new URL('../contracts/bid.sil', import.meta.url), 'utf8');
const MATCH_FEE = 10_000_000n;
const source = readFileSync(new URL('../contracts/order.sil', import.meta.url), 'utf8');
const ROLES = ['issuer', 'alice', 'bob', 'carol', 'dave'];

export function createOrderbook({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Orderbook' });

  function generate(wallet) {
    if (wallet.orderbook) return;
    const roles = {};
    try {
      for (const role of ROLES.slice(1)) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ issuer: wallet, ...roles }).map(([role, payer]) =>
        [role, publicKey(payer)]));
      if (new Set(Object.values(keys)).size !== ROLES.length) throw new Error('Participant keys must be distinct.');
      wallet.orderbook = { roles, keys, history: [], sweeps: [], bids: [], bidHistory: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  async function artifact(owner, amount, price, signal, call = {}) {
    const compiled = await compileAsset(compiler, { owner, amount, price: Number(price), ...call }, signal);
    const builder = sdk.ScriptBuilder.fromScript(compiled.bytecode);
    const script = builder.createPayToScriptHashScript();
    const address = sdk.addressFromScriptPublicKey(script, 'devnet');
    try {
      return { ...compiled, address: address.toString(), script: { version: script.version, script: script.script } };
    } finally {
      address.free();
      script.free();
      builder.free();
    }
  }

  function unlock(artifact, signature) {
    if (artifact.purchase) return redeem(artifact, artifact.call);
    const index = artifact.call?.indexOf(PLACEHOLDER) ?? -1;
    if (index < 0 || index !== artifact.call.lastIndexOf(PLACEHOLDER)) throw new Error('Unexpected Orderbook ABI.');
    return redeem(artifact, artifact.call.slice(0, index) + signature + artifact.call.slice(index + PLACEHOLDER.length));
  }

  function redeem(artifact, call) {
    const builder = sdk.ScriptBuilder.fromScript(artifact.bytecode);
    try {
      return builder.encodePayToScriptHashSignatureScript(call);
    } finally {
      builder.free();
    }
  }

  async function build(rpc, signal, { payer, sponsor, entry, current, outputs, id,
    genesis = false, signer = payer.key, payment = null, destination = payer.address }) {
    const inputs = entry ? [input(entry, unlock(current, PLACEHOLDER)), input(sponsor)] : [input(sponsor)];
    const additional = outputs.reduce((sum, item) => sum + item.value, payment?.value ?? 0n) - (entry?.amount ?? 0n);
    const { estimate } = await rpc.getFeeEstimate();
    signal.throwIfAborted();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      const change = sponsor.amount - fee - additional;
      if (change <= 0n) throw new RequestError(409, 'A separate KAS input must cover collateral and fees.');
      const tx = makeTx(inputs, [...outputs.map(item => output(item.script, item.value, id)),
        ...(payment ? [output(payment.address, payment.value)] : []), output(destination, change)], genesis);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        const signed = inputs.map((item, index) => {
          const protectedInput = Boolean(entry) && index === 0;
          const signature = protectedInput && current.purchase ? PLACEHOLDER
            : sdk.createInputSignature(tx, index, protectedInput ? signer : payer.key, sdk.SighashType.All);
          return { ...item, signatureScript: protectedInput ? unlock(current, signature) : signature };
        });
        tx.inputs = signed;
        tx.finalize().free();
        const actualMass = sdk.calculateTransactionMass('devnet', tx, 0);
        keep = true;
        return { tx, mass: String(actualMass), fee: String(fee), amount: String(outputs[0]?.value ?? change), change: String(change) };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Unable to calculate a fee within the supported transaction mass.');
  }

  function candidates(history) {
    const live = new Map();
    for (const row of history) {
      if (row.confirmation?.state !== 'accepted') continue;
      live.delete(row.spent);
      for (const output of row.outputs) live.set(output.outpoint, output);
    }
    return [...live.values()];
  }

  async function show(rpc, info, signal, wallet) {
    const store = wallet?.orderbook;
    const history = store?.history.slice() ?? [];
    const latest = history.at(-1);
    if (latest) latest.confirmation = await acceptance(rpc, signal, latest.txid);
    const balances = store ? Object.fromEntries(await Promise.all(Object.entries({ issuer: wallet, ...store.roles })
      .map(async ([role, payer]) => [role, { address: payer.address, kas: await withUtxos(rpc, info, payer.address,
        (_, rows) => String(rows.reduce((sum, row) => sum + BigInt(row.amount), 0n))) }]))) : null;
    const live = (await Promise.all(candidates(history).map(item =>
      withProtected(rpc, info, item, (_, row) => row ? item : null)))).filter(Boolean);
    const placedAt = new Map(history.flatMap((row, index) => row.action === 'place' ? [[row.orderId, index]] : []));
    const orders = live.filter(item => item.price !== '0').sort((a, b) => {
      const diff = BigInt(a.price) - BigInt(b.price);
      return diff < 0n ? -1 : diff > 0n ? 1 : placedAt.get(a.orderId) - placedAt.get(b.orderId);
    });
    const bids = await Promise.all((store?.bids ?? []).map(async bid => {
      const latest = store.bidHistory.findLast(row => row.bidId === bid.id);
      latest.confirmation = await acceptance(rpc, signal, latest.txid);
      if (latest.confirmation.state !== 'accepted') return { ...bid, status: 'Pending' };
      if (latest.action !== 'bid') return { ...bid, status: latest.action === 'match' ? 'Filled' : 'Cancelled' };
      const current = await withProtected(rpc, info, bid, entry => Boolean(entry));
      return { ...bid, status: !current ? 'Unavailable' : orders.some(row => row.outpoint === bid.listing)
        ? 'Open' : 'Stale' };
    }));
    return { source, bidSource, balances, history, live, orders, bids, bidHistory: store?.bidHistory ?? [],
      sweeps: store?.sweeps ?? [] };
  }

  function price(value) {
    if (typeof value !== 'string' || !/^\d{1,3}(\.\d{1,8})?$/.test(value)) {
      throw new RequestError(400, 'Enter a positive KAS price with at most eight decimals.');
    }
    const [whole, fraction = ''] = value.split('.');
    const amount = BigInt(whole) * CARRIER + BigInt(fraction.padEnd(8, '0'));
    if (amount < 1n || amount > 100n * CARRIER) throw new RequestError(400, 'Price outside 1 sompi to 100 KAS.');
    return amount;
  }

  function units(value) {
    if (typeof value !== 'string' || !/^[1-9]\d{0,3}$/.test(value) || Number(value) > 1000) {
      throw new RequestError(400, 'Enter an integer quantity from 1 to 1,000.');
    }
    return Number(value);
  }

  function record(built, action, sponsor, outputs, fields = {}) {
    return fundingRecord(built, { action, feeInput: inputId(sponsor), mass: built.mass, ...fields,
      outputs: outputs.map(({ bytecode, call, value, ...row }, index) => ({
        ...row, outpoint: built.tx.id + ':' + index, covenantId: fields.covenantId, kas: String(CARRIER),
        orderId: row.price === '0' ? undefined : row.orderId ?? built.tx.id + ':' + index,
      })) });
  }

  function spk(script) {
    return script.version.toString(16).padStart(4, '0') + script.script;
  }

  async function bidArtifact(terms, signal, route) {
    const compiled = await compileAsset(bidCompiler, { ...terms, route }, signal);
    const builder = sdk.ScriptBuilder.fromScript(compiled.bytecode);
    const script = builder.createPayToScriptHashScript();
    const address = sdk.addressFromScriptPublicKey(script, 'devnet');
    try {
      return { ...compiled, address: address.toString(), script: { version: script.version, script: script.script } };
    } finally {
      address.free();
      script.free();
      builder.free();
    }
  }

  async function bidAction({ action, rpc, info, signal, body, store, roles }) {
    const selected = candidates(store.history);
    if (action === 'bid') {
      const listing = selected.find(row => row.outpoint === body.outpoint && row.price !== '0');
      if (!listing || !ROLES.includes(body.role) || body.role === listing.role || store.bids.length >= 12) {
        throw new RequestError(400, 'Choose a live sell listing and another participant as buyer.');
      }
      const payer = roles[body.role];
      const delivery = await artifact(store.keys[body.role], listing.quantity, 0n, signal);
      const [listingTxid, listingIndex] = listing.outpoint.split(':');
      const principal = BigInt(listing.price) * BigInt(listing.quantity);
      if (principal < CARRIER || principal > 50n * CARRIER) throw new RequestError(400, 'Bid principal must be 1–50 KAS.');
      const locked = principal + CARRIER + MATCH_FEE;
      const terms = { buyer: store.keys[body.role], seller: store.keys[listing.role], asset: listing.covenantId,
        listingTxid, listingIndex: Number(listingIndex), listingScript: spk(listing.script),
        deliveryScript: spk(delivery.script), principal: Number(principal) };
      const next = await bidArtifact(terms, signal);
      return withProtected(rpc, info, listing, entry => {
        if (!entry) throw new RequestError(409, 'The sell listing was spent.');
        return withFunds(rpc, info, payer, locked, async sponsor => {
          signal.throwIfAborted();
          const built = await build(rpc, signal, { payer, sponsor, outputs: [{ ...next, value: locked }], genesis: true });
          const bid = { id: built.tx.id + ':0', outpoint: built.tx.id + ':0', covenantId: genesisId(built.tx), terms,
            listing: listing.outpoint, listingId: listing.orderId, role: body.role, seller: listing.role, price: listing.price,
            quantity: listing.quantity, principal: String(principal), kas: String(locked), address: next.address, script: next.script };
          const row = fundingRecord(built, { action, bidId: bid.id, mass: built.mass, feeInput: inputId(sponsor),
            scriptBytes: next.bytecode.length / 2, bid, inputCount: 1, outputCount: 2 });
          store.bids.push(bid);
          try {
            return await broadcast(rpc, signal, built, store.bidHistory, row);
          } finally {
            if (!store.bidHistory.includes(row)) store.bids.pop();
          }
        });
      });
    }
    const bid = store.bids.find(item => item.id === body.bidId);
    if (!bid) throw new RequestError(409, 'Select a bid from this session.');
    const last = store.bidHistory.findLast(row => row.bidId === bid.id);
    if (last.action !== 'bid' || (last.confirmation = await acceptance(rpc, signal, last.txid)).state !== 'accepted') {
      throw new RequestError(409, 'Select an accepted open bid.');
    }
    const test = action === 'testbid';
    const fault = test ? body.scenario : null;
    if (test && !['refund', 'recipient', 'payment', 'asset'].includes(fault)) throw new RequestError(400, 'Choose a test case.');
    const cancel = action === 'cancelbid' || fault === 'refund';
    const payer = roles[bid.role];
    const alternate = bid.role === 'dave' ? 'carol' : 'dave';
    const bidder = await bidArtifact(bid.terms, signal, cancel ? 'refund' : 'matchOrder');
    return withProtected(rpc, info, bid, bidEntry => {
      if (!bidEntry) throw new RequestError(409, 'The bid is already spent.');
      if (cancel) return withFunds(rpc, info, payer, 0n, async sponsor => {
        const bidInput = input(bidEntry, unlock(bidder, PLACEHOLDER));
        const feeInput = input(sponsor);
        // Fixed, separately funded fee avoids deducting from the locked bid principal.
        const change = sponsor.amount - MATCH_FEE;
        if (change <= 0n) throw new RequestError(409, 'Fund the bidder for the refund transaction fee.');
        const tx = makeTx([bidInput, feeInput], [output(fault ? roles[alternate].address : payer.address, bidEntry.amount),
          output(payer.address, change)], false);
        const built = { tx, amount: bid.kas, change: String(change), fee: String(MATCH_FEE) };
        try {
          tx.inputs = [bidInput, feeInput].map((item, i) => {
            const sig = sdk.createInputSignature(tx, i, payer.key, sdk.SighashType.All);
            return { ...item, signatureScript: i ? sig : unlock(bidder, sig) };
          });
          tx.finalize().free();
        } catch (error) {
          tx.free();
          throw error;
        }
        const row = fundingRecord(built, { action: 'cancelbid', bidId: bid.id, mass: String(sdk.calculateTransactionMass('devnet', tx, 0)),
          feeInput: inputId(sponsor), refund: bid.kas, destination: payer.address, inputCount: 2, outputCount: 2 });
        if (!test) return broadcast(rpc, signal, built, store.bidHistory, row);
        return rejectBid(rpc, built, row, store.bidHistory);
      });
      const listing = selected.find(item => item.outpoint === bid.listing);
      if (!listing) throw new RequestError(409, 'The listing is stale. Cancel the bid to release its KAS.');
      return withProtected(rpc, info, listing, async entry => {
        if (!entry) throw new RequestError(409, 'The listing is stale.');
        const [sold, delivered] = await Promise.all([
          artifact(store.keys[listing.role], listing.quantity, BigInt(listing.price), signal,
            { route: 'fill', recipient: store.keys[bid.role], units: bid.quantity }),
          artifact(store.keys[fault === 'recipient' ? alternate : bid.role], bid.quantity, 0n, signal),
        ]);
        const id = fault === 'asset' ? 'ab'.repeat(32) : bid.terms.asset;
        const amount = BigInt(bid.principal);
        const inputs = [input(entry, redeem(sold, sold.call)), input(bidEntry, redeem(bidder, bidder.call))];
        const tx = makeTx(inputs, [output(delivered.script, CARRIER, id),
          output(roles[listing.role].address, amount + (fault === 'payment' ? 1n : 0n)),
          output(payer.address, CARRIER)], false);
        let built;
        try {
          tx.finalize().free();
          built = { tx, mass: String(sdk.calculateTransactionMass('devnet', tx, 0)),
            amount: String(CARRIER), change: String(CARRIER), fee: String(MATCH_FEE) };
        } catch (error) {
          tx.free();
          throw error;
        }
        const row = record(built, 'match', bidEntry, [{ ...delivered, role: bid.role, quantity: bid.quantity, price: '0' }],
          { spent: listing.outpoint, covenantId: id, orderId: listing.orderId, bidId: bid.id,
            paid: bid.principal, paymentIndex: 1, seller: roles[listing.role].address, unit: bid.price,
            status: 'Filled', inputCount: 2, outputCount: 3, scriptBytes: bidder.bytecode.length / 2 });
        if (test) return rejectBid(rpc, built, row, store.bidHistory);
        try {
          return await broadcast(rpc, signal, built, store.history, row);
        } finally {
          if (store.history.includes(row)) store.bidHistory.push(row);
        }
      });
    });
  }

  async function rejectBid(rpc, built, row, history) {
    try {
      await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
    } catch (error) {
      if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: row.txid };
      throw error;
    } finally {
      built.tx.free();
    }
    history.push(row);
    throw new RequestError(502, 'The node accepted a test transaction expected to fail.');
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    if (['generate', 'status', 'verify'].includes(action)) return show(rpc, info, signal, wallet);
    const store = wallet.orderbook;
    if (!store) throw new RequestError(409, 'Generate participants first.');
    const roles = { issuer: wallet, ...store.roles };
    if (action === 'sweep') {
      if (!ROLES.includes(body.role)) throw new RequestError(400, 'Choose a role.');
      const payer = roles[body.role];
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const spent = inputId(sponsor);
        if (store.sweeps.some(row => row.spent === spent)) throw new RequestError(409, 'Wait for the earlier return.');
        const destination = getFaucet().address;
        let built;
        try {
          built = await build(rpc, signal, { payer, sponsor, outputs: [], destination });
        } catch (error) {
          if (!(error instanceof RequestError) || error.status !== 422) throw error;
          const result = await sdk.createTransactions({ entries: [sponsor], outputs: [], changeAddress: destination,
            priorityFee: 0n, networkId: 'devnet' });
          result.summary.free();
          try {
            const [pending] = result.transactions;
            if (result.transactions.length !== 1 || pending.feeAmount > MATCH_FEE) {
              throw new RequestError(422, 'The SDK could not build an economical return.');
            }
            pending.sign([payer.key], true);
            built = { tx: pending.transaction, fee: String(pending.feeAmount), mass: String(pending.mass),
              amount: String(pending.aggregateOutputAmount), change: String(pending.aggregateOutputAmount) };
          } finally {
            for (const item of result.transactions) item.free();
          }
        }
        return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { spent, role: body.role, mass: built.mass }));
      });
    }
    // Refund of an independent bid does not depend on a pending sell transition.
    if (action === 'cancelbid' || (action === 'testbid' && body.scenario === 'refund')) {
      return bidAction({ action, rpc, info, signal, body, store, roles });
    }
    const latest = store.history.at(-1);
    if (latest && (latest.confirmation = await acceptance(rpc, signal, latest.txid)).state !== 'accepted') {
      throw new RequestError(409, 'Wait for the previous transaction to be accepted.');
    }
    if (['bid', 'match', 'testbid'].includes(action)) return bidAction({ action, rpc, info, signal, body, store, roles });
    if (action === 'mint') {
      if (latest) throw new RequestError(409, 'The KET lineage is already issued.');
      const compiled = await artifact(store.keys.issuer, 1000, 0n, signal);
      const outputs = [{ ...compiled, quantity: 1000, role: 'issuer', price: '0', value: CARRIER }];
      return withFunds(rpc, info, wallet, CARRIER, async sponsor => {
        const built = await build(rpc, signal, { payer: wallet, sponsor, outputs, genesis: true });
        return broadcast(rpc, signal, built, store.history,
          record(built, action, sponsor, outputs, { covenantId: genesisId(built.tx) }));
      });
    }
    const coin = candidates(store.history).find(item => item.outpoint === body.outpoint);
    if (!coin) throw new RequestError(409, 'Choose an accepted unspent token or order.');
    if (['race', 'racecancel'].includes(action)) {
      if (coin.price === '0') throw new RequestError(409, 'Choose an open order.');
      const orders = action === 'race' ? [{ action: 'preparefill', role: 'bob' }, { action: 'preparefill', role: 'carol' }]
        : [{ action: 'preparefill', role: 'bob' }, { action: 'preparecancel', role: coin.role }];
      const drafts = await Promise.allSettled(orders.map(item =>
        run({ action: item.action, rpc, info, signal, wallet, body: { ...body, role: item.role } })));
      try {
        const failed = drafts.find(item => item.status === 'rejected');
        if (failed) throw failed.reason;
        const results = await Promise.all(drafts.map(async ({ value: { built, row } }) => {
          try {
            await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
            return { accepted: true, record: row };
          } catch (error) {
            return { accepted: false, txid: row.txid, rejected: /Rejected transaction/i.test(String(error)) };
          }
        }));
        const winner = results.find(item => item.accepted);
        if (winner) {
          winner.record.state = 'submitted';
          store.history.push(winner.record);
        }
        return { results };
      } finally {
        for (const draft of drafts) if (draft.status === 'fulfilled') draft.value.built.tx.free();
      }
    }
    const test = action === 'test';
    const scenario = test ? body.scenario : null;
    const cases = ['underpay', 'redirect', 'omit', 'inflate', 'wrongid', 'cancel', 'remainder', 'reprice'];
    if (test && !cases.includes(scenario)) throw new RequestError(400, 'Choose a negative fixture.');
    const route = test ? scenario === 'cancel' ? 'cancel' : 'fill'
      : action === 'preparefill' ? 'fill' : action === 'preparecancel' ? 'cancel' : action;
    const filling = route === 'fill';
    const placing = route === 'place';
    const allocating = route === 'allocate';
    if ((coin.price !== '0') !== (filling || route === 'cancel')) throw new RequestError(409, 'Action is unavailable for this output.');
    if (allocating && coin.role !== 'issuer') throw new RequestError(409, 'Select the issuer reserve.');
    const recipient = filling || allocating ? body.role : coin.role;
    if (!ROLES.includes(recipient) || (filling && recipient === coin.role)) throw new RequestError(400, 'Select an eligible recipient.');
    const count = filling || allocating ? units(body.amount) : coin.quantity;
    if (count > coin.quantity || (allocating && count === coin.quantity)) throw new RequestError(400, 'Quantity exceeds the selected output.');
    if (['remainder', 'reprice'].includes(scenario) && count === coin.quantity) throw new RequestError(400, 'Select a partial quantity for this fixture.');
    const unit = BigInt(coin.price);
    const ask = placing ? price(body.price) : 0n;
    const maker = roles[coin.role];
    const payer = filling ? roles[recipient] : maker;
    const current = await artifact(store.keys[coin.role], coin.quantity, unit, signal,
      { route, recipient: store.keys[recipient], units: count, ask: Number(ask) });
    current.purchase = filling;
    const rest = coin.quantity - count;
    const specs = [{ role: recipient, quantity: count + (scenario === 'inflate' ? 1 : 0), price: String(ask),
      original: placing ? coin.quantity : undefined }];
    if (rest) specs.push({ role: coin.role, quantity: rest + (scenario === 'remainder' ? 1 : 0),
      price: String(unit + (scenario === 'reprice' ? 1n : 0n)), orderId: coin.orderId, original: coin.original });
    const outputs = await Promise.all(specs.map(async row => ({
      ...row, ...await artifact(store.keys[row.role], row.quantity, BigInt(row.price), signal), value: CARRIER,
    })));
    const id = scenario === 'wrongid' ? 'ab'.repeat(32) : coin.covenantId;
    const total = filling ? BigInt(count) * unit : 0n;
    const payment = filling && scenario !== 'omit' ? { address: scenario === 'redirect' ? payer.address : maker.address,
      value: scenario === 'underpay' ? total - 1n : total } : null;
    return withProtected(rpc, info, coin, async entry => {
      if (!entry) throw new RequestError(409, 'The selected output is spent.');
      return withFunds(rpc, info, payer, total + BigInt(outputs.length - 1) * CARRIER, async sponsor => {
        const wrong = scenario === 'cancel' ? makeWallet() : null;
        try {
          const built = await build(rpc, signal, { payer, sponsor, entry, current, outputs, id, payment,
            signer: wrong?.key ?? payer.key });
          const row = record(built, route, sponsor, outputs, {
            spent: coin.outpoint, covenantId: id, orderId: coin.orderId ?? (placing ? built.tx.id + ':0' : undefined),
            paid: filling ? String(total) : undefined, paymentIndex: filling ? outputs.length : undefined,
            seller: filling ? maker.address : undefined, count, unit: coin.price,
            status: placing ? 'Open' : filling ? rest ? 'Partially Filled' : 'Filled' : route === 'cancel' ? 'Cancelled' : undefined,
          });
          if (action.startsWith('prepare')) return { built, row };
          if (!test) return broadcast(rpc, signal, built, store.history, row);
          try {
            await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
          } catch (error) {
            if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: row.txid,
              reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
            throw error;
          } finally {
            built.tx.free();
          }
          throw new RequestError(502, 'Unexpected acceptance of an invalid order transaction.');
        } finally {
          wrong?.key.free();
        }
      });
    });
  };
}
