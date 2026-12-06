import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/crowdfunding.sil', import.meta.url), 'utf8');
const MARKER = 100_000_000n;
const BUDGET = 30;
const PLACEHOLDER = '41' + '00'.repeat(64) + '01';
const CONTRIBUTORS = ['alice', 'bob', 'carol'];
function silverscript(input, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-I', compiler], { stdio: ['pipe', 'pipe', 'ignore'], signal });
    let data = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { data += chunk; });
    child.stdin.on('error', reject);
    child.on('error', reject);
    child.on('close', code => {
      try {
        if (code !== 0) throw new Error('Crowdfunding compiler failed.');
        resolve(JSON.parse(data));
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

export function createCrowdfunding({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet }) {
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

  function makeTx(inputs, outputs, genesis, lockTime) {
    let tx;
    try {
      tx = new sdk.Transaction({ version: 1, inputs, outputs, lockTime, gas: 0n,
        payload: '', subnetworkId: '00'.repeat(20), storageMass: 0n });
      if (genesis) {
        const group = new sdk.GenesisCovenantGroup(0, [0]);
        try {
          tx.populateGenesisCovenants([group]);
        } finally {
          group.free();
        }
      }
      if (!sdk.updateTransactionMass('devnet', tx, 0)) throw new RequestError(422, 'Crowdfunding transaction exceeds supported mass.');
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
          throw new RequestError(422, 'Devnet rejected the Crowdfunding transaction.');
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

  function participants(wallet) {
    if (wallet.crowdfunding) return wallet.crowdfunding;
    const roles = {};
    try {
      for (const role of CONTRIBUTORS) roles[role] = makeWallet();
      const keys = [wallet, ...Object.values(roles)].map(publicKey);
      if (new Set(keys).size !== keys.length) throw new Error('Participant keys must be distinct.');
      return wallet.crowdfunding = { roles, keys, campaigns: [], sweeps: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  function parseAmount(value) {
    if (typeof value !== 'string' || !/^\d{1,4}(\.\d{1,8})?$/.test(value)) {
      throw new RequestError(400, 'Enter a KAS amount with at most eight decimal places.');
    }
    const [whole, fraction = ''] = value.split('.');
    return BigInt(whole) * MARKER + BigInt(fraction.padEnd(8, '0'));
  }

  async function artifact(store, config, amounts, refunding, contribution, signal) {
    const compiled = await silverscript({ keys: store.keys, goal: Number(config.goal), deadline: Number(config.deadline),
      amounts: amounts.map(Number), refunding, contribution: Number(contribution) }, signal);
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

  function call(artifact, route, signature) {
    const template = artifact.calls[route];
    if (!template?.startsWith(PLACEHOLDER)) throw new Error('Unexpected Crowdfunding ABI.');
    const builder = sdk.ScriptBuilder.fromScript(artifact.bytecode);
    try {
      return builder.encodePayToScriptHashSignatureScript(signature + template.slice(PLACEHOLDER.length));
    } finally {
      builder.free();
    }
  }

  async function build(rpc, signal, { payer, sponsor, entry, current, route, outputs,
    funding = 0n, genesis = false, deadline = 0n, corrupt = false }) {
    const initial = entry ? [input(entry, call(current, route, PLACEHOLDER)), input(sponsor)] : [input(sponsor)];
    const { estimate } = await rpc.getFeeEstimate();
    signal.throwIfAborted();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      const change = sponsor.amount - funding - fee;
      if (change <= 0n) throw new RequestError(409, 'The separate input does not cover funding and fees.');
      const tx = makeTx(initial, [...outputs.map(item => output(...item)), output(payer.address, change)], genesis, deadline);
      let keep = false;
      try {
        const required = (sdk.calculateTransactionMass('devnet', tx, 0) + BigInt(initial.length * BUDGET * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        const signed = initial.map((item, index) => {
          const signature = corrupt && entry && index === 0 ? PLACEHOLDER
            : sdk.createInputSignature(tx, index, payer.key, sdk.SighashType.All);
          return { ...item, signatureScript: entry && index === 0 ? call(current, route, signature) : signature };
        });
        tx.inputs = signed;
        tx.finalize().free();
        keep = true;
        return { tx, fee: String(fee), amount: String(outputs[0]?.[1] ?? change), change: String(change) };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Unable to estimate a fee within the supported transaction mass.');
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

  const sum = amounts => amounts.reduce((total, value) => total + BigInt(value), 0n);

  async function status(rpc, info, signal, wallet) {
    const store = wallet?.crowdfunding;
    const campaign = store?.campaigns.at(-1);
    const history = campaign?.history.slice() ?? [];
    const latest = history.at(-1);
    const now = BigInt(info.virtualDaaScore);
    if (latest) latest.confirmation = await acceptance(rpc, signal, latest.txid);
    const accepted = latest?.confirmation?.state === 'accepted';
    const unspent = accepted && !latest.terminal ? await withProtected(rpc, info, latest, (_, row) => row) : null;
    const total = latest ? sum(latest.amounts) : 0n;
    const stage = !latest ? 'No campaign' : !accepted ? 'Awaiting confirmation' : latest.terminal ? latest.terminal
      : !unspent ? 'State output unavailable' : latest.refunding ? 'Refunding' : total === campaign.goal ? 'Funded'
        : now > campaign.deadline ? 'Expired' : 'Open';
    return { source, now: String(now), stage, history, unspent, total: String(total),
      summary: campaign ? { name: campaign.name, description: campaign.description, goal: String(campaign.goal),
        deadline: String(campaign.deadline), id: history[0]?.covenantId } : null,
      roles: store ? Object.fromEntries(Object.entries({ creator: wallet, ...store.roles }).map(([role, value], index) =>
        [role, { address: value.address, publicKey: store.keys[index] }])) : null, sweeps: store?.sweeps ?? [] };
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') participants(wallet);
    if (['status', 'generate'].includes(action)) return status(rpc, info, signal, wallet);
    const store = wallet.crowdfunding;
    if (!store) throw new RequestError(409, 'Generate participants first.');
    const campaign = store.campaigns.at(-1);
    const latest = campaign?.history.at(-1);
    const now = BigInt(info.virtualDaaScore);
    if (action === 'compile' || action === 'create') {
      const goal = parseAmount(body.goal);
      if (goal < MARKER || goal > 1000n * MARKER || typeof body.delay !== 'string' || !/^\d{1,6}$/.test(body.delay) ||
          BigInt(body.delay) < 10n || BigInt(body.delay) > 100000n) {
        throw new RequestError(400, 'Choose a 1–1,000 KAS goal and a 10–100,000 DAA window.');
      }
      const config = { goal, deadline: now + BigInt(body.delay), history: [] };
      const amounts = ['0', '0', '0'];
      const compiled = await artifact(store, config, amounts, false, 1n, signal);
      if (action === 'compile') return { bytecode: compiled.bytecode };
      if (latest && (!latest.terminal || (await acceptance(rpc, signal, latest.txid)).state !== 'accepted')) {
        throw new RequestError(409, 'Settle or cancel the current campaign first.');
      }
      if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 80 ||
          typeof body.description !== 'string' || body.description.length > 250) {
        throw new RequestError(400, 'Enter a campaign name and a description of at most 250 characters.');
      }
      return withFunds(rpc, info, wallet, MARKER, async sponsor => {
        const built = await build(rpc, signal, { payer: wallet, sponsor, outputs: [[compiled.script, MARKER]],
          funding: MARKER, genesis: true });
        const record = fundingRecord(built, { action, amounts, refunding: false, address: compiled.address,
          script: compiled.script, covenantId: genesisId(built.tx), feeInput: inputId(sponsor) });
        Object.assign(config, { name: body.name.trim(), description: body.description.trim() });
        store.campaigns.push(config);
        try {
          return await broadcast(rpc, signal, built, config.history, record);
        } finally {
          if (!config.history.length) store.campaigns.pop();
        }
      });
    }
    const roles = { creator: wallet, ...store.roles };
    if (action === 'sweep') {
      if (typeof body.role !== 'string' || !Object.hasOwn(roles, body.role)) throw new RequestError(400, 'Choose a role.');
      const payer = roles[body.role];
      const destination = getFaucet().address;
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const spent = inputId(sponsor);
        if (store.sweeps.some(row => row.spent === spent)) throw new RequestError(409, 'Wait for the earlier return.');
        // Build a one-output sweep using the normal change calculation.
        const built = await build(rpc, signal, { payer: { ...payer, address: destination }, sponsor, outputs: [] });
        return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { spent, address: destination, role: body.role }));
      });
    }
    if (!latest || latest.terminal || latest.outpoint !== body.outpoint ||
        (await acceptance(rpc, signal, latest.txid)).state !== 'accepted') {
      throw new RequestError(409, 'Refresh and use an accepted campaign UTXO.');
    }
    const refund = action === 'refund' || action === 'testrefund';
    const test = action === 'testclaim' || action === 'testrefund';
    const contribute = action === 'contribute';
    const role = contribute || refund ? body.role : 'creator';
    if ((contribute || refund) && !CONTRIBUTORS.includes(role)) throw new RequestError(400, 'Choose Alice, Bob, or Carol.');
    const payer = roles[role];
    const amounts = latest.amounts.map(BigInt);
    const total = sum(amounts);
    const index = CONTRIBUTORS.indexOf(role);
    const delta = contribute ? parseAmount(body.amount) : refund ? amounts[index] : 0n;
    if (contribute && (now > campaign.deadline || latest.refunding || delta <= 0n || delta > campaign.goal - total)) {
      throw new RequestError(409, 'Contribution exceeds the remaining goal or the application window has closed.');
    }
    if (refund && (!delta || (!test && (total >= campaign.goal || now <= campaign.deadline)))) {
      throw new RequestError(409, 'Refund requires a recorded contribution and an expired, underfunded campaign.');
    }
    if (action === 'claim' && (total !== campaign.goal || latest.refunding)) {
      throw new RequestError(409, 'The accepted contributions must reach the goal before claiming.');
    }
    if (action === 'cancel' && total !== 0n) throw new RequestError(409, 'Only an empty campaign can be cancelled.');
    const route = contribute ? 'contribute_' + role : refund ? 'refund_' + role : action === 'cancel' ? 'cancel_empty' : 'claim';
    const nextAmounts = amounts.map((value, i) => i !== index ? value : contribute ? value + delta : value - delta);
    const continues = contribute || (refund && total !== delta);
    const next = continues ? await artifact(store, campaign, nextAmounts, refund, 1n, signal) : null;
    const current = await artifact(store, campaign, amounts, latest.refunding, contribute ? delta : 1n, signal);
    const terminal = continues ? null : refund ? 'Refunded' : action === 'cancel' ? 'Cancelled' : 'Claimed';
    const outputs = contribute ? [[next.script, total + delta + MARKER, latest.covenantId]]
      : refund ? [[next?.script ?? wallet.address, total - delta + MARKER, next ? latest.covenantId : null], [payer.address, delta]]
        : action === 'cancel' ? [[wallet.address, MARKER]] : [[wallet.address, total || MARKER], [wallet.address, MARKER]];
    return withProtected(rpc, info, latest, async entry => {
      if (!entry) throw new RequestError(409, 'The campaign output is no longer available.');
      return withFunds(rpc, info, payer, contribute ? delta : 0n, async sponsor => {
        const built = await build(rpc, signal, { payer, sponsor, entry, current, outputs, route,
          funding: contribute ? delta : 0n, deadline: refund && !test ? campaign.deadline : 0n, corrupt: test && !refund && total === campaign.goal });
        const record = fundingRecord(built, { action, role, contribution: String(delta), terminal,
          amounts: nextAmounts.map(String), refunding: refund, address: next?.address ?? wallet.address,
          script: next?.script, covenantId: latest.covenantId, spent: latest.outpoint, feeInput: inputId(sponsor) });
        if (!test) return broadcast(rpc, signal, built, campaign.history, record);
        try {
          signal.throwIfAborted();
          await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
        } catch (error) {
          if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: record.txid,
            reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
          throw new RequestError(502, 'Did not observe a node rejection.');
        } finally {
          built.tx.free();
        }
        throw new RequestError(502, 'Unexpected acceptance of a negative test transaction.');
      });
    });
  };
}
