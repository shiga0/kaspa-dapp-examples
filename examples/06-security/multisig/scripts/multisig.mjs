import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const compiler = fileURLToPath(new URL('silverscript.py', import.meta.url));
const source = readFileSync(new URL('../contracts/multisig.sil', import.meta.url), 'utf8');
const LABELS = ['Alice', 'Bob', 'Carol'];
const COMPUTE_BUDGET = 20;
const FIRST = '41' + '00'.repeat(64) + '01';
const SECOND = '41' + '11'.repeat(64) + '01';
const SIGNATURE = /^41[0-9a-f]{128}01$/;

function silverscript(input, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-I', compiler], { stdio: ['pipe', 'pipe', 'ignore'], signal });
    let data = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { data += chunk; });
    child.stdin.on('error', reject);
    child.on('error', reject);
    child.on('close', code => {
      try {
        if (code !== 0) throw new Error('Multisig compiler failed.');
        resolve(JSON.parse(data));
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

export function netAmount(value, fee) {
  return value > fee ? value - fee : null;
}

export function signatureCall(template, first, second) {
  if (!SIGNATURE.test(first) || !SIGNATURE.test(second) || !template.startsWith(FIRST + SECOND)) {
    throw new Error('Unexpected Schnorr signature or Silverscript ABI encoding.');
  }
  return first + second + template.slice(FIRST.length + SECOND.length);
}

export function createMultisig({ sdk, RequestError, withUtxos, inputId, acceptance, preview, updateDraft,
  discardDraft, makeWallet, address, parseAmount }) {
  function generate(wallet) {
    if (wallet.multisig) return;
    const signers = [];
    try {
      for (const label of LABELS) {
        const signer = makeWallet();
        signers.push(signer);
        signer.label = label;
        const pk = signer.key.toPublicKey();
        const xOnly = pk.toXOnlyPublicKey();
        try {
          signer.publicKey = xOnly.toString();
        } finally {
          xOnly.free();
          pk.free();
        }
      }
      const publicKeys = signers.map(signer => signer.publicKey);
      if (new Set(publicKeys).size !== 3) throw new RequestError(409, 'Duplicate signer public key.');
      wallet.multisig = { signers, publicKeys, history: [], lock: null, proposal: null };
    } catch (error) {
      for (const signer of signers) signer.key.free();
      throw error;
    }
  }

  async function compile(session, signal) {
    if (session.artifact) return;
    const compiled = await silverscript({ action: 'compile', publicKeys: session.publicKeys }, signal);
    if (['0,1', '0,2', '1,2', '0,0'].some(pair => !compiled.calls[pair]?.startsWith(FIRST + SECOND))) {
      throw new Error('Unexpected Multisig call template.');
    }
    const builder = sdk.ScriptBuilder.fromScript(compiled.bytecode);
    try {
      const script = builder.createPayToScriptHashScript();
      const destination = sdk.addressFromScriptPublicKey(script, 'devnet');
      try {
        session.artifact = { ...compiled, address: destination.toString(),
          script: { version: script.version, script: script.script } };
      } finally {
        destination.free();
        script.free();
      }
    } finally {
      builder.free();
    }
  }

  function publicProposal(proposal) {
    if (!proposal) return null;
    const { signatures, ...contents } = proposal;
    return { ...contents, signed: [...signatures.keys()].map(index => LABELS[index]) };
  }

  async function withLock(rpc, info, session, action) {
    const { lock, artifact } = session;
    return withUtxos(rpc, info, artifact.address, (entries, rows) => {
      const index = rows.findIndex(row => row.outpoint === lock.outpoint && row.amount === lock.amount &&
        !row.covenantId && !row.coinbase);
      if (index < 0) return action(null);
      const script = entries[index].scriptPublicKey;
      try {
        return action(script.version === artifact.script.version && script.script === artifact.script.script
          ? entries[index] : null);
      } finally {
        script.free();
      }
    });
  }

  async function refresh(rpc, info, signal, session) {
    const lock = session.lock;
    if (!lock) return false;
    lock.confirmation = await acceptance(rpc, signal, lock.txid);
    signal.throwIfAborted();
    if (lock.spend) {
      lock.spend.confirmation = await acceptance(rpc, signal, lock.spend.txid);
      signal.throwIfAborted();
    }
    return lock.confirmation.state === 'accepted' && await withLock(rpc, info, session, entry => Boolean(entry));
  }

  async function fund(rpc, info, signal, wallet, session) {
    if (session.lock) {
      const unspent = await refresh(rpc, info, signal, session);
      if (unspent || session.lock.spend?.confirmation?.state !== 'accepted') {
        throw new RequestError(409, 'Finish the current Multisig spend before locking again.');
      }
      if (session.history.length >= 30) throw new RequestError(409, 'This session reached its history limit.');
    }
    await compile(session, signal);
    const fundingWallet = { address: wallet.address, key: wallet.key };
    try {
      const draft = await preview(rpc, info, signal, fundingWallet, { amount: '10', destination: session.artifact.address });
      await updateDraft(rpc, info, signal, fundingWallet, draft.id, false);
      const { pending } = fundingWallet.draft;
      const tx = pending.transaction;
      const outputs = tx.outputs;
      const matches = [];
      try {
        outputs.forEach((output, index) => {
          const script = output.scriptPublicKey;
          try {
            if (String(output.value) === draft.amount && script.version === session.artifact.script.version &&
                script.script === session.artifact.script.script) matches.push(index);
          } finally {
            script.free();
          }
        });
      } finally {
        for (const output of outputs) output.free();
        tx.free();
      }
      if (matches.length !== 1) throw new Error('Multisig funding output mismatch.');
      const txid = pending.id;
      const lock = { txid, amount: draft.amount, fee: draft.fee, inputs: draft.inputs,
        outpoint: `${txid}:${matches[0]}`, state: 'submission-unknown' };
      try {
        const result = await updateDraft(rpc, info, signal, fundingWallet, draft.id, true);
        lock.state = result.state;
      } finally {
        if (fundingWallet.lastTransfer) {
          if (session.lock) session.history.push(session.lock);
          session.lock = lock;
          session.proposal = null;
        }
      }
      return lock;
    } finally {
      discardDraft(fundingWallet);
    }
  }

  function makeTx(entry, destination, amount, signatureScript = '') {
    const previous = entry.outpoint;
    const script = sdk.payToAddressScript(destination);
    let tx;
    try {
      tx = new sdk.Transaction({
        version: 1, inputs: [{ previousOutpoint: { transactionId: previous.transactionId, index: previous.index },
          sequence: 0n, sigOpCount: 0, computeBudget: COMPUTE_BUDGET, utxo: entry, signatureScript }],
        outputs: [{ value: amount, scriptPublicKey: script }], lockTime: 0n, gas: 0n, payload: '',
        subnetworkId: '00'.repeat(20), storageMass: 0n,
      });
      if (!sdk.updateTransactionMass('devnet', tx, 0)) throw new RequestError(422, 'Multisig transaction exceeds supported mass.');
      return tx;
    } catch (error) {
      tx?.free();
      throw error;
    } finally {
      previous.free();
      script.free();
    }
  }

  function unlockScript(artifact, call) {
    const builder = sdk.ScriptBuilder.fromScript(artifact.bytecode);
    try {
      return builder.encodePayToScriptHashSignatureScript(call);
    } finally {
      builder.free();
    }
  }

  async function propose(rpc, signal, session, entry, body) {
    const destination = address(body.destination);
    if (destination === session.artifact.address) throw new RequestError(400, 'Choose a different destination.');
    const amountRequested = body.amount === '' || body.amount == null ? null : parseAmount(body.amount);
    if (amountRequested !== null && amountRequested >= entry.amount) {
      throw new RequestError(409, 'The locked output cannot cover that amount and the fee.');
    }
    const { estimate } = await rpc.getFeeEstimate();
    signal.throwIfAborted();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    const placeholder = unlockScript(session.artifact, signatureCall(session.artifact.calls['0,1'], FIRST, SECOND));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      const amount = netAmount(entry.amount, fee);
      if (amount === null) throw new RequestError(409, 'The locked UTXO cannot cover the fee.');
      const tx = makeTx(entry, destination, amount, placeholder);
      try {
        const required = (sdk.calculateTransactionMass('devnet', tx, 0) + BigInt(COMPUTE_BUDGET * 100 + 500)) * rate;
        if (fee < required) {
          fee = required;
          continue;
        }
        if (amountRequested !== null && amountRequested !== amount) {
          throw new RequestError(400, `This full-spend sample requires exactly ${amount} sompi after fees. Leave Amount blank to use the maximum.`);
        }
        session.proposal = { id: randomUUID(), destination, amount: String(amount), fee: String(fee),
          txid: tx.id, outpoint: inputId(entry), signatures: new Map() };
        return publicProposal(session.proposal);
      } finally {
        tx.free();
      }
    }
    throw new RequestError(422, 'Unable to calculate a stable Multisig fee.');
  }

  function sign(entry, proposal, key) {
    const tx = makeTx(entry, proposal.destination, BigInt(proposal.amount));
    try {
      if (tx.id !== proposal.txid) throw new RequestError(409, 'Proposal changed. Create a new transaction.');
      const signature = sdk.createInputSignature(tx, 0, key, sdk.SighashType.All);
      if (!SIGNATURE.test(signature)) throw new Error('Unexpected signature returned by SDK.');
      return signature;
    } finally {
      tx.free();
    }
  }

  async function submit(rpc, signal, session, proposal, entry) {
    const signatures = [...proposal.signatures].sort(([a], [b]) => a - b).slice(0, 2);
    if (signatures.length !== 2) throw new RequestError(409, 'Two distinct registered signatures are required.');
    const [[first, a], [second, b]] = signatures;
    const script = unlockScript(session.artifact, signatureCall(session.artifact.calls[`${first},${second}`], a, b));
    const tx = makeTx(entry, proposal.destination, BigInt(proposal.amount), script);
    try {
      if (tx.id !== proposal.txid) throw new RequestError(409, 'Proposal changed. Existing signatures are invalid.');
      signal.throwIfAborted();
      const spend = { ...publicProposal(proposal), state: 'submission-unknown', pair: [LABELS[first], LABELS[second]],
        output: proposal.txid + ':0' };
      session.lock.spend = spend;
      try {
        const result = await rpc.submitTransaction({ transaction: tx, allowOrphan: false });
        if (result.transactionId !== proposal.txid) throw new Error('Unexpected Multisig transaction ID.');
      } catch (error) {
        if (/Rejected transaction/i.test(String(error))) {
          session.lock.spend = null;
          throw new RequestError(422, 'Devnet rejected the Multisig transaction.');
        }
        throw new RequestError(502, 'Submission outcome is unknown. Refresh before retrying.');
      }
      spend.state = 'submitted';
      session.proposal = null;
      return spend;
    } finally {
      tx.free();
    }
  }

  async function testInvalid(rpc, signal, session, proposal, entry) {
    const { artifact, signers, publicKeys } = session;
    const a = sign(entry, proposal, signers[0].key);
    const b = sign(entry, proposal, signers[1].key);
    const temporary = makeWallet();
    let outsider;
    try {
      outsider = sign(entry, proposal, temporary.key);
    } finally {
      temporary.key.free();
    }
    const ordinary = signatureCall(artifact.calls['0,1'], a, b);
    const alternate = signers.find(signer => signer.address !== proposal.destination).address;
    const amount = BigInt(proposal.amount);
    const cases = [
      ['no-signatures', '', proposal.destination, amount],
      ['one-signature', a + artifact.calls['0,1'].slice(FIRST.length + SECOND.length), proposal.destination, amount],
      ['duplicate-signer', signatureCall(artifact.calls['0,0'], a, a), proposal.destination, amount],
      ['unregistered-signer', signatureCall(artifact.calls['0,1'], a, outsider), proposal.destination, amount],
      ['corrupted-signature', signatureCall(artifact.calls['0,1'], a, SECOND), proposal.destination, amount],
      ['changed-destination', ordinary, alternate, amount],
      ['changed-amount', ordinary, proposal.destination, amount - 1n],
    ];
    const local = await silverscript({ action: 'check', publicKeys, first: 0, second: 0 }, signal);
    const results = [];
    for (const [scenario, call, destination, value] of cases) {
      signal.throwIfAborted();
      const tx = makeTx(entry, destination, value, unlockScript(artifact, call));
      try {
        await rpc.submitTransaction({ transaction: tx, allowOrphan: false });
        throw new Error('Unexpected acceptance of a negative Multisig fixture.');
      } catch (error) {
        const reason = String(error);
        if (!/Rejected transaction/i.test(reason) || !/script|signature|stack/i.test(reason)) {
          throw new RequestError(502, `Did not observe a script rejection for ${scenario}.`);
        }
        results.push({ scenario, txid: tx.id, reason: reason.replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') });
      } finally {
        tx.free();
      }
    }
    return { local, results };
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    const session = wallet?.multisig;
    if (action === 'status' || action === 'generate') {
      const unspent = session ? await refresh(rpc, info, signal, session) : false;
      return { source, owner: wallet?.address ?? null, expiresAt: wallet?.expires ?? null, threshold: 2,
        signers: session?.signers.map(({ label, publicKey, address }) => ({ label, publicKey, address })) ?? [],
        address: session?.artifact?.address ?? null, bytecode: session?.artifact?.bytecode ?? null,
        lock: session?.lock ?? null, proposal: publicProposal(session?.proposal), history: session?.history ?? [], unspent };
    }
    if (!session) throw new RequestError(409, 'Generate the three signers first.');
    if (action === 'compile') {
      await compile(session, signal);
      return { address: session.artifact.address, bytecode: session.artifact.bytecode };
    }
    if (action === 'create') return fund(rpc, info, signal, wallet, session);
    if (!session.lock || session.lock.spend || !await refresh(rpc, info, signal, session)) {
      throw new RequestError(409, 'An accepted, unspent Multisig output is required.');
    }
    return withLock(rpc, info, session, entry => {
      if (!entry) throw new RequestError(409, 'Multisig input has been spent.');
      if (action === 'propose') return propose(rpc, signal, session, entry, body);
      const proposal = session.proposal;
      if (!proposal || proposal.id !== body.id) {
        throw new RequestError(409, 'Proposal changed or expired. Review the current transaction.');
      }
      if (action === 'submit') return submit(rpc, signal, session, proposal, entry);
      if (action === 'test') return testInvalid(rpc, signal, session, proposal, entry);
      const index = LABELS.indexOf(body.signer);
      if (index < 0) throw new RequestError(400, 'Unregistered signer.');
      if (proposal.signatures.has(index)) throw new RequestError(409, 'This signer already signed.');
      proposal.signatures.set(index, sign(entry, proposal, session.signers[index].key));
      return publicProposal(proposal);
    });
  };
}
