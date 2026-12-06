import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const compiler = fileURLToPath(new URL('silverscript.py', import.meta.url));
const source = readFileSync(new URL('counter.sil', import.meta.url), 'utf8');
const COMPUTE_BUDGET = 10;
const GENESIS_AMOUNT = 100_000_000n;
const NATIVE_SUBNETWORK = '00'.repeat(20);

function silverscript(input, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-I', compiler], {
      stdio: ['pipe', 'pipe', 'ignore'], signal,
    });
    let data = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { data += chunk; });
    child.stdin.on('error', reject);
    child.on('error', reject);
    child.on('close', code => {
      try {
        if (code !== 0) throw new Error('SilverScript operation failed.');
        resolve(JSON.parse(data));
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

export function counterFee(mass, rate) {
  // Match the reference's consensus compute-budget allowance, with a margin for v1 serialization.
  return (mass + BigInt(COMPUTE_BUDGET * 100 + 500)) * rate;
}

export function counterValues(value, fee, genesis) {
  const locked = genesis ? GENESIS_AMOUNT : value - fee;
  const change = genesis ? value - locked - fee : 0n;
  return locked > 0n && (!genesis || change > 0n) ? { locked, change } : null;
}

export function createCounter({ sdk, RequestError, withUtxos, inputId, acceptance }) {
  async function compile(count, signal) {
    const artifact = await silverscript({ action: 'compile', count }, signal);
    const builder = sdk.ScriptBuilder.fromScript(artifact.bytecode);
    try {
      const script = builder.createPayToScriptHashScript();
      const address = sdk.addressFromScriptPublicKey(script, 'devnet');
      try {
        return { ...artifact, address: address.toString(),
          script: { version: script.version, script: script.script } };
      } finally {
        address.free();
        script.free();
      }
    } finally {
      builder.free();
    }
  }

  function buildTx(input, outputs, genesis) {
    const tx = new sdk.Transaction({
      version: 1, inputs: [input], outputs, lockTime: 0n, gas: 0n, payload: '',
      subnetworkId: NATIVE_SUBNETWORK, storageMass: 0n,
    });
    if (genesis) {
      const group = new sdk.GenesisCovenantGroup(0, [0]);
      try {
        tx.populateGenesisCovenants([group]);
      } finally {
        group.free();
      }
    }
    return tx;
  }

  function fundTx({ input, value, next, covenantId, rate, changeScript }) {
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      const values = counterValues(value, fee, Boolean(changeScript));
      if (!values) throw new RequestError(409, 'Insufficient input value for the Counter output and fee.');
      const { locked, change } = values;
      const script = new sdk.ScriptPublicKey(next.script.version, next.script.script);
      // The SDK consumes a binding passed to TransactionOutput.
      const binding = covenantId ? new sdk.CovenantBinding(0, new sdk.Hash(covenantId)) : undefined;
      const outputs = [new sdk.TransactionOutput(locked, script, binding)];
      if (changeScript) outputs.push(new sdk.TransactionOutput(change, changeScript));
      let tx;
      try {
        tx = buildTx(input, outputs, Boolean(changeScript));
      } finally {
        for (const output of outputs) output.free();
        script.free();
      }
      if (!sdk.updateTransactionMass('devnet', tx, changeScript ? 1 : 0)) {
        tx.free();
        throw new RequestError(422, 'Counter transaction exceeds supported mass.');
      }
      const required = counterFee(sdk.calculateTransactionMass('devnet', tx, changeScript ? 1 : 0), rate);
      if (fee >= required) return { tx, locked, change, fee };
      tx.free();
      fee = required;
    }
    throw new RequestError(422, 'Unable to calculate a stable Counter fee.');
  }

  async function contractInput(rpc, info, current, action) {
    return withUtxos(rpc, info, current.address, (entries, rows) => {
      const index = rows.findIndex(row => row.outpoint === current.outpoint && row.covenantId === current.covenantId &&
        row.amount === current.amount && !row.coinbase);
      if (index < 0) throw new RequestError(409, 'The Counter UTXO is spent or unavailable. Refresh the current state.');
      return action(entries[index]);
    });
  }

  async function acceptedState(rpc, info, signal, wallet) {
    const history = wallet.counter ?? [];
    const latest = history.at(-1);
    if (!latest) return { source, history, current: null };
    const confirmation = await acceptance(rpc, signal, latest.txid);
    signal.throwIfAborted();
    let unspent = null;
    if (confirmation.state === 'accepted') {
      unspent = await withUtxos(rpc, info, latest.after.address, (_, rows) =>
        rows.some(row => row.outpoint === latest.after.outpoint && row.covenantId === latest.after.covenantId &&
          row.amount === latest.after.amount));
    }
    return { source, history, current: { ...latest.after, unspent, confirmation } };
  }

  async function submit({ rpc, signal, wallet, entry, before, next, beforeArtifact }) {
    const genesis = before === null;
    const outpoint = entry.outpoint;
    const value = entry.amount;
    const builder = beforeArtifact ? sdk.ScriptBuilder.fromScript(beforeArtifact.bytecode) : null;
    const signature = builder ? builder.encodePayToScriptHashSignatureScript(beforeArtifact.call) : '';
    builder?.free();
    const input = { previousOutpoint: { transactionId: outpoint.transactionId, index: outpoint.index },
      signatureScript: signature, sequence: 0n, sigOpCount: 0, computeBudget: COMPUTE_BUDGET, utxo: entry };
    const spent = `${outpoint.transactionId}:${outpoint.index}`;
    outpoint.free();
    const changeScript = genesis ? sdk.payToAddressScript(wallet.address) : undefined;
    let tx;
    let signed;
    try {
      const { estimate } = await rpc.getFeeEstimate();
      signal.throwIfAborted();
      const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
      const built = fundTx({ input, value, next, covenantId: before?.covenantId, rate, changeScript });
      tx = built.tx;
      const outputs = tx.outputs;
      let covenantId;
      try {
        const covenant = outputs[0].covenant;
        const hash = covenant.covenantId;
        covenantId = hash.toString();
        hash.free();
        covenant.free();
        if (before && covenantId !== before.covenantId) throw new Error('Covenant ID mismatch.');
      } finally {
        for (const output of outputs) output.free();
      }
      if (before) {
        const local = await silverscript({
          action: 'check', count: before.count, nextCount: before.count + 1,
          covenantId, inputValue: Number(value), outputValue: Number(built.locked),
        }, signal);
        if (!local.valid) throw new RequestError(422, 'SilverScript rejected the proposed transition.');
      }
      signal.throwIfAborted();
      signed = genesis ? sdk.signTransaction(tx, [wallet.key], true) : tx;
      const hash = signed.finalize();
      const txid = hash.toString();
      hash.free();
      const step = { txid, state: 'submission-unknown', before, spent,
        inputAmount: String(value), fee: String(built.fee), change: String(built.change),
        after: { count: genesis ? 0 : before.count + 1, address: next.address, outpoint: txid + ':0',
          amount: String(built.locked), covenantId }, local: genesis ? 'compiled' : 'validated' };
      wallet.counter ??= [];
      wallet.counter.push(step);
      try {
        const result = await rpc.submitTransaction({ transaction: signed, allowOrphan: false });
        if (result.transactionId !== txid) throw new Error('Unexpected Counter transaction ID.');
      } catch (error) {
        if (!signal.aborted && /rejected|invalid|under the required amount/i.test(String(error))) {
          wallet.counter.pop();
          throw new RequestError(422, 'The node rejected the Counter transaction.');
        }
        throw new RequestError(502, 'Counter submission outcome is unknown. Refresh to check its transaction ID.');
      }
      step.state = 'submitted';
      return step;
    } finally {
      if (signed && signed !== tx) signed.free();
      tx?.free();
      changeScript?.free();
    }
  }

  return async function counter({ action, rpc, info, signal, wallet, expectedOutpoint }) {
    if (action === 'status') return acceptedState(rpc, info, signal, wallet ?? {});
    if (action === 'compile') {
      const artifact = await compile(0, signal);
      return { source, bytes: artifact.bytecode.length / 2, bytecode: artifact.bytecode, address: artifact.address };
    }
    const current = wallet.counter?.at(-1)?.after;
    if (action === 'create') {
      if (current) throw new RequestError(409, 'This wallet already has a Counter.');
      const next = await compile(0, signal);
      return withUtxos(rpc, info, wallet.address, (entries, rows) => {
        const index = rows.findIndex(row => row.spendable && BigInt(row.amount) > GENESIS_AMOUNT);
        if (index < 0) throw new RequestError(409, 'Fund an input with more than 1 KAS before creating a Counter.');
        return submit({ rpc, signal, wallet, entry: entries[index], before: null, next });
      });
    }
    if (!current) throw new RequestError(409, 'Create a Counter first.');
    if (action === 'add' && expectedOutpoint !== current.outpoint) {
      throw new RequestError(409, 'Counter input changed or has been spent. Refresh the recorded state.');
    }
    const state = await acceptedState(rpc, info, signal, wallet);
    if (state.current.confirmation.state !== 'accepted' || !state.current.unspent) {
      throw new RequestError(409, 'The Counter must have an accepted, unspent output.');
    }
    if (action === 'check') {
      const result = await silverscript({
        action: 'check', count: current.count, nextCount: current.count + 2,
        covenantId: current.covenantId, inputValue: Number(current.amount), outputValue: Number(current.amount),
      }, signal);
      return { valid: result.valid, before: current.count, proposed: current.count + 2 };
    }
    if (wallet.counter.length >= 1000) throw new RequestError(409, 'This Counter session reached its history limit.');
    const beforeArtifact = await compile(current.count, signal);
    const next = await compile(current.count + 1, signal);
    return contractInput(rpc, info, current, entry => {
      if (inputId(entry) !== current.outpoint) throw new RequestError(409, 'Counter input changed.');
      return submit({ rpc, signal, wallet, entry, before: current, next, beforeArtifact });
    });
  };
}
