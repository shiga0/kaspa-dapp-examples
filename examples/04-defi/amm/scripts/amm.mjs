import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';

const ROLES = ['issuer', 'alice', 'bob', 'carol', 'dave'];

export function createAmm({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode }, { advanced = false } = {}) {
  const slot = advanced ? 'advancedAmm' : 'amm';
  const compiler = fileURLToPath(new URL(advanced ? 'compile_advanced.py' : 'compile.py', import.meta.url));
  const source = readFileSync(new URL(advanced ? '../contracts/advanced.sil' : '../contracts/pool.sil', import.meta.url), 'utf8');
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'AMM' });

  function generate(wallet) {
    if (wallet[slot]) return;
    const roles = {};
    try {
      for (const role of ROLES.slice(1)) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ issuer: wallet, ...roles }).map(([role, payer]) =>
        [role, publicKey(payer)]));
      if (new Set(Object.values(keys)).size !== ROLES.length) throw new Error('Participant keys must be distinct.');
      wallet[slot] = { roles, keys, history: [], sweeps: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  async function artifact(owner, quantity, pool, signal, call = {}) {
    const compiled = await compileAsset(compiler, { owner, quantity, pool, ...call }, signal);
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
    if (index < 0 || index !== artifact.call.lastIndexOf(PLACEHOLDER)) throw new Error('Unexpected AMM ABI.');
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

  function active(history) {
    const live = new Map();
    for (const row of history) {
      if (row.confirmation?.state !== 'accepted') continue;
      for (const spent of row.spent ?? []) live.delete(spent);
      for (const out of row.outputs) live.set(out.outpoint, out);
    }
    return [...live.values()];
  }

  async function show(rpc, info, signal, wallet) {
    const store = wallet?.[slot];
    const history = store?.history.slice() ?? [];
    const last = history.at(-1);
    if (last) last.confirmation = await acceptance(rpc, signal, last.txid);
    const roles = store ? Object.fromEntries(Object.entries({ issuer: wallet, ...store.roles })
      .map(([role, value]) => [role, value.address])) : null;
    const live = (await Promise.all(active(history).map(row =>
      withProtected(rpc, info, row, (_, entry) => entry ? row : null)))).filter(Boolean);
    return { history, source, roles, live, pool: live.find(row => row.pool === 1) ?? null,
      poolId: history.find(row => row.action === 'initialize')?.outputs[0].outpoint,
      ...(advanced ? { tradingFeeBps: 30, genesisOutpoint: history.find(row => row.action === 'mint')?.outputs[0].outpoint,
        closed: history.some(row => row.action === 'remove' && row.confirmation?.state === 'accepted' && row.nextShares.a + row.nextShares.b === 0) } : {}),
      sweeps: store?.sweeps ?? [] };
  }

  function integer(input, maximum) {
    if (typeof input !== 'string' || !/^[1-9]\d{0,11}$/.test(input) || BigInt(input) > maximum) {
      throw new RequestError(400, 'Enter a positive integer within the asset limit.');
    }
    return BigInt(input);
  }

  function requireExitCapacity(x, y, { a, b }) {
    const total = BigInt(a + b);
    if ([a, b].some(shares => shares > 0 && (x * BigInt(shares) < total || y * BigInt(shares) < CARRIER * total))) {
      throw new RequestError(409, 'Each remaining provider must be able to withdraw at least 1 KET and 1 KAS.');
    }
  }

  function quote(pool, sell, deposit) {
    const x = BigInt(pool.quantity);
    const y = BigInt(pool.kas);
    const weight = advanced ? deposit * 997n : deposit;
    const scale = advanced ? 1000n : 1n;
    const received = sell ? y * weight / (x * scale + weight) : x * weight / (y * scale + weight);
    const nextX = sell ? x + deposit : x - received;
    const nextY = sell ? y - received : y + deposit;
    if (received <= 0n || nextX <= 0n || nextX > 10_000n || nextY < 1_000_000n || nextY > 100_000_000_000n) {
      throw new RequestError(409, 'Swap would exceed reserve bounds or return zero.');
    }
    if (advanced) requireExitCapacity(nextX, nextY, pool);
    return { received, nextX, nextY, before: x * y, after: nextX * nextY };
  }

  function withEntries(rpc, info, records, callback, found = []) {
    if (!records.length) return callback(found);
    return withProtected(rpc, info, records[0], entry => {
      if (!entry) throw new RequestError(409, 'A selected UTXO is spent or unavailable.');
      return withEntries(rpc, info, records.slice(1), callback, [...found, entry]);
    });
  }

  async function build(rpc, signal, { payer, sponsor, coins, calls, signers, outputs, id, payment, genesis, sweep }) {
    const inputs = coins.map((item, i) => input(item, unlock(calls[i], PLACEHOLDER)));
    inputs.push(input(sponsor));
    const delta = outputs.reduce((sum, item) => sum + item.value, payment?.value ?? 0n) -
      coins.reduce((sum, item) => sum + item.amount, 0n);
    const { estimate } = await rpc.getFeeEstimate();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      signal.throwIfAborted();
      const change = sponsor.amount - delta - fee;
      if (change <= 0n) throw new RequestError(409, 'The KAS input cannot cover this operation and its fee.');
      const tx = makeTx(inputs, [...outputs.map(item => output(item.script, item.value, id)),
        ...(payment ? [output(payment.address, payment.value)] : []), output(sweep ?? payer.address, change)], genesis);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        tx.inputs = inputs.map((item, index) => {
          const call = calls[index];
          if (call?.purchase) return { ...item, signatureScript: unlock(call, PLACEHOLDER) };
          const signature = sdk.createInputSignature(tx, index, signers[index]?.key ?? payer.key, sdk.SighashType.All);
          return { ...item, signatureScript: call ? unlock(call, signature) : signature };
        });
        tx.finalize().free();
        keep = true;
        return { tx, fee: String(fee), mass: String(mass), inputCount: inputs.length,
          outputCount: outputs.length + Number(Boolean(payment)) + 1,
          scriptBytes: calls.map(call => call.bytecode.length / 2), change: String(change), amount: String(outputs[0]?.value ?? change) };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Fee estimation did not converge.');
  }

  function row(built, sponsor, records, outputs, action, id, extra = {}) {
    return fundingRecord(built, { action, spent: records.map(item => item.outpoint), feeInput: inputId(sponsor),
      mass: built.mass, inputCount: built.inputCount, outputCount: built.outputCount, scriptBytes: built.scriptBytes, covenantId: id, ...extra,
      outputs: outputs.map(({ call, bytecode, value, purchase, ...item }, index) => ({
        ...item, kas: String(value), outpoint: built.tx.id + ':' + index, covenantId: id,
      })) });
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    if (['generate', 'status', 'verify'].includes(action)) return show(rpc, info, signal, wallet);
    const store = wallet[slot];
    if (!store) throw new RequestError(409, 'Generate participants first.');
    const roles = { issuer: wallet, ...store.roles };
    const compile = (owner, quantity, pool, signal, call = {}, shares = {}) =>
      artifact(owner, quantity, pool, signal, advanced ? {
        ...call, alice: store.keys.alice, bob: store.keys.bob, a: shares.a ?? 0, b: shares.b ?? 0,
      } : call);
    if (action === 'sweep') {
      if (!ROLES.includes(body.role)) throw new RequestError(400, 'Select a wallet.');
      const payer = roles[body.role];
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const spent = inputId(sponsor);
        if (store.sweeps.some(row => row.spent === spent)) throw new RequestError(409, 'Wait for the earlier return.');
        const destination = getFaucet().address;
        let built;
        try {
          built = await build(rpc, signal, { payer, sponsor, coins: [], outputs: [], calls: [], signers: [], sweep: destination });
        } catch (error) {
          if (!advanced || !(error instanceof RequestError) || ![409, 422].includes(error.status)) throw error;
          const result = await sdk.createTransactions({ entries: [sponsor], outputs: [], changeAddress: destination,
            priorityFee: 0n, networkId: 'devnet' });
          result.summary.free();
          try {
            const [pending] = result.transactions;
            if (result.transactions.length !== 1 || pending.feeAmount > 1000000n || pending.feeAmount * 2n >= sponsor.amount) {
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
    const latest = store.history.at(-1);
    if (latest && (latest.confirmation = await acceptance(rpc, signal, latest.txid)).state !== 'accepted') {
      throw new RequestError(409, 'Wait for the previous transaction to be accepted.');
    }
    const live = active(store.history);
    if (action === 'mint') {
      if (latest) throw new RequestError(409, 'This session already issued KET.');
      const state = await compile(store.keys.issuer, 10000, 0, signal);
      const outputs = [{ ...state, quantity: 10000, pool: 0, role: 'issuer', value: CARRIER }];
      return withFunds(rpc, info, wallet, CARRIER, async sponsor => {
        const built = await build(rpc, signal, { payer: wallet, sponsor, coins: [], outputs, calls: [], signers: [], genesis: true });
        return broadcast(rpc, signal, built, store.history, row(built, sponsor, [], outputs, action, genesisId(built.tx)));
      });
    }
    if (action === 'initialize') {
      const genesis = live.find(item => item.quantity === 10000 && item.role === 'issuer');
      if (!genesis) throw new RequestError(409, 'Wait for the 10,000 KET genesis. It can initialize once.');
      const [current, pool, remainder] = await Promise.all([
        compile(store.keys.issuer, 10000, 0, signal, { route: 'initialize' }),
        compile(store.keys.issuer, 1000, 1, signal, {}, { a: 1000 }),
        compile(store.keys.issuer, 9000, 0, signal),
      ]);
      const outputs = [{ ...pool, quantity: 1000, pool: 1, role: 'pool', ...(advanced ? { a: 1000, b: 0 } : {}), value: 10n * CARRIER },
        { ...remainder, quantity: 9000, pool: 0, role: 'issuer', value: CARRIER }];
      const payer = roles.alice;
      return withEntries(rpc, info, [genesis], coins => withFunds(rpc, info, payer, 10n * CARRIER, async sponsor => {
        const built = await build(rpc, signal, { payer, sponsor, coins, outputs, calls: [current], signers: [wallet], id: genesis.covenantId });
        return broadcast(rpc, signal, built, store.history, row(built, sponsor, [genesis], outputs, action, genesis.covenantId));
      }));
    }
    if (advanced && action === 'allocate') {
      const token = live.find(item => item.outpoint === body.token && item.role === 'issuer' && item.pool === 0);
      if (!token || !store.history.some(item => item.action === 'initialize')) {
        throw new RequestError(409, 'Select an issuer token after pool initialization.');
      }
      const units = Number(integer(body.amount, BigInt(token.quantity - 1)));
      const current = await compile(store.keys.issuer, token.quantity, 0, signal,
        { route: 'allocate', recipient: store.keys.bob, units });
      const outputs = await Promise.all([['bob', units], ['issuer', token.quantity - units]].map(async ([role, quantity]) =>
        ({ ...await compile(store.keys[role], quantity, 0, signal), role, quantity, pool: 0, value: CARRIER })));
      return withEntries(rpc, info, [token], coins => withFunds(rpc, info, wallet, CARRIER, async sponsor => {
        const built = await build(rpc, signal, { payer: wallet, sponsor, coins, outputs, calls: [current],
          signers: [], id: token.covenantId });
        return broadcast(rpc, signal, built, store.history, row(built, sponsor, [token], outputs, action, token.covenantId));
      }));
    }
    const pool = live.find(item => item.pool === 1);
    if (!pool || body.outpoint !== pool.outpoint) throw new RequestError(409, 'Refresh and choose the current pool outpoint.');
    if (advanced && ['add', 'remove', 'testlp'].includes(action)) {
      const role = body.role;
      if (!['alice', 'bob'].includes(role)) throw new RequestError(400, 'Select Alice or Bob.');
      const payer = roles[role];
      const field = role === 'alice' ? 'a' : 'b';
      const next = { a: pool.a, b: pool.b };
      const total = BigInt(pool.a + pool.b);
      const x = BigInt(pool.quantity);
      const y = BigInt(pool.kas);
      const records = [pool];
      const outputs = [];
      const calls = [];
      let payment;
      let deposit;
      let shares;
      let nextX;
      let nextY;
      if (action === 'add') {
        const token = live.find(item => item.outpoint === body.token && item.role === role && item.pool === 0 &&
          item.covenantId === pool.covenantId);
        if (!token) throw new RequestError(409, 'Select a live token for this LP.');
        const units = BigInt(token.quantity);
        deposit = y * units / x;
        shares = units * total / x;
        nextX = x + units;
        nextY = y + deposit;
        if (deposit * x !== y * units || shares === 0n || total + shares > 10000n ||
            nextX > 10000n || nextY > 100000000000n) {
          throw new RequestError(409, 'This token lot cannot be added at the exact current ratio or exceeds the pool bounds.');
        }
        next[field] += Number(shares);
        const current = await compile(store.keys.issuer, pool.quantity, 1, signal, { route: 'add' }, pool);
        calls.push({ ...current, purchase: true }, await compile(store.keys[role], token.quantity, 0, signal,
          { route: 'authorizeSell' }));
        records.push(token);
        payment = { address: payer.address, value: CARRIER };
      } else {
        shares = integer(body.shares, 10000n);
        if (shares > BigInt(pool[field])) throw new RequestError(409, 'The selected LP owns fewer shares.');
        next[field] -= Number(shares);
        const units = x * shares / total;
        const payout = y * shares / total;
        nextX = x - units;
        nextY = y - payout;
        if (!units || payout < CARRIER || (shares < total && nextY < 1000000n)) {
          throw new RequestError(409, 'Withdrawal must pay at least 1 KET and 1 KAS.');
        }
        deposit = CARRIER;
        const current = await compile(store.keys.issuer, pool.quantity, 1, signal,
          { route: 'remove', member: field === 'a' ? 0 : 1, burn: Number(shares) }, pool);
        calls.push(current);
        outputs.push({ ...await compile(store.keys[role], Number(units), 0, signal),
          role, quantity: Number(units), pool: 0, value: CARRIER });
        payment = { address: action === 'testlp' && body.scenario === 'recipient' ? roles.dave.address : payer.address,
          value: payout - (action === 'testlp' && body.scenario === 'amount' ? 1n : 0n) };
        if (action === 'testlp' && !['recipient', 'amount', 'signer'].includes(body.scenario)) {
          throw new RequestError(400, 'Select a withdrawal rejection test.');
        }
      }
      if (next.a + next.b > 0) {
        requireExitCapacity(nextX, nextY, next);
        outputs.unshift({ ...await compile(store.keys.issuer, Number(nextX), 1, signal, {}, next),
          ...next, role: 'pool', pool: 1, quantity: Number(nextX), value: nextY });
      }
      return withEntries(rpc, info, records, coins => withFunds(rpc, info, payer, deposit, async sponsor => {
        const signers = action === 'testlp' && body.scenario === 'signer' ? [roles.dave] : [];
        const built = await build(rpc, signal, { payer, sponsor, coins, calls, signers, outputs,
          id: pool.covenantId, payment });
        const record = row(built, sponsor, records, outputs, action, pool.covenantId, {
          role, shares: String(shares), previousShares: { a: pool.a, b: pool.b }, nextShares: next,
          previousReserve: pool.kas, previousQuantity: pool.quantity, payment: String(payment.value),
          recipient: payment.address, paymentIndex: outputs.length,
        });
        if (action !== 'testlp') return broadcast(rpc, signal, built, store.history, record);
        try {
          await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
        } catch (error) {
          if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: record.txid,
            reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
          throw error;
        } finally {
          built.tx.free();
        }
        throw new RequestError(502, 'Unexpected acceptance of an invalid LP withdrawal.');
      }));
    }
    if (action === 'race') {
      const drafts = await Promise.allSettled(['bob', 'carol'].map(role =>
        run({ action: 'prepare', rpc, info, signal, wallet, body: { ...body, direction: 'buy', role } })));
      try {
        const failed = drafts.find(item => item.status === 'rejected');
        if (failed) throw failed.reason;
        const results = await Promise.all(drafts.map(async ({ value: { built, record } }) => {
          try {
            await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
            return { accepted: true, record };
          } catch (error) {
            return { accepted: false, txid: record.txid, rejected: /Rejected transaction/i.test(String(error)) };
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
    if (!['buy', 'sell'].includes(body.direction) || !['bob', 'carol', 'dave'].includes(body.role)) {
      throw new RequestError(400, 'Choose a trader and a direction.');
    }
    const sell = body.direction === 'sell';
    const trader = sell ? live.find(item => item.outpoint === body.token && item.pool === 0 && item.role === body.role) : null;
    if (sell && (!trader || trader.covenantId !== pool.covenantId)) throw new RequestError(409, 'Select a live token output for this trader and pool.');
    const deposit = sell ? BigInt(trader.quantity) : integer(body.amount, 100_000_000_000n);
    const values = quote(pool, sell, deposit);
    const publicQuote = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)]));
    const payer = roles[body.role];
    if (action === 'quote') return { ...publicQuote, input: String(deposit), outpoint: pool.outpoint };
    const min = integer(body.minimum, sell ? 100_000_000_000n : 10_000n);
    if (min > values.received) throw new RequestError(409, 'The current pool cannot meet the minimum output.');
    const test = action === 'test';
    const fault = test ? body.scenario : null;
    if (test && (sell || !['inflate', 'reserve', 'id', 'minimum', ...(advanced ? ['deflate', 'fee', 'shares'] : [])].includes(fault))) {
      throw new RequestError(400, 'Choose a negative KAS-to-KET test.');
    }
    const minimum = fault === 'minimum' ? values.received + 1n : min;
    const withoutFee = BigInt(pool.quantity) * deposit / (BigInt(pool.kas) + deposit);
    if (fault === 'fee' && withoutFee === values.received) {
      throw new RequestError(400, 'Choose an input where the fee changes the rounded output.');
    }
    const nextShares = fault === 'shares' ? { a: pool.a + 1, b: pool.b } : pool;
    const nextQuantity = fault === 'fee' ? BigInt(pool.quantity) - withoutFee : values.nextX;
    const [current, next] = await Promise.all([
      compile(store.keys.issuer, pool.quantity, 1, signal, { route: sell ? 'sell' : 'buy',
        recipient: store.keys[body.role], deposit: Number(deposit), minimum: Number(minimum) }, pool),
      compile(store.keys.issuer, Number(nextQuantity), 1, signal, {}, nextShares),
    ]);
    current.purchase = true;
    const outputs = [{ ...next, quantity: Number(values.nextX), pool: 1, role: 'pool',
      ...(advanced ? { a: pool.a, b: pool.b } : {}), value: values.nextY - (fault === 'reserve' ? 1n : 0n) }];
    const calls = [current];
    const records = [pool];
    const payment = sell ? { address: payer.address, value: values.received + CARRIER } : null;
    if (sell) {
      calls.push(await compile(store.keys[body.role], trader.quantity, 0, signal, { route: 'authorizeSell' }));
      records.push(trader);
    } else {
      const count = Number(fault === 'fee' ? withoutFee : values.received) +
        (fault === 'inflate' ? 1 : fault === 'deflate' ? -1 : 0);
      if (count <= 0) throw new RequestError(400, 'Choose a larger test input.');
      outputs.push({ ...await compile(store.keys[body.role], count, 0, signal), quantity: count,
        pool: 0, role: body.role, value: CARRIER });
    }
    const id = fault === 'id' ? 'ab'.repeat(32) : pool.covenantId;
    return withEntries(rpc, info, records, coins => withFunds(rpc, info, payer, sell ? 0n : deposit + CARRIER, async sponsor => {
      const built = await build(rpc, signal, { payer, sponsor, coins, outputs, calls, signers: [],
        id, payment });
      const record = row(built, sponsor, records, outputs, body.direction, id, { ...publicQuote,
        input: String(deposit), ...(advanced ? { tradingFeeBps: 30, feeInputAsset: sell ? 'KET' : 'sompi',
          feeInputNumerator: String(deposit * 3n), feeInputDenominator: 1000 } : {}), previousReserve: pool.kas, previousQuantity: pool.quantity, trader: body.role,
        payment: payment ? String(payment.value) : null });
      if (action === 'prepare') return { built, record };
      if (!test) return broadcast(rpc, signal, built, store.history, record);
      try {
        await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
      } catch (error) {
        if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: record.txid,
          reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
        throw error;
      } finally {
        built.tx.free();
      }
      throw new RequestError(502, 'Unexpected acceptance of an invalid AMM transaction.');
    }));
  };
}
