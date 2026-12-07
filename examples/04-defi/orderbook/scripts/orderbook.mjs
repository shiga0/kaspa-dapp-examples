import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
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
      wallet.orderbook = { roles, keys, history: [], sweeps: [] };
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
    const additional = BigInt(outputs.length - Number(Boolean(entry))) * CARRIER + (payment?.value ?? 0n);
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
    const orders = live.filter(item => item.price !== '0').sort((a, b) => {
      const diff = BigInt(a.price) - BigInt(b.price);
      return diff < 0n ? -1 : diff > 0n ? 1 : 0;
    });
    return { source, balances, history, live, orders, sweeps: store?.sweeps ?? [] };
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
        const built = await build(rpc, signal, { payer, sponsor, outputs: [], destination: getFaucet().address });
        return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { spent, role: body.role, mass: built.mass }));
      });
    }
    const latest = store.history.at(-1);
    if (latest && (latest.confirmation = await acceptance(rpc, signal, latest.txid)).state !== 'accepted') {
      throw new RequestError(409, 'Wait for the previous transaction to be accepted.');
    }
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
