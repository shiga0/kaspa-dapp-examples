import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const compiler = fileURLToPath(new URL('silverscript.py', import.meta.url));
const source = readFileSync(new URL('../contracts/timelock.sil', import.meta.url), 'utf8');
const DAA_LIMIT = 500_000_000_000n;
const MAX_DELAY = 100_000n;
const FINAL_SEQUENCE = (1n << 64n) - 1n;
const COMPUTE_BUDGET = 10;
const SIGNATURE_PLACEHOLDER = '41' + '00'.repeat(64) + '01';

function silverscript(input, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-I', compiler], { stdio: ['pipe', 'pipe', 'ignore'], signal });
    let data = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { data += chunk; });
    child.stdin.on('error', reject);
    child.on('error', reject);
    child.on('close', code => {
      try {
        if (code !== 0) throw new Error('Timelock compiler failed.');
        resolve(JSON.parse(data));
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

export function canUnlock(daa, unlockDaa) {
  return daa > unlockDaa;
}

export function recoveryValue(amount, fee) {
  return amount > fee ? amount - fee : null;
}

export function createTimelock({ sdk, RequestError, withUtxos, inputId, acceptance, preview, updateDraft, discardDraft }) {
  function ownerKey(wallet) {
    const key = wallet.key.toPublicKey();
    const xOnly = key.toXOnlyPublicKey();
    try {
      return xOnly.toString();
    } finally {
      xOnly.free();
      key.free();
    }
  }

  function parseDelay(value, daa) {
    if (typeof value !== 'string' || !/^[1-9][0-9]{0,5}$/.test(value) ||
        BigInt(value) > MAX_DELAY || daa + BigInt(value) >= DAA_LIMIT) {
      throw new RequestError(400, 'Enter a delay of 1–100,000 DAA score units in the absolute DAA domain.');
    }
    return daa + BigInt(value);
  }

  async function compile(publicKey, unlockDaa, signal) {
    const artifact = await silverscript({ action: 'compile', publicKey, unlockDaa: Number(unlockDaa) }, signal);
    if (!artifact.unsignedCall.startsWith(SIGNATURE_PLACEHOLDER)) {
      throw new Error('Unexpected signature encoding from the Silverscript ABI.');
    }
    const builder = sdk.ScriptBuilder.fromScript(artifact.bytecode);
    try {
      const script = builder.createPayToScriptHashScript();
      const address = sdk.addressFromScriptPublicKey(script, 'devnet');
      try {
        return { ...artifact, address: address.toString(), script: { version: script.version, script: script.script } };
      } finally {
        address.free();
        script.free();
      }
    } finally {
      builder.free();
    }
  }

  async function lockedEntry(rpc, info, record, action) {
    return withUtxos(rpc, info, record.address, (entries, rows) => {
      const index = rows.findIndex(row => row.outpoint === record.outpoint && row.amount === record.amount &&
        !row.coinbase && !row.covenantId);
      if (index >= 0) {
        const script = entries[index].scriptPublicKey;
        try {
          if (script.version === record.script.version && script.script === record.script.script) {
            return action(entries[index]);
          }
        } finally {
          script.free();
        }
      }
      return action(null);
    });
  }

  async function status(rpc, info, signal, wallet) {
    const record = wallet?.timelock;
    const daa = info.virtualDaaScore;
    if (!record) return { source, daa: String(daa), owner: wallet?.address ?? null, lock: null };
    const funding = await acceptance(rpc, signal, record.funding.txid);
    signal.throwIfAborted();
    const unspent = funding.state === 'accepted'
      ? await lockedEntry(rpc, info, record, entry => Boolean(entry)) : null;
    const recovery = record.recovery ? await acceptance(rpc, signal, record.recovery.txid) : null;
    const unlockDaa = BigInt(record.unlockDaa);
    return { source, daa: String(daa), owner: wallet.address, lock: {
      ...record, funding: { ...record.funding, confirmation: funding },
      recovery: recovery ? { ...record.recovery, confirmation: recovery } : null,
      unspent, ready: Boolean(unspent && !recovery && canUnlock(daa, unlockDaa)),
      remaining: String(canUnlock(daa, unlockDaa) ? 0n : unlockDaa + 1n - daa),
    }};
  }

  async function create(rpc, info, signal, wallet, body) {
    if (wallet.timelock) throw new RequestError(409, 'This wallet already has a recorded Timelock.');
    const unlockDaa = parseDelay(body.delay, info.virtualDaaScore);
    const publicKey = ownerKey(wallet);
    const artifact = await compile(publicKey, unlockDaa, signal);
    const fundingWallet = { address: wallet.address, key: wallet.key };
    try {
      const draft = await preview(rpc, info, signal, fundingWallet, { amount: body.amount, destination: artifact.address });
      await updateDraft(rpc, info, signal, fundingWallet, draft.id, false);
      const { pending } = fundingWallet.draft;
      const tx = pending.transaction;
      const outputs = tx.outputs;
      const indexes = [];
      try {
        outputs.forEach((output, index) => {
          const script = output.scriptPublicKey;
          try {
            if (script.version === artifact.script.version && script.script === artifact.script.script &&
                String(output.value) === draft.amount) indexes.push(index);
          } finally {
            script.free();
          }
        });
      } finally {
        for (const output of outputs) output.free();
        tx.free();
      }
      if (indexes.length !== 1) throw new Error('Timelock funding output mismatch.');
      const txid = pending.id;
      const record = { ...artifact, publicKey, unlockDaa: String(unlockDaa), amount: draft.amount,
        outpoint: `${txid}:${indexes[0]}`, recovery: null, funding: {
          txid, state: 'submission-unknown', fee: draft.fee, inputs: draft.inputs, change: draft.change,
        } };
      try {
        const submitted = await updateDraft(rpc, info, signal, fundingWallet, draft.id, true);
        record.funding.state = submitted.state;
        return record;
      } finally {
        if (fundingWallet.lastTransfer) wallet.timelock = record;
      }
    } finally {
      discardDraft(fundingWallet);
    }
  }

  async function buildRecovery(rpc, signal, wallet, record, entry, lockTime, sequence, key, corrupt) {
    const outpoint = entry.outpoint;
    const builder = sdk.ScriptBuilder.fromScript(record.bytecode);
    const script = sdk.payToAddressScript(wallet.address);
    const input = { previousOutpoint: { transactionId: outpoint.transactionId, index: outpoint.index },
      sequence, sigOpCount: 0, computeBudget: COMPUTE_BUDGET, utxo: entry,
      signatureScript: builder.encodePayToScriptHashSignatureScript(record.unsignedCall) };
    outpoint.free();
    try {
      const { estimate } = await rpc.getFeeEstimate();
      signal.throwIfAborted();
      const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
      let fee = 0n;
      for (let attempt = 0; attempt < 8; attempt++) {
        const amount = recoveryValue(entry.amount, fee);
        if (amount === null) throw new RequestError(409, 'The locked output cannot cover the recovery fee.');
        const tx = new sdk.Transaction({
          version: 1, inputs: [input], outputs: [{ value: amount, scriptPublicKey: script }],
          lockTime, gas: 0n, payload: '', subnetworkId: '00'.repeat(20), storageMass: 0n,
        });
        let keep = false;
        try {
          if (!sdk.updateTransactionMass('devnet', tx, 0)) throw new RequestError(422, 'Recovery exceeds supported mass.');
          const required = (sdk.calculateTransactionMass('devnet', tx, 0) + BigInt(COMPUTE_BUDGET * 100 + 500)) * rate;
          if (fee < required) {
            fee = required;
            continue;
          }
          const signature = corrupt ? SIGNATURE_PLACEHOLDER : sdk.createInputSignature(tx, 0, key);
          const call = signature + record.unsignedCall.slice(SIGNATURE_PLACEHOLDER.length);
          tx.inputs = [{ ...input, signatureScript: builder.encodePayToScriptHashSignatureScript(call) }];
          const hash = tx.finalize();
          hash.free();
          keep = true;
          return { tx, fee: String(fee), amount: String(amount) };
        } finally {
          if (!keep) tx.free();
        }
      }
      throw new RequestError(422, 'Unable to calculate a stable recovery fee.');
    } finally {
      script.free();
      builder.free();
    }
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'status') return status(rpc, info, signal, wallet);
    if (action === 'compile') {
      const unlockDaa = parseDelay(body.delay, info.virtualDaaScore);
      const artifact = await compile(ownerKey(wallet), unlockDaa, signal);
      return { ...artifact, unlockDaa: String(unlockDaa) };
    }
    if (action === 'create') return create(rpc, info, signal, wallet, body);

    const record = wallet.timelock;
    if (!record || record.recovery || body.outpoint !== record.outpoint) {
      throw new RequestError(409, 'Refresh the recorded Timelock outpoint. It may already have been used.');
    }
    const observed = await acceptance(rpc, signal, record.funding.txid);
    signal.throwIfAborted();
    if (observed.state !== 'accepted') throw new RequestError(409, 'Wait for the lock transaction to be accepted.');
    const unlockDaa = BigInt(record.unlockDaa);
    const ready = canUnlock(info.virtualDaaScore, unlockDaa);
    const testing = action === 'test';
    const scenario = testing ? body.scenario ?? 'early' : 'owner';
    if (!['early', 'wrong-owner', 'invalid-signature', 'final-sequence', 'owner'].includes(scenario) ||
        (testing && scenario === 'owner')) {
      throw new RequestError(400, 'Unknown Timelock test.');
    }
    if ((!testing || ['wrong-owner', 'invalid-signature'].includes(scenario)) && !ready) {
      throw new RequestError(409, 'Wait until virtual DAA score is greater than the locktime.');
    }
    const lockTime = scenario === 'early' ? 0n : unlockDaa;
    const sequence = scenario === 'final-sequence' ? FINAL_SEQUENCE : 0n;
    return lockedEntry(rpc, info, record, async entry => {
      if (!entry) throw new RequestError(409, 'The locked UTXO is no longer unspent.');
      const other = scenario === 'wrong-owner' ? sdk.Keypair.random() : null;
      const key = other ? new sdk.PrivateKey(other.privateKey) : wallet.key;
      other?.free();
      let built;
      try {
        const local = testing ? await silverscript({
          action: 'check', publicKey: record.publicKey, unlockDaa: Number(unlockDaa), lockTime: Number(lockTime),
          sequence: String(sequence),
        }, signal) : null;
        built = await buildRecovery(rpc, signal, wallet, record, entry, lockTime, sequence, key,
          scenario === 'invalid-signature');
        signal.throwIfAborted();
        const txid = built.tx.id;
        if (!testing) record.recovery = { txid, fee: built.fee, amount: built.amount, outpoint: txid + ':0',
          spent: inputId(entry), state: 'submission-unknown' };
        let submitted;
        try {
          submitted = await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
        } catch (error) {
          const reason = String(error);
          if (testing && /rejected transaction/i.test(reason) &&
              /locktime|lock time|finalized|signature|script|verify|false/i.test(reason)) {
            const rule = reason.replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '');
            return { txid, scenario, local, state: 'node-rejected', reason: rule };
          }
          if (!testing && /rejected transaction/i.test(reason)) {
            record.recovery = null;
            throw new RequestError(422, 'Devnet rejected the recovery transaction.');
          }
          throw new RequestError(502, 'Submission outcome is unknown. Refresh before retrying.');
        }
        if (testing || submitted.transactionId !== txid) throw new Error('Unexpected Devnet submission result.');
        record.recovery.state = 'submitted';
        return record.recovery;
      } finally {
        built?.tx.free();
        if (key !== wallet.key) key.free();
      }
    });
  };
}
