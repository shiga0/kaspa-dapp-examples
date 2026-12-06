import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const compiler = fileURLToPath(new URL('silverscript.py', import.meta.url));
const source = readFileSync(new URL('../contracts/escrow.sil', import.meta.url), 'utf8');
const LOCKED = 1_000_000_000n;
const BUDGET = 20;
const FIRST = '41' + '00'.repeat(64) + '01';

const SECOND = '41' + '11'.repeat(64) + '01';
const ROUTES = {
  release: ['seller', ['buyer']],
  refund: ['buyer', ['buyer', 'seller']],
  arbitrate_seller: ['seller', ['seller', 'arbiter']],
  arbitrate_buyer: ['buyer', ['buyer', 'arbiter']],
};

function silverscript(input, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-I', compiler], { stdio: ['pipe', 'pipe', 'ignore'], signal });
    let data = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { data += chunk; });
    child.stdin.on('error', reject);
    child.on('error', reject);
    child.on('close', code => {
      try {
        if (code !== 0) throw new Error('Escrow compiler failed.');
        resolve(JSON.parse(data));
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

export function createEscrow({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet }) {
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

  function input(entry, signatureScript = FIRST) {
    const outpoint = entry.outpoint;
    try {
      return { previousOutpoint: { transactionId: outpoint.transactionId, index: outpoint.index },
        sequence: 0n, sigOpCount: 0, computeBudget: BUDGET, signatureScript, utxo: entry };
    } finally {
      outpoint.free();
    }
  }

  function output(destination, value) {
    const script = typeof destination === 'string' ? sdk.payToAddressScript(destination)
      : new sdk.ScriptPublicKey(destination.version, destination.script);
    try {
      return new sdk.TransactionOutput(value, script);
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
      if (!sdk.updateTransactionMass('devnet', tx, 0)) throw new RequestError(422, 'Escrow transaction exceeds supported mass.');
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
          throw new RequestError(422, 'Devnet rejected the Escrow transaction.');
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
    if (wallet.escrow) return;
    const roles = {};
    try {
      roles.seller = makeWallet();
      roles.arbiter = makeWallet();
      const keys = [wallet, roles.seller, roles.arbiter].map(publicKey);
      if (new Set(keys).size !== keys.length) throw new Error('Escrow keys must be distinct.');
      wallet.escrow = { roles, keys, history: [], sweeps: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  async function compile(escrow, signal) {
    const artifact = await silverscript({ keys: escrow.keys }, signal);
    for (const [route, [, roles]] of Object.entries(ROUTES)) {
      const template = roles.length === 1 ? FIRST : FIRST + SECOND;
      if (!artifact.calls[route]?.startsWith(template)) throw new Error('Unexpected Escrow ABI.');
    }
    const builder = sdk.ScriptBuilder.fromScript(artifact.bytecode);
    const script = builder.createPayToScriptHashScript();
    const address = sdk.addressFromScriptPublicKey(script, 'devnet');
    try {
      return { ...artifact, address: address.toString(), script: { version: script.version, script: script.script } };
    } finally {
      address.free();
      script.free();
      builder.free();
    }
  }

  function call(artifact, route, signatures) {
    const builder = sdk.ScriptBuilder.fromScript(artifact.bytecode);
    try {
      const [, roles] = ROUTES[route];
      return builder.encodePayToScriptHashSignatureScript(
        signatures.join('') + artifact.calls[route].slice(FIRST.length * roles.length),
      );
    } finally {
      builder.free();
    }
  }

  async function build(rpc, signal, params) {
    const { payer, sponsor, protectedEntry, artifact, route, destination, genesis, sweep } = params;
    const markers = route ? [FIRST, SECOND].slice(0, ROUTES[route][1].length) : [];
    const inputs = protectedEntry ? [input(protectedEntry, call(artifact, route, markers)), input(sponsor)] : [input(sponsor)];
    const { estimate } = await rpc.getFeeEstimate();
    signal.throwIfAborted();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      const change = sponsor.amount - (genesis ? LOCKED : 0n) - fee;
      if (change <= 0n) throw new RequestError(409, 'The separate input cannot cover the required amount and fee.');
      const amount = sweep ? change : params.amount ?? LOCKED;
      const outputs = [output(destination, amount)];
      if (!sweep) outputs.push(output(payer.address, change));
      const tx = makeTx(inputs, outputs, genesis);
      const required = (sdk.calculateTransactionMass('devnet', tx, 0) + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
      if (required <= fee) return { tx, inputs, fee: String(fee), amount: String(amount), change: String(sweep ? 0n : change) };
      tx.free();
      fee = required;
    }
    throw new RequestError(422, 'Unable to calculate Escrow fee.');
  }

  function sign(tx, index, wallet) {
    return sdk.createInputSignature(tx, index, wallet.key, sdk.SighashType.All);
  }

  function attach(built, wallet, script) {
    const last = built.inputs.length - 1;
    const sponsorSignature = sign(built.tx, last, wallet);
    built.tx.inputs = built.inputs.map((entry, index) => ({
      ...entry, signatureScript: index === last ? sponsorSignature : script,
    }));
    built.tx.finalize().free();
  }

  function proposalView(proposal) {
    if (!proposal) return null;
    const { signatures, ...view } = proposal;
    return { ...view, signed: [...signatures.keys()] };
  }

  async function status(rpc, info, signal, wallet) {
    const escrow = wallet?.escrow;
    if (!escrow) return { source, buyer: wallet?.address ?? null, history: [], sweeps: [] };
    const history = escrow.history.slice();
    const sweeps = escrow.sweeps.slice();
    const proposal = proposalView(escrow.proposal);
    const latest = history.at(-1);
    if (latest) latest.confirmation = await acceptance(rpc, signal, latest.txid);
    const latestSweep = sweeps.at(-1);
    if (latestSweep) latestSweep.confirmation = await acceptance(rpc, signal, latestSweep.txid);
    const unspent = latest?.stage === 'Funded' && latest.confirmation.state === 'accepted'
      ? await withProtected(rpc, info, latest, (_, row) => row) : null;
    const roles = { buyer: wallet, ...escrow.roles };
    return {
      source, buyer: wallet.address, artifact: escrow.artifact, description: escrow.description, ready: escrow.ready,
      roles: Object.fromEntries(Object.entries(roles).map(([role, value], index) =>
        [role, { address: value.address, publicKey: escrow.keys[index] }])),
      history, sweeps, unspent, proposal,
    };
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    if (action === 'status' || action === 'generate') return status(rpc, info, signal, wallet);
    const escrow = wallet.escrow;
    if (!escrow) throw new RequestError(409, 'Generate the participants first.');
    const roles = { buyer: wallet, ...escrow.roles };
    const latest = escrow.history.at(-1);
    const settled = !latest || (latest.stage !== 'Funded' &&
      (latest.confirmation = await acceptance(rpc, signal, latest.txid)).state === 'accepted');
    if (action === 'compile') return compile(escrow, signal);
    if (action === 'create') {
      if (!settled) throw new RequestError(409, 'Settle the current Escrow first.');
      if (typeof body.description !== 'string' || body.description.trim().length > 120) {
        throw new RequestError(400, 'Enter a description of at most 120 characters.');
      }
      escrow.description = body.description.trim();
      escrow.artifact = await compile(escrow, signal);
      escrow.ready = true;
      return escrow.artifact;
    }
    const artifact = escrow.artifact;
    if (!artifact) throw new RequestError(409, 'Create the Escrow first.');
    if (action === 'deposit') {
      if (!settled || !escrow.ready) throw new RequestError(409, 'Create a new Escrow before depositing.');
      return withFunds(rpc, info, wallet, LOCKED, async sponsor => {
        const built = await build(rpc, signal, { payer: wallet, sponsor, destination: artifact.script, genesis: true });
        attach(built, wallet);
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
        const record = fundingRecord(built, { stage: 'Funded', description: escrow.description,
          address: artifact.address, script: artifact.script, covenantId, feeInput: inputId(sponsor) });
        try {
          return await broadcast(rpc, signal, built, escrow.history, record);
        } finally {
          if (escrow.history.at(-1) === record) escrow.ready = false;
        }
      });
    }
    if (action === 'sweep') {
      if (!settled || !latest || !['buyer', 'seller'].includes(body.role)) {
        throw new RequestError(409, 'Confirm settlement and choose Buyer or Seller.');
      }
      const payer = roles[body.role];
      const destination = getFaucet().address;
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const spent = inputId(sponsor);
        if (escrow.sweeps.some(row => row.spent === spent)) throw new RequestError(409, 'Wait for the previous return.');
        const built = await build(rpc, signal, { payer, sponsor, destination, sweep: true });
        attach(built, payer);
        return broadcast(rpc, signal, built, escrow.sweeps, fundingRecord(built, { spent, address: destination, role: body.role }));
      });
    }
    if (!latest || latest.stage !== 'Funded' || body.outpoint !== latest.outpoint ||
        (await acceptance(rpc, signal, latest.txid)).state !== 'accepted') {
      throw new RequestError(409, 'Refresh and use the currently funded, accepted outpoint.');
    }
    return withProtected(rpc, info, latest, async entry => {
      if (!entry) throw new RequestError(409, 'The Escrow UTXO is no longer unspent.');
      const proposal = escrow.proposal;
      const proposing = action === 'propose' || action === 'test';
      const route = proposing ? body.route : proposal?.route;
      if (typeof route !== 'string' || !Object.hasOwn(ROUTES, route)) throw new RequestError(400, 'Choose a valid settlement route.');
      if (!proposing && (proposal.id !== body.proposal || proposal.outpoint !== latest.outpoint)) {
        throw new RequestError(409, 'The proposal changed. Refresh before signing.');
      }
      const [recipient, required] = ROUTES[route];
      const destination = roles[recipient].address;
      const scenario = action === 'test' ? body.scenario ?? 'corrupt' : null;
      const scenarios = ['corrupt', 'solo', 'duplicate', 'outsider', 'destination', 'principal', 'fee-burn', 'changed-amount', 'changed-destination'];
      const solo = body.role ?? required[0];
      if ((action === 'test' && !scenarios.includes(scenario)) ||
          (scenario === 'duplicate' && required.length !== 2) ||
          (scenario === 'solo' && (typeof solo !== 'string' || !Object.hasOwn(roles, solo) ||
            (required.length === 1 && solo === required[0])))) {
        throw new RequestError(400, 'Unknown verification case.');
      }
      if (action === 'sign' && (!required.includes(body.role) || proposal.signatures.has(body.role))) {
        throw new RequestError(409, 'This role is ineligible or already signed.');
      }
      if (action === 'submit' && proposal.signatures.size !== required.length) {
        throw new RequestError(409, 'Collect all required signatures before submitting.');
      }

      return withFunds(rpc, info, wallet, 0n, async sponsor => {
        const sponsorId = inputId(sponsor);
        if (!proposing && sponsorId !== proposal.feeInput) throw new RequestError(409, 'Fee input changed. Create a new proposal.');
        const options = { payer: wallet, sponsor, destination, protectedEntry: entry, artifact, route };
        const built = await build(rpc, signal, {
          ...options,
          destination: ['destination', 'changed-destination'].includes(scenario) ? roles.arbiter.address : destination,
          amount: scenario === 'principal' || scenario === 'changed-amount' ? LOCKED - 1n
            : scenario === 'fee-burn' ? LOCKED / 2n : LOCKED,
        });
        let owned = true;
        try {
          if (action === 'propose') {
            escrow.proposal = { id: randomUUID(), route, recipient, destination, required, outpoint: latest.outpoint,
              feeInput: sponsorId, amount: built.amount, fee: built.fee, change: built.change, signatures: new Map() };
            return proposalView(escrow.proposal);
          }
          if (!proposing && built.fee !== proposal.fee) throw new RequestError(409, 'Fee changed. Create a new proposal.');
          if (action === 'sign') {
            proposal.signatures.set(body.role, sign(built.tx, 0, roles[body.role]));
            return proposalView(proposal);
          }
          let signatures;
          if (['changed-amount', 'changed-destination'].includes(scenario)) {
            const original = await build(rpc, signal, options);
            try {
              signatures = required.map(role => sign(original.tx, 0, roles[role]));
            } finally {
              original.tx.free();
            }
          } else if (scenario) {
            const outsider = scenario === 'outsider' ? makeWallet() : null;
            try {
              signatures = required.map((role, index) => {
                if (scenario === 'corrupt' || (scenario === 'solo' && index > 0 && role !== solo)) return FIRST;
                const signer = scenario === 'duplicate' ? required[0] : scenario === 'solo' ? solo : role;
                return sign(built.tx, 0, outsider ?? roles[signer]);
              });
            } finally {
              outsider?.key.free();
            }
          } else {
            signatures = required.map(role => proposal.signatures.get(role));
          }
          attach(built, wallet, call(artifact, route, signatures));
          if (action === 'test') {
            const txid = built.tx.id;
            signal.throwIfAborted();
            try {
              await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
            } catch (error) {
              const reason = String(error);
              if (/Rejected transaction/i.test(reason) && /script|signature/i.test(reason)) {
                return { scenario, state: 'node-rejected', txid, reason: reason.replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
              }
              throw new RequestError(502, 'Did not observe a script rejection.');
            }
            throw new RequestError(502, 'Unexpected acceptance of the unauthorized spend.');
          }
          const record = fundingRecord(built, { recipient, route, address: destination,
            stage: recipient === 'seller' ? 'Released' : 'Refunded', spent: latest.outpoint, feeInput: sponsorId });
          owned = false;
          try {
            return await broadcast(rpc, signal, built, escrow.history, record);
          } finally {
            if (escrow.history.at(-1) === record) escrow.proposal = null;
          }
        } finally {
          if (owned) built.tx.free();
        }
      });
    });
  };
}
