import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/token.sil', import.meta.url), 'utf8');
const SYMBOLS = ['KET', 'KEU'];
const ROLES = ['issuer', 'alice', 'bob', 'carol'];

export function createSwap({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Atomic Swap' });

  function createRoles(wallet) {
    if (wallet.atomicSwap) return;
    const roles = {};
    try {
      for (const role of ROLES.slice(1)) roles[role] = makeWallet();
      wallet.atomicSwap = { roles, history: [], sweeps: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  async function artifact(owner, quantity, signal, args = {}) {
    const compiled = await compileAsset(compiler, { owner, quantity, ...args }, signal);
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

  function witness(item, signature) {
    if (!item.call.includes(PLACEHOLDER)) throw new Error('Unexpected token ABI.');
    const script = sdk.ScriptBuilder.fromScript(item.bytecode);
    try {
      return script.encodePayToScriptHashSignatureScript(item.call.replace(PLACEHOLDER, signature));
    } finally {
      script.free();
    }
  }

  function sign(tx, index, wallet) {
    return sdk.createInputSignature(tx, index, wallet.key, sdk.SighashType.All);
  }

  async function settlement(rpc, signal, { sponsor, payer, coins, outputs, calls, payment, genesis, fixedFee, bump = 0n,
    sweep }) {
    const inputs = coins.map((coin, index) => input(coin, witness(calls[index], PLACEHOLDER)));
    inputs.push(input(sponsor));
    const delta = BigInt(outputs.length - coins.length) * CARRIER + (payment ? 50n * CARRIER : 0n);
    let fee = fixedFee ?? 0n;
    const quote = await rpc.getFeeEstimate();
    const rate = BigInt(Math.max(1, Math.ceil(quote.estimate.priorityBucket.feerate)));
    for (let attempt = 0; attempt < 8; attempt++) {
      signal.throwIfAborted();
      const change = sponsor.amount - delta - fee;
      if (change <= 0n) throw new RequestError(409, 'The KAS input cannot cover payment, collateral and fees.');
      const tx = makeTx(inputs, [
        ...outputs.map(row => output(row.script, CARRIER, row.covenantId, row.authorizer)),
        ...(payment ? [output(payment, 50n * CARRIER)] : []),
        output(sweep ?? payer.address, change),
      ], genesis);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate + bump;
        if (fixedFee === undefined && fee < required) {
          fee = required;
          continue;
        }
        tx.finalize().free();
        keep = true;
        return { tx, inputs, calls, mass: String(mass), fee: String(fee), amount: String(outputs.length ? CARRIER : change), change: String(change) };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Fee estimation did not converge.');
  }

  function attach(built, approvals) {
    built.tx.inputs = built.inputs.map((row, index) => ({ ...row,
      signatureScript: built.calls[index] ? witness(built.calls[index], approvals[index]) : approvals[index],
    }));
    built.tx.finalize().free();
  }

  function active(history) {
    const coins = new Map();
    for (const row of history) {
      if (row.confirmation?.state !== 'accepted') continue;
      for (const spent of row.spent) coins.delete(spent);
      for (const item of row.outputs) coins.set(item.outpoint, item);
    }
    return [...coins.values()];
  }

  function record(built, action, parts, outputs, sponsor, extra = {}) {
    return fundingRecord(built, { action, mass: built.mass, spent: parts.map(item => item.outpoint),
      feeInput: inputId(sponsor), outputs: outputs.map(({ call, bytecode, authorizer, ...item }, index) =>
        ({ ...item, kas: String(CARRIER), outpoint: built.tx.id + ':' + index })), ...extra });
  }

  function entries(rpc, info, parts, fn, found = []) {
    if (!parts.length) return fn(found);
    return withProtected(rpc, info, parts[0], entry => {
      if (!entry) throw new RequestError(409, 'A selected token output is spent or unavailable.');
      return entries(rpc, info, parts.slice(1), fn, [...found, entry]);
    });
  }

  async function status(rpc, info, signal, wallet) {
    const store = wallet?.atomicSwap;
    const history = store?.history.slice() ?? [];
    const latest = history.at(-1);
    if (latest) latest.confirmation = await acceptance(rpc, signal, latest.txid);
    const live = (await Promise.all(active(history).map(item =>
      withProtected(rpc, info, item, (_, row) => row ? item : null)))).filter(Boolean);
    const roles = store ? Object.fromEntries(await Promise.all(Object.entries({ issuer: wallet, ...store.roles })
      .map(async ([role, payer]) => [role, { address: payer.address, kas: await withUtxos(rpc, info, payer.address,
        (_, rows) => String(rows.reduce((sum, row) => sum + BigInt(row.amount), 0n))) }]))) : null;
    const draft = store?.draft;
    return { source, roles, history, live, sweeps: store?.sweeps ?? [],
      draft: draft ? { record: draft.record, mode: draft.mode, taker: draft.taker, alice: !!draft.alice, takerSigned: !!draft.feeSignature } : null };
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') createRoles(wallet);
    if (['generate', 'status', 'verify'].includes(action)) return status(rpc, info, signal, wallet);
    const store = wallet.atomicSwap;
    if (!store) throw new RequestError(409, 'Generate participants first.');
    const roles = { issuer: wallet, ...store.roles };
    if (action === 'sweep') {
      if (!ROLES.includes(body.role)) throw new RequestError(400, 'Choose a role.');
      const payer = roles[body.role];
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const spent = inputId(sponsor);
        if (store.sweeps.some(row => row.spent === spent)) throw new RequestError(409, 'Wait for the previous return.');
        const built = await settlement(rpc, signal, { sponsor, payer, coins: [], outputs: [], calls: [], sweep: getFaucet().address });
        attach(built, [sign(built.tx, 0, payer)]);
        return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { role: body.role, spent, mass: built.mass }));
      });
    }
    const latest = store.history.at(-1);
    if (latest && (latest.confirmation = await acceptance(rpc, signal, latest.txid)).state !== 'accepted') {
      throw new RequestError(409, 'Wait for the previous transaction to be accepted.');
    }
    const live = active(store.history);
    const symbol = body.symbol;
    const minting = action === 'deploy';
    const distributing = action === 'distribute';
    if ((minting || distributing) && !SYMBOLS.includes(symbol)) throw new RequestError(400, 'Select KET or KEU.');
    if (minting && store.history.some(row => row.action === 'deploy' && row.outputs[0].symbol === symbol)) {
      throw new RequestError(409, 'This asset has already been issued.');
    }
    const mode = body.mode;
    const existing = store.draft;
    const reusing = ['signalice', 'signbob', 'execute'].includes(action);
    if (reusing && (!existing || body.txid !== existing.record.txid)) throw new RequestError(409, 'Preview the current draft.');
    const swapMode = reusing ? existing.mode : mode;
    if (!minting && !distributing && !['kas', 'token'].includes(swapMode)) throw new RequestError(400, 'Choose a swap pair.');
    const taker = reusing ? existing.taker : body.taker === 'carol' && swapMode === 'kas' ? 'carol' : 'bob';
    const wanted = distributing ? [{ symbol, owner: 'issuer', amount: symbol === 'KET' ? 100 : 200, recipient: symbol === 'KET' ? 'alice' : 'bob' }]
      : minting ? [] : [{ symbol: 'KET', owner: 'alice', exact: 100, amount: 100, recipient: taker },
        ...(swapMode === 'token' ? [{ symbol: 'KEU', owner: 'bob', exact: 200, amount: 200, recipient: 'alice' }] : [])];
    const parts = wanted.map(req => live.find(row => row.symbol === req.symbol && row.role === req.owner &&
      (req.exact ? row.quantity === req.exact : row.quantity > req.amount)));
    if (parts.some(item => !item)) throw new RequestError(409, 'The required token outputs are unavailable.');
    const calls = await Promise.all(parts.map((part, index) =>
      artifact(publicKey(roles[part.role]), part.quantity, signal,
        { recipient: publicKey(roles[wanted[index].recipient]), amount: wanted[index].amount })));
    const states = minting ? [{ role: 'issuer', quantity: 1000, symbol }]
      : parts.flatMap((part, authorizer) => {
        const req = wanted[authorizer];
        return [{ role: req.recipient, quantity: req.amount, symbol: part.symbol, covenantId: part.covenantId, authorizer },
          ...(part.quantity > req.amount ? [{ role: part.role, quantity: part.quantity - req.amount,
            symbol: part.symbol, covenantId: part.covenantId, authorizer }] : [])];
      });
    if (action === 'test' && body.scenario === 'inflation') states[0].quantity += 1;
    if (action === 'test' && body.scenario === 'wrongid') states[0].covenantId = 'ab'.repeat(32);
    const outputs = await Promise.all(states.map(async row => ({ ...row,
      ...await artifact(publicKey(roles[row.role]), row.quantity, signal) })));
    const payment = !minting && !distributing && swapMode === 'kas' ? roles.alice.address : null;
    const payer = minting || distributing ? wallet : roles[taker];
    const minimum = BigInt(Math.max(0, outputs.length - parts.length)) * CARRIER + (payment ? 50n * CARRIER : 0n);
    return entries(rpc, info, parts, coins => withFunds(rpc, info, payer, minimum, async sponsor => {
      const build = (bump, override = {}) => settlement(rpc, signal, { sponsor, payer, coins, outputs, calls, payment,
        genesis: minting, fixedFee: reusing ? BigInt(existing.record.fee) : undefined, bump, ...override });
      const approvals = built => [...parts.map((part, index) => sign(built.tx, index, roles[part.role])),
        sign(built.tx, parts.length, payer)];
      const describe = built => record(built, action, parts, outputs, sponsor,
        { mode: swapMode, payer: payer.address, taker, payment, paymentAmount: payment ? String(50n * CARRIER) : '0' });
      if (action === 'race') {
        const first = await build(0n);
        let second;
        try {
          second = await build(1n);
          const results = await Promise.all([first, second].map(async built => {
            attach(built, approvals(built));
            const row = describe(built);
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
          first.tx.free();
          second?.tx.free();
        }
      }
      const built = await build(0n);
      let retained = false;
      try {
        if (minting || distributing) {
          if (minting) outputs[0].covenantId = genesisId(built.tx);
          attach(built, approvals(built));
          retained = true;
          return broadcast(rpc, signal, built, store.history, describe(built));
        }
        if (action === 'test') {
          const invalid = ['inflation', 'wrongid', 'missing', 'changed'];
          if (!invalid.includes(body.scenario)) throw new RequestError(400, 'Choose an invalid swap case.');
          const signed = approvals(built);
          if (body.scenario === 'missing') signed[0] = PLACEHOLDER;
          if (body.scenario === 'changed') {
            if (!payment) throw new RequestError(400, 'Choose a KET/KAS fixture for this test.');
            const altered = await build(0n, { payment: null, fixedFee: BigInt(built.fee) });
            try {
              attach(altered, signed);
              return await expectRejection(rpc, altered);
            } finally {
              altered.tx.free();
            }
          }
          attach(built, signed);
          return await expectRejection(rpc, built);
        }
        if (action === 'plan') {
          store.draft = { record: describe(built), mode: swapMode, taker };
          return store.draft.record;
        }
        if (built.tx.id !== existing.record.txid || inputId(sponsor) !== existing.record.feeInput) {
          throw new RequestError(409, 'The inputs changed. Create a new preview.');
        }
        if (action === 'signalice') {
          existing.alice = sign(built.tx, 0, roles.alice);
        } else if (action === 'signbob') {
          existing.takerSignature = parts.length === 2 ? sign(built.tx, 1, payer) : null;
          existing.feeSignature = sign(built.tx, parts.length, payer);
        } else {
          if (!existing.alice || !existing.feeSignature || (parts.length === 2 && !existing.takerSignature)) {
            throw new RequestError(409, 'Both participants must approve the identical preview.');
          }
          attach(built, [existing.alice, ...(parts.length === 2 ? [existing.takerSignature] : []), existing.feeSignature]);
          retained = true;
          store.draft = null;
          return broadcast(rpc, signal, built, store.history, describe(built));
        }
        return { txid: built.tx.id, alice: !!existing.alice, taker: !!existing.feeSignature };
      } finally {
        if (!retained) built.tx.free();
      }
    }));
  };

  async function expectRejection(rpc, built) {
    try {
      await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
    } catch (error) {
      if (!/Rejected transaction/i.test(String(error))) throw error;
      return { state: 'node-rejected', txid: built.tx.id,
        reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
    }
    throw new RequestError(502, 'Unexpected acceptance of an invalid swap.');
  }
}
