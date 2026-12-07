import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../shared/transactions.mjs';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/fixed-supply.sil', import.meta.url), 'utf8');
const PRICE = 200_000_000n;
const SWAP_FEE = 8_000_000n;
const SWAP_QUANTITY = 100;
const SUPPLY = 1000;
export function createToken({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet }, { composable = false } = {}) {
  const slot = composable ? 'composableToken' : 'token';
  const rolesList = composable ? ['issuer', 'alice', 'bob', 'carol'] : ['issuer', 'alice', 'bob'];
  const label = composable ? 'KCT' : 'KET';
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label });

  function generate(wallet) {
    if (wallet[slot]) return;
    const roles = {};
    try {
      for (const role of rolesList.slice(1)) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ issuer: wallet, ...roles }).map(([role, payer]) =>
        [role, publicKey(payer)]));
      if (new Set(Object.values(keys)).size !== rolesList.length) throw new Error('Participant keys must be distinct.');
      wallet[slot] = { roles, keys, history: [], sweeps: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  function quantity(raw) {
    if (typeof raw !== 'string' || !/^[1-9][0-9]{0,3}$/.test(raw) || Number(raw) > SUPPLY) {
      throw new RequestError(400, `Enter an integer between 1 and 1,000 ${label}.`);
    }
    return Number(raw);
  }

  async function artifact(state, next, signal) {
    const compiled = await compileAsset(compiler, { state, next }, signal);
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

  function unlock(artifact, delegate, signature) {
    const call = delegate ? artifact.delegate : artifact.leader;
    const index = call?.indexOf(PLACEHOLDER) ?? -1;
    if (index < 0 || index !== call.lastIndexOf(PLACEHOLDER)) throw new Error('Unexpected Token ABI.');
    const builder = sdk.ScriptBuilder.fromScript(artifact.bytecode);
    try {
      return builder.encodePayToScriptHashSignatureScript(call.slice(0, index) + signature + call.slice(index + PLACEHOLDER.length));
    } finally {
      builder.free();
    }
  }

  async function build(rpc, signal, { payer, sponsor, coins, calls, outputs, covenantId,
    genesis = false, wrongSignature = false, destination = payer.address, payment, fault }) {
    const inputs = coins.map((entry, index) => input(entry.entry, unlock(calls[index], index > 0, PLACEHOLDER)));
    inputs.push(input(sponsor));
    const collateral = BigInt(outputs.length - coins.length) * CARRIER;
    const { estimate } = await rpc.getFeeEstimate();
    signal.throwIfAborted();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = payment ? SWAP_FEE : 0n;
    for (let i = 0; i < 8; i++) {
      const change = sponsor.amount - fee - collateral;
      if (payment && (collateral !== 0n || change !== PRICE)) throw new Error('Swap funding output mismatch.');
      const released = collateral < 0n ? -collateral : 0n;
      if (change <= released) throw new RequestError(409, 'A separate KAS input must cover top-up and fees.');
      const tx = makeTx(inputs, [...outputs.map(item => output(item.script, CARRIER, covenantId)),
        output(payment ?? destination, change)], genesis);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
        if (required > fee) {
          if (payment) throw new RequestError(409, 'The fixed settlement fee is below the current estimate.');
          fee = required;
          continue;
        }
        tx.inputs = inputs.map((item, index) => {
          const signature = wrongSignature && index === 0 ? PLACEHOLDER
            : sdk.createInputSignature(tx, index, coins[index]?.payer.key ?? payer.key, sdk.SighashType.All);
          return { ...item, signatureScript: index < coins.length ? unlock(calls[index], index > 0, signature) : signature };
        });
        if (fault) {
          const altered = [output(outputs[0].script, CARRIER, covenantId),
            output(fault === 'destination' ? payer.address : payment, change + (fault === 'amount' ? 1n : 0n))];
          try {
            tx.outputs = altered;
          } finally {
            for (const item of altered) item.free();
          }
        }
        tx.finalize().free();
        keep = true;
        return { tx, mass: String(sdk.calculateTransactionMass('devnet', tx, 0)), fee: String(fee),
          amount: String(outputs.length ? CARRIER : change), change: String(payment ? 0n : change) };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Unable to calculate a fee within the supported transaction mass.');
  }

  function record(built, fields, outputs) {
    const txid = built.tx.id;
    return fundingRecord(built, { ...fields, mass: built.mass, outputs: outputs.map((output, index) => ({
      ...output, outpoint: txid + ':' + index, kas: String(CARRIER), covenantId: fields.covenantId,
    })) });
  }

  function candidates(history) {
    const available = new Map();
    for (const row of history) {
      if (row.confirmation?.state !== 'accepted') continue;
      for (const spent of row.spent) available.delete(spent);
      for (const output of row.outputs) available.set(output.outpoint, output);
    }
    return [...available.values()];
  }

  async function status(rpc, info, signal, wallet) {
    const store = wallet?.[slot];
    const history = store?.history.slice() ?? [];
    const latest = history.at(-1);
    if (latest) latest.confirmation = await acceptance(rpc, signal, latest.txid);
    const roles = store ? Object.fromEntries(await Promise.all(Object.entries({ issuer: wallet, ...store.roles })
      .map(async ([name, payer]) => [name, { address: payer.address, publicKey: store.keys[name],
        kas: await withUtxos(rpc, info, payer.address, (_, rows) =>
          String(rows.reduce((total, row) => total + BigInt(row.amount), 0n))) }]))) : null;
    const live = await Promise.all(candidates(history).map(item => withProtected(rpc, info, item, (_, row) => row ? item : null)));
    const latestSweep = store?.sweeps.at(-1);
    if (latestSweep) latestSweep.confirmation = await acceptance(rpc, signal, latestSweep.txid);
    const utxos = live.filter(Boolean);
    return { source, roles, deployed: Boolean(store?.deployed), bytecode: store?.deployed?.bytecode, history,
      tokenId: history[0]?.covenantId, utxos, total: utxos.reduce((sum, item) => sum + item.quantity, 0),
      sweeps: store?.sweeps ?? [], ...(composable ? { terms: {
        amount: SWAP_QUANTITY, price: String(PRICE), fee: String(SWAP_FEE), funding: String(PRICE + SWAP_FEE),
      }, buyers: roles ? await withUtxos(rpc, info, roles.carol.address, (_, rows) =>
        rows.filter(row => row.spendable && row.amount === String(PRICE + SWAP_FEE)).map(row => row.outpoint)) : [] } : {}) };
  }

  function withCoins(rpc, info, parts, action, entries = []) {
    if (!parts.length) return action(entries);
    const [part, ...rest] = parts;
    return withProtected(rpc, info, part, entry => {
      if (!entry) throw new RequestError(409, 'The selected token outpoint is no longer available.');
      return withCoins(rpc, info, rest, action, [...entries, entry]);
    });
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    if (action === 'generate' || action === 'status') return status(rpc, info, signal, wallet);
    const store = wallet[slot];
    if (!store) throw new RequestError(409, 'Generate participants first.');
    const roles = { issuer: wallet, ...store.roles };
    if (action === 'compile' || action === 'deploy') {
      const compiled = await artifact({ quantity: SUPPLY, owner: store.keys.issuer }, null, signal);
      if (action === 'deploy') {
        if (store.history.length) throw new RequestError(409, 'This session already has a token genesis.');
        store.deployed = compiled;
      }
      return { bytecode: compiled.bytecode };
    }
    if (action === 'sweep') {
      if (!rolesList.includes(body.role)) throw new RequestError(400, 'Choose a role.');
      const payer = roles[body.role];
      const destination = getFaucet().address;
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const spent = inputId(sponsor);
        if (store.sweeps.some(row => row.spent === spent)) throw new RequestError(409, 'Wait for the earlier return.');
        const built = await build(rpc, signal, { payer, sponsor, coins: [], outputs: [], destination });
        return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { spent, address: destination,
          role: body.role, mass: built.mass }));
      });
    }
    if (!store.deployed) throw new RequestError(409, 'Deploy the token first.');
    if (action === 'mint') {
      if (store.history.length) throw new RequestError(409, 'This token lineage has already been issued.');
      const outputs = [{ ...store.deployed, role: 'issuer', owner: store.keys.issuer, quantity: SUPPLY }];
      return withFunds(rpc, info, wallet, CARRIER, async sponsor => {
        const built = await build(rpc, signal, { payer: wallet, sponsor, coins: [], outputs, genesis: true });
        return broadcast(rpc, signal, built, store.history, record(built, { action, spent: [],
          covenantId: genesisId(built.tx), feeInput: inputId(sponsor) }, outputs.map(publicOutput)));
      });
    }
    const latest = store.history.at(-1);
    if (!latest || (latest.confirmation = await acceptance(rpc, signal, latest.txid)).state !== 'accepted') {
      throw new RequestError(409, 'Wait for the previously submitted token transaction to be accepted.');
    }
    const count = action === 'merge' ? 2 : 1;
    if (!Array.isArray(body.inputs) || body.inputs.length !== count || new Set(body.inputs).size !== count) {
      throw new RequestError(400, 'Choose the required number of distinct token inputs.');
    }
    const active = candidates(store.history);
    const parts = body.inputs.map(id => active.find(row => row.outpoint === id));
    if (parts.some(part => !part || part.covenantId !== latest.covenantId)) {
      throw new RequestError(409, 'Use unspent outputs from this token genesis.');
    }
    const payer = roles[parts[0].role];
    const total = parts.reduce((sum, part) => sum + part.quantity, 0);
    const swap = composable && (action === 'swap' || action === 'testswap');
    const fault = action === 'testswap' ? body.scenario : undefined;
    if (action === 'testswap' && !['destination', 'amount'].includes(fault)) {
      throw new RequestError(400, 'Choose an invalid settlement test.');
    }
    if (swap && (parts[0].role !== 'bob' || parts[0].quantity !== SWAP_QUANTITY)) {
      throw new RequestError(409, 'Select Bob’s 100 KCT output.');
    }
    const bad = ['testowner', 'testmint', 'testid', 'testburn', 'testswap'].includes(action);
    const send = action === 'transfer' || action === 'split' ? quantity(body.quantity) : total;
    const recipient = swap ? 'carol' : action === 'transfer' ? body.recipient : action === 'merge' ? body.recipient ?? parts[0].role : parts[0].role;
    if (!rolesList.includes(recipient) || send > total || (action === 'split' && send === total)) {
      throw new RequestError(400, 'Choose a registered recipient and a quantity that fits the selected output.');
    }
    const next = [{ quantity: action === 'testmint' ? total + 1 : action === 'testburn' ? total - 1 : send, role: recipient, owner: store.keys[recipient] }];
    if (send < total) next.push({ quantity: total - send, role: parts[0].role, owner: parts[0].owner });
    const chainId = action === 'testid' ? 'ab'.repeat(32) : latest.covenantId;
    const [outputs, calls] = await Promise.all([
      Promise.all(next.map(async item => ({ ...item, ...await artifact(item, null, signal) }))),
      Promise.all(parts.map(item => artifact(item, next, signal))),
    ]);
    const minimum = outputs.length > parts.length ? CARRIER : 0n;
    const feePayer = swap ? roles.carol : payer;
    const useFunding = swap ? callback => withUtxos(rpc, info, feePayer.address, (entries, rows) => {
      const index = rows.findIndex(row => row.spendable && row.outpoint === body.funding &&
        row.amount === String(PRICE + SWAP_FEE));
      if (index < 0) throw new RequestError(409, 'Select an accepted 2.08 KAS funding output owned by Carol.');
      return callback(entries[index]);
    }) : callback => withFunds(rpc, info, payer, minimum, callback);
    return withCoins(rpc, info, parts, entries => useFunding(async sponsor => {
      const coins = entries.map((entry, index) => ({ entry, payer: roles[parts[index].role] }));
      const built = await build(rpc, signal, { payer: feePayer, sponsor, coins, calls, outputs, covenantId: chainId,
        wrongSignature: action === 'testowner', payment: swap ? payer.address : undefined, fault });
      if (!bad) return broadcast(rpc, signal, built, store.history, record(built, { action,
        spent: body.inputs, covenantId: chainId, feeInput: inputId(sponsor),
        ...(swap ? { payment: String(PRICE), payee: payer.address } : {}) }, outputs.map(publicOutput)));
      try {
        signal.throwIfAborted();
        await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
      } catch (error) {
        if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: built.tx.id,
          reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
        throw new RequestError(502, 'Did not observe a node rejection.');
      } finally {
        built.tx.free();
      }
      throw new RequestError(502, 'Unexpected acceptance of a negative token test.');
    }));
  };

  function publicOutput({ quantity, role, owner, address, script }) {
    return { quantity, role, owner, address, script };
  }
}
