import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const compiler = fileURLToPath(new URL('silverscript.py', import.meta.url));
const source = readFileSync(new URL('../contracts/vault.sil', import.meta.url), 'utf8');
const LOCKED = 1_000_000_000n;
const MAX_DELAY = 100_000n;
const BUDGET = 20;
const PLACEHOLDER = '41' + '00'.repeat(64) + '01';

function silverscript(input, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-I', compiler], { stdio: ['pipe', 'pipe', 'ignore'], signal });
    let data = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { data += chunk; });
    child.stdin.on('error', reject);
    child.on('error', reject);
    child.on('close', code => {
      try {
        if (code !== 0) throw new Error('Vault compiler failed.');
        resolve(JSON.parse(data));
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

export function sponsorChange(value, protectedValue, fee) {
  const change = value - protectedValue - fee;
  return change > 0n ? change : null;
}

export function remainingDaa(current, inputDaa, delay) {
  const remaining = inputDaa + delay - current;
  return remaining > 0n ? remaining : 0n;
}

export function createVault({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet }) {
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

  function generate(wallet) {
    if (wallet.vault) return;
    const roles = {};
    try {
      for (const role of ['hot', 'recovery', 'cold']) {
        roles[role] = makeWallet();
        roles[role].publicKey = publicKey(roles[role]);
      }
      const keys = [roles.hot.publicKey, roles.recovery.publicKey, publicKey(wallet), roles.cold.publicKey];
      if (new Set(keys).size !== 4) throw new Error('Vault keys must be distinct.');
      wallet.vault = { roles, keys, history: [], sweeps: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  function parseDelay(value) {
    if (typeof value !== 'string' || !/^[1-9][0-9]{0,5}$/.test(value) || BigInt(value) > MAX_DELAY) {
      throw new RequestError(400, 'Enter a relative delay of 1–100,000 DAA units.');
    }
    return Number(value);
  }

  async function artifact(vault, delay, stage, signal) {
    const compiled = await silverscript({ action: 'compile', keys: vault.keys, delay, stage }, signal);
    if (['request', 'finalize', 'recover'].some(route => !compiled.calls[route]?.startsWith(PLACEHOLDER))) {
      throw new Error('Unexpected Vault call template.');
    }
    const builder = sdk.ScriptBuilder.fromScript(compiled.bytecode);
    try {
      const script = builder.createPayToScriptHashScript();
      const address = sdk.addressFromScriptPublicKey(script, 'devnet');
      try {
        return { ...compiled, address: address.toString(), script: { version: script.version, script: script.script } };
      } finally {
        address.free();
        script.free();
      }
    } finally {
      builder.free();
    }
  }

  async function compile(vault, delay, signal) {
    const vaulted = await artifact(vault, delay, 0, signal);
    const pending = await artifact(vault, delay, 1, signal);
    return { delay, vaulted, pending };
  }

  function unlockScript(artifact, route, signature) {
    const builder = sdk.ScriptBuilder.fromScript(artifact.bytecode);
    try {
      return builder.encodePayToScriptHashSignatureScript(signature + artifact.calls[route].slice(PLACEHOLDER.length));
    } finally {
      builder.free();
    }
  }

  function input(entry, sequence = 0n, signatureScript = PLACEHOLDER) {
    const outpoint = entry.outpoint;
    try {
      return { previousOutpoint: { transactionId: outpoint.transactionId, index: outpoint.index },
        sequence, sigOpCount: 0, computeBudget: BUDGET, signatureScript, utxo: entry };
    } finally {
      outpoint.free();
    }
  }

  function output(destination, value, covenantId) {
    const script = typeof destination === 'string' ? sdk.payToAddressScript(destination)
      : new sdk.ScriptPublicKey(destination.version, destination.script);
    try {
      const binding = covenantId ? new sdk.CovenantBinding(0, new sdk.Hash(covenantId)) : undefined;
      return new sdk.TransactionOutput(value, script, binding);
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
      if (!sdk.updateTransactionMass('devnet', tx, 0)) throw new RequestError(422, 'Vault transaction exceeds supported mass.');
      return tx;
    } catch (error) {
      tx?.free();
      throw error;
    } finally {
      for (const item of outputs) item.free();
    }
  }

  async function build(rpc, signal, { sponsor, payer, destination, protectedEntry, protectedArtifact,
    protectedAmount = LOCKED, route, key, sequence, covenantId, genesis = false, sweep = false, corrupt = false }) {
    const inputs = protectedEntry
      ? [input(protectedEntry, sequence, unlockScript(protectedArtifact, route, PLACEHOLDER)), input(sponsor)]
      : [input(sponsor)];
    const { estimate } = await rpc.getFeeEstimate();
    signal.throwIfAborted();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      const change = sponsorChange(sponsor.amount, genesis ? protectedAmount : 0n, fee);
      if (change === null) throw new RequestError(409, 'The separate fee input cannot fund this transaction.');
      const outputs = [output(destination, sweep ? change : protectedAmount, covenantId)];
      if (!sweep) outputs.push(output(payer.address, change));
      const tx = makeTx(inputs, outputs, genesis);
      let keep = false;
      try {
        const required = (sdk.calculateTransactionMass('devnet', tx, 0) + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
        if (fee < required) {
          fee = required;
          continue;
        }
        const sponsorIndex = inputs.length - 1;
        const sponsorSignature = sdk.createInputSignature(tx, sponsorIndex, payer.key, sdk.SighashType.All);
        const signed = inputs.map((entry, index) => ({ ...entry, signatureScript: index === sponsorIndex
          ? sponsorSignature
          : unlockScript(protectedArtifact, route, corrupt ? PLACEHOLDER : sdk.createInputSignature(tx, 0, key, sdk.SighashType.All)),
        }));
        tx.inputs = signed;
        const hash = tx.finalize();
        hash.free();
        keep = true;
        return { tx, fee: String(fee), change: sweep ? '0' : String(change),
          amount: String(sweep ? change : protectedAmount) };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Unable to calculate Vault transaction fee.');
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
      const index = rows.findIndex(row => row.outpoint === state.outpoint && row.amount === state.amount &&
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

  async function observe(rpc, info, signal, state, terminal) {
    state.confirmation = await acceptance(rpc, signal, state.txid);
    signal.throwIfAborted();
    if (state.confirmation.state !== 'accepted') return null;
    if (terminal) return null;
    return withProtected(rpc, info, state, (_, row) => row);
  }

  async function status(rpc, info, signal, wallet) {
    const vault = wallet?.vault;
    const history = vault?.history.slice() ?? [];
    const latest = history.at(-1);
    const terminal = latest && ['Withdrawn', 'Recovered'].includes(latest.stage);
    const unspent = latest ? await observe(rpc, info, signal, latest, terminal) : null;
    const balances = {};
    if (vault) {
      signal.throwIfAborted();
      for (const [role, payer] of [['funding', wallet], ['cold', vault.roles.cold]]) {
        balances[role] = await withUtxos(rpc, info, payer.address, (_, rows) =>
          String(rows.reduce((sum, row) => sum + BigInt(row.amount), 0n)));
      }
    }
    const age = latest?.stage === 'Pending' && unspent
      ? remainingDaa(info.virtualDaaScore, BigInt(unspent.blockDaaScore), BigInt(vault.artifacts.delay)) : null;
    return { source, daa: String(info.virtualDaaScore), owner: wallet?.address ?? null,
      roles: vault ? Object.fromEntries(Object.entries(vault.roles).map(([role, value]) =>
        [role, { address: value.address, publicKey: value.publicKey }])) : null,
      artifacts: vault?.artifacts ?? null, history, unspent: Boolean(unspent),
      remaining: age === null ? null : String(age), balances, sweeps: vault?.sweeps ?? [] };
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
          throw new RequestError(422, 'Devnet rejected the Vault transaction.');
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

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    if (action === 'status' || action === 'generate') return status(rpc, info, signal, wallet);
    const vault = wallet.vault;
    if (!vault) throw new RequestError(409, 'Generate the independent Vault keys first.');
    const latest = vault.history.at(-1);
    if (action === 'compile' || action === 'create') {
      if (latest) throw new RequestError(409, 'The recorded Vault already has funds or history.');
      const compiled = await compile(vault, parseDelay(body.delay), signal);
      if (action === 'create') vault.artifacts = compiled;
      return compiled;
    }
    if (!vault.artifacts) throw new RequestError(409, 'Create the Vault first.');
    const { vaulted, pending, delay } = vault.artifacts;
    if (action === 'deposit') {
      if (latest) throw new RequestError(409, 'Vault deposit already recorded.');
      return withFunds(rpc, info, wallet, LOCKED, async sponsor => {
        const built = await build(rpc, signal, { sponsor, payer: wallet, destination: vaulted.script, genesis: true });
        const outputs = built.tx.outputs;
        let covenantId;
        try {
          const binding = outputs[0].covenant;
          const hash = binding.covenantId;
          covenantId = hash.toString();
          hash.free();
          binding.free();
        } finally {
          for (const item of outputs) item.free();
        }
        return broadcast(rpc, signal, built, vault.history, fundingRecord(built, {
          stage: 'Vaulted', address: vaulted.address, script: vaulted.script, covenantId, feeInput: inputId(sponsor),
        }));
      });
    }
    const terminal = latest && ['Withdrawn', 'Recovered'].includes(latest.stage);
    if (action === 'sweep') {
      if (!terminal || (await acceptance(rpc, signal, latest.txid)).state !== 'accepted') {
        throw new RequestError(409, 'Confirm the terminal Vault transaction before returning test funds.');
      }
      const payer = body.role === 'cold' ? vault.roles.cold : body.role === 'funding' ? wallet : null;
      if (!payer) throw new RequestError(400, 'Choose the funding wallet or Cold wallet.');
      const destination = getFaucet().address;
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const spent = inputId(sponsor);
        if (vault.sweeps.some(previous => previous.spent === spent)) {
          throw new RequestError(409, 'Wait for the previous return to be accepted.');
        }
        const built = await build(rpc, signal, { sponsor, payer, destination, sweep: true });
        return broadcast(rpc, signal, built, vault.sweeps, fundingRecord(built, { spent, address: destination, role: body.role }));
      });
    }

    if (!latest || terminal || body.outpoint !== latest.outpoint) {
      throw new RequestError(409, 'Refresh the recorded Vault outpoint. It may already be spent.');
    }
    if ((await acceptance(rpc, signal, latest.txid)).state !== 'accepted') {
      throw new RequestError(409, 'Wait for the Vault transaction to be accepted.');
    }
    signal.throwIfAborted();
    const testing = action === 'test';
    const scenario = body.scenario;
    const scenarios = {
      immediate: 'request', 'changed-script': 'request', 'changed-delay': 'request',
      'reduced-value': 'request', 'fee-burn': 'request', early: 'finalize',
      'changed-recovery': 'recover', 'wrong-recovery': 'recover', 'invalid-signature': 'recover',
    };
    if (testing && !Object.hasOwn(scenarios, scenario)) throw new RequestError(400, 'Unknown Vault test.');
    const route = testing ? scenarios[scenario] : action;
    if ((route === 'request' && latest.stage !== 'Vaulted') ||
        (route !== 'request' && latest.stage !== 'Pending')) {
      throw new RequestError(409, 'This action does not apply to the current Vault stage.');
    }
    const started = route === 'request' ? vaulted : pending;
    const next = route === 'request' ? pending : null;
    let destination = next?.script ?? (route === 'recover' ? vault.roles.cold.address : wallet.address);
    const destinationAddress = next?.address ?? destination;
    if (scenario === 'immediate' || scenario === 'changed-recovery') destination = vault.roles.hot.address;
    if (scenario === 'changed-script') destination = vaulted.script;
    if (scenario === 'changed-delay') destination = (await artifact(vault, delay > 1 ? delay - 1 : 2, 1, signal)).script;
    const sequence = route === 'finalize' && scenario !== 'early' ? BigInt(delay) : 0n;
    const protectedAmount = scenario === 'reduced-value' ? LOCKED - 1n
      : scenario === 'fee-burn' ? LOCKED / 2n : LOCKED;
    const unrelated = testing && scenario === 'wrong-recovery';
    const key = unrelated ? wallet.key : route === 'recover' ? vault.roles.recovery.key : vault.roles.hot.key;

    return withProtected(rpc, info, latest, async (entry, row) => {
      if (!entry) throw new RequestError(409, 'The protected UTXO is no longer unspent.');
      if (!testing && route === 'finalize' && remainingDaa(info.virtualDaaScore, BigInt(row.blockDaaScore), BigInt(delay))) {
        throw new RequestError(409, 'The relative DAA delay has not elapsed.');
      }
      return withFunds(rpc, info, wallet, 0n, async sponsor => {
        const built = await build(rpc, signal, { sponsor, payer: wallet, destination, protectedEntry: entry,
          protectedArtifact: started, protectedAmount, route, key, sequence,
          covenantId: next ? latest.covenantId : null, corrupt: scenario === 'invalid-signature' });
        if (!testing) {
          return broadcast(rpc, signal, built, vault.history, fundingRecord(built, {
            stage: next ? 'Pending' : route === 'recover' ? 'Recovered' : 'Withdrawn',
            address: destinationAddress, script: next?.script,
            covenantId: next ? latest.covenantId : null, spent: latest.outpoint, feeInput: inputId(sponsor),
          }));
        }
        try {
          signal.throwIfAborted();
          await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
          throw new Error('Unexpected acceptance of a negative Vault transaction.');
        } catch (error) {
          const reason = String(error);
          if (!/Rejected transaction/i.test(reason) || !/script|signature|sequence/i.test(reason)) {
            throw new RequestError(502, 'Did not observe a Vault script or sequence-lock rejection.');
          }
          return { scenario, txid: built.tx.id, state: 'node-rejected',
            reason: reason.replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
        } finally {
          built.tx.free();
        }
      });
    });
  };
}
