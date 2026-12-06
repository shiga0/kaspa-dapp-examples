import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/fixed-supply.sil', import.meta.url), 'utf8');
const CARRIER = 100_000_000n;
const BUDGET = 30;
const PLACEHOLDER = '41' + Array.from({ length: 64 }, (_, i) => (i + 1).toString(16).padStart(2, '0')).join('') + '01';
const ROLES = ['issuer', 'alice', 'bob'];
const SUPPLY = 1000;
function silverscript(input, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-I', compiler], { stdio: ['pipe', 'pipe', 'ignore'], signal });
    let data = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { data += chunk; });
    child.stdin.on('error', reject);
    child.on('error', reject);
    child.on('close', code => {
      try {
        if (code !== 0) throw new Error('Token compiler failed.');
        resolve(JSON.parse(data));
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

export function createToken({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet }) {
  function publicKey(wallet) {
    const key = wallet.key.toPublicKey();
    const xOnly = key.toXOnlyPublicKey();
    try {
      return xOnly.toString();
    } finally {
      xOnly.free();
      key.free();
    }
  }

  function input(entry, signatureScript = PLACEHOLDER) {
    const outpoint = entry.outpoint;
    try {
      return { previousOutpoint: { transactionId: outpoint.transactionId, index: outpoint.index },
        sequence: 0n, sigOpCount: 0, computeBudget: BUDGET, signatureScript, utxo: entry };
    } finally {
      outpoint.free();
    }
  }

  function output(destination, value, covenantId) {
    const script = typeof destination === 'string' ? sdk.payToAddressScript(destination)
      : new sdk.ScriptPublicKey(destination.version, destination.script);
    try {
      return new sdk.TransactionOutput(value, script, covenantId
        ? new sdk.CovenantBinding(0, new sdk.Hash(covenantId)) : undefined);
    } finally {
      script.free();
    }
  }

  function makeTx(inputs, outputs, genesis) {
    let tx;
    try {
      tx = new sdk.Transaction({ version: 1, inputs, outputs, lockTime: 0n, gas: 0n,
        payload: '', subnetworkId: '00'.repeat(20), storageMass: 0n });
      if (genesis) {
        const group = new sdk.GenesisCovenantGroup(0, [0]);
        try {
          tx.populateGenesisCovenants([group]);
        } finally {
          group.free();
        }
      }
      if (!sdk.updateTransactionMass('devnet', tx, 0)) throw new RequestError(422, 'Token transaction exceeds supported mass.');
      return tx;
    } catch (error) {
      tx?.free();
      throw error;
    } finally {
      for (const item of outputs) item.free();
    }
  }

  async function withFunds(rpc, info, payer, minimum, action) {
    return withUtxos(rpc, info, payer.address, (entries, rows) => {
      const suitable = entries.filter((entry, i) => rows[i].spendable && entry.amount > minimum)
        .sort((a, b) => a.amount > b.amount ? -1 : a.amount < b.amount ? 1 : 0);
      if (!suitable.length) throw new RequestError(409, 'Fund the wallet with a separate spendable UTXO.');
      return action(suitable[0]);
    });
  }

  async function withProtected(rpc, info, state, action) {
    return withUtxos(rpc, info, state.address, (entries, rows) => {
      const index = rows.findIndex(row => row.outpoint === state.outpoint && row.amount === state.kas &&
        row.covenantId === state.covenantId && !row.coinbase);
      if (index < 0) return action(null, null);
      const script = entries[index].scriptPublicKey;
      try {
        return script.version === state.script.version && script.script === state.script.script
          ? action(entries[index], rows[index]) : action(null, null);
      } finally {
        script.free();
      }
    });
  }

  async function broadcast(rpc, signal, built, records, record) {
    try {
      signal.throwIfAborted();
      records.push(record);
      try {
        const response = await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
        if (response.transactionId !== record.txid) throw new Error('Unexpected transaction ID.');
      } catch (error) {
        if (/Rejected transaction/i.test(String(error))) {
          records.pop();
          throw new RequestError(422, 'Devnet rejected the Token transaction.');
        }
        throw new RequestError(502, 'Submission outcome is unknown. Refresh the transaction history.');
      }
      record.state = 'submitted';
      return record;
    } finally {
      built.tx.free();
    }
  }

  function fundingRecord(built, options) {
    const txid = built.tx.id;
    return { txid, outpoint: txid + ':0', amount: built.amount, fee: built.fee,
      change: built.change, state: 'submission-unknown', ...options };
  }

  function generate(wallet) {
    if (wallet.token) return;
    const roles = {};
    try {
      for (const role of ROLES.slice(1)) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ issuer: wallet, ...roles }).map(([role, payer]) =>
        [role, publicKey(payer)]));
      if (new Set(Object.values(keys)).size !== ROLES.length) throw new Error('Participant keys must be distinct.');
      wallet.token = { roles, keys, history: [], sweeps: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  function quantity(raw) {
    if (typeof raw !== 'string' || !/^[1-9][0-9]{0,3}$/.test(raw) || Number(raw) > SUPPLY) {
      throw new RequestError(400, 'Enter an integer between 1 and 1,000 KET.');
    }
    return Number(raw);
  }

  async function artifact(state, next, signal) {
    const compiled = await silverscript({ state, next }, signal);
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
    genesis = false, wrongSignature = false, destination = payer.address }) {
    const inputs = coins.map((entry, index) => input(entry.entry, unlock(calls[index], index > 0, PLACEHOLDER)));
    inputs.push(input(sponsor));
    const collateral = BigInt(outputs.length - coins.length) * CARRIER;
    const { estimate } = await rpc.getFeeEstimate();
    signal.throwIfAborted();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let i = 0; i < 8; i++) {
      const change = sponsor.amount - fee - collateral;
      const released = collateral < 0n ? -collateral : 0n;
      if (change <= released) throw new RequestError(409, 'A separate KAS input must cover top-up and fees.');
      const tx = makeTx(inputs, [...outputs.map(item => output(item.script, CARRIER, covenantId)),
        output(destination, change)], genesis);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        tx.inputs = inputs.map((item, index) => {
          const signature = wrongSignature && index === 0 ? PLACEHOLDER
            : sdk.createInputSignature(tx, index, coins[index]?.payer.key ?? payer.key, sdk.SighashType.All);
          return { ...item, signatureScript: index < coins.length ? unlock(calls[index], index > 0, signature) : signature };
        });
        tx.finalize().free();
        keep = true;
        return { tx, mass: String(sdk.calculateTransactionMass('devnet', tx, 0)), fee: String(fee),
          amount: String(outputs.length ? CARRIER : change), change: String(change) };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Unable to calculate a fee within the supported transaction mass.');
  }

  function genesisId(tx) {
    const outputs = tx.outputs;
    try {
      const binding = outputs[0].covenant;
      const hash = binding.covenantId;
      try {
        return hash.toString();
      } finally {
        hash.free();
        binding.free();
      }
    } finally {
      for (const item of outputs) item.free();
    }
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
    const store = wallet?.token;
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
      sweeps: store?.sweeps ?? [] };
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
    const store = wallet.token;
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
      if (!ROLES.includes(body.role)) throw new RequestError(400, 'Choose a role.');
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
    const bad = ['testowner', 'testmint', 'testid'].includes(action);
    const send = action === 'transfer' || action === 'split' ? quantity(body.quantity) : total;
    const recipient = action === 'transfer' ? body.recipient : action === 'merge' ? body.recipient ?? parts[0].role : parts[0].role;
    if (!ROLES.includes(recipient) || send > total || (action === 'split' && send === total)) {
      throw new RequestError(400, 'Choose a registered recipient and a quantity that fits the selected output.');
    }
    const next = [{ quantity: action === 'testmint' ? total + 1 : send, role: recipient, owner: store.keys[recipient] }];
    if (send < total) next.push({ quantity: total - send, role: parts[0].role, owner: parts[0].owner });
    const chainId = action === 'testid' ? 'ab'.repeat(32) : latest.covenantId;
    const [outputs, calls] = await Promise.all([
      Promise.all(next.map(async item => ({ ...item, ...await artifact(item, null, signal) }))),
      Promise.all(parts.map(item => artifact(item, next, signal))),
    ]);
    const minimum = outputs.length > parts.length ? CARRIER : 0n;
    return withCoins(rpc, info, parts, entries => withFunds(rpc, info, payer, minimum, async sponsor => {
      const coins = entries.map((entry, index) => ({ entry, payer: roles[parts[index].role] }));
      const built = await build(rpc, signal, { payer, sponsor, coins, calls, outputs, covenantId: chainId,
        wrongSignature: action === 'testowner' });
      if (!bad) return broadcast(rpc, signal, built, store.history, record(built, { action,
        spent: body.inputs, covenantId: chainId, feeInput: inputId(sponsor) }, outputs.map(publicOutput)));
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
