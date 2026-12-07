import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/recovery.sil', import.meta.url), 'utf8');
const guardians = ['alice', 'bob', 'carol'];
const actors = [...guardians, 'candidate', 'next', 'recipient', 'executor', 'outsider'];
const markers = [1, 65, 129].map(start => '41' + Buffer.from(Array.from({ length: 64 }, (_, i) => start + i)).toString('hex') + '01');
// Three Schnorr checks alone cost 300,000 script units on v2.1.0.
const recoveryBudget = 42;
const max = 100n * CARRIER;
const faults = { single: 'request', duplicate: 'request', unknown: 'request', proof: 'request', candidate: 'request',
  nonce: 'request', policy: 'request', id: 'request', drain: 'request', early: 'finalize', zero: 'finalize',
  disabled: 'finalize', unauthorized: 'cancel', guardiancancel: 'cancel', oldowner: 'pay', guardianpay: 'pay',
  replay: 'request', tag: 'request', finalizecandidate: 'finalize', finalizedrain: 'finalize' };

export function createRecovery({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Recovery' });
  const fail = (status, message) => { throw new RequestError(status, message); };

  function number(value, min, maxValue) {
    if (typeof value !== 'string' || !/^(0|[1-9]\d{0,10})$/.test(value) ||
        BigInt(value) < BigInt(min) || BigInt(value) > BigInt(maxValue)) fail(400, 'Enter an integer within the supported range.');
    return Number(value);
  }

  function generate(wallet) {
    if (wallet.recovery) return;
    const roles = {};
    try {
      for (const role of actors) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ owner: wallet, ...roles }).map(([role, actor]) => [role, publicKey(actor)]));
      if (new Set(Object.values(keys)).size !== Object.keys(keys).length) throw new Error('Recovery keys must be distinct.');
      wallet.recovery = { roles, keys, tag: randomBytes(32).toString('hex'), history: [], sweeps: [], draft: null };
    } catch (error) {
      for (const actor of Object.values(roles)) actor.key.free();
      throw error;
    }
  }

  async function compile(store, state, signal, route, args = [], signatures = 0) {
    const result = await compileAsset(compiler, {
      parameters: [...guardians.map(role => store.keys[role]), state.delay, state.tag ?? store.tag,
        store.keys[state.owner], store.keys[state.candidate], state.nonce, state.pending],
      route, args, signatures,
    }, signal);
    const builder = sdk.ScriptBuilder.fromScript(result.bytecode);
    const script = builder.createPayToScriptHashScript();
    const address = sdk.addressFromScriptPublicKey(script, 'devnet');
    try {
      return { ...result, address: address.toString(), script: { version: script.version, script: script.script } };
    } finally {
      address.free();
      script.free();
      builder.free();
    }
  }

  function witness(program, signatures) {
    let call = program.call;
    signatures.forEach((signature, i) => {
      const marker = markers[i];
      if (!call.includes(marker) || call.indexOf(marker) !== call.lastIndexOf(marker)) throw new Error('Unexpected Recovery ABI.');
      call = call.replace(marker, signature);
    });
    const builder = sdk.ScriptBuilder.fromScript(program.bytecode);
    try { return builder.encodePayToScriptHashSignatureScript(call); } finally { builder.free(); }
  }

  async function build(rpc, signal, { payer, sponsor, coin, program, signers, outputs, genesis, sequence = 0n, sweep, replay = false }) {
    const inputs = coin ? [{ ...input(coin, witness(program, [])), sequence, computeBudget: recoveryBudget }, input(sponsor)] : [input(sponsor)];
    const delta = outputs.reduce((sum, item) => sum + item.value, 0n) - (coin?.amount ?? 0n);
    const { estimate } = await rpc.getFeeEstimate();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      signal.throwIfAborted();
      const change = sponsor.amount - delta - fee;
      if (change <= 0n) fail(409, 'The separate KAS input cannot pay the principal and fee.');
      const outputsFor = changeValue => [...outputs.map(item => output(item.script ?? item.address, item.value, item.covenantId)),
        output(sweep ?? payer.address, changeValue)];
      const tx = makeTx(inputs, outputsFor(change), genesis);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt((BUDGET + (coin ? recoveryBudget : 0)) * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        // SIGHASH_ALL commits to the transaction and referenced inputs, excluding witnesses.
        const sponsorSignature = sdk.createInputSignature(tx, inputs.length - 1, payer.key, sdk.SighashType.All);
        // For the replay probe, authorizations from a different transaction are placed on
        // the exact same input. Only the sponsor change/fee differs.
        const prior = replay ? makeTx(inputs, outputsFor(change - 1n), genesis) : null;
        let signatures;
        try {
          signatures = signers.map(actor => sdk.createInputSignature(prior ?? tx, 0, actor.key, sdk.SighashType.All));
        } finally {
          prior?.free();
        }
        tx.inputs = inputs.map((item, i) => ({
          ...item,
          signatureScript: i === inputs.length - 1 ? sponsorSignature
            : witness(program, signatures),
        }));
        tx.finalize().free();
        keep = true;
        return { tx, fee: String(fee), mass: String(mass), amount: String(outputs[0]?.value ?? change), change: String(change), inputCount: inputs.length, outputCount: outputs.length + 1 };
      } finally {
        if (!keep) tx.free();
      }
    }
    fail(422, 'Recovery fee estimation did not converge.');
  }

  function viewDraft(draft) {
    if (!draft) return null;
    const { record, pair, approvals } = draft;
    return { txid: record.txid, spent: record.spent, feeInput: record.feeInput, created: record.created,
      fee: record.fee, pair, approvals: [...approvals.keys()], proofOfPossession: true, change: record.change };
  }

  function clearDraft(store) {
    store.draft?.built.tx.free();
    store.draft = null;
  }

  function currentState(history) {
    return history.findLast(row => row.confirmation?.state === 'accepted')?.created.find(item => item.state);
  }

  async function prepare({ rpc, info, signal, roles, store, active, plan, body, fault, payerRole }) {
    const outputs = [];
    const payer = roles[payerRole ?? (plan === 'create' || plan === 'deposit' ? 'owner' : 'executor')];
    let program, pair, sequence = 0n, signers = [];
    const successor = async (state, value) => {
      const { address, script, bytecode } = await compile(store, state, signal);
      outputs.push({ address, script, bytes: bytecode.length / 2, state, value,
        covenantId: fault === 'id' ? 'ab'.repeat(32) : active?.covenantId });
    };
    const invoke = async (route, args, rolesToSign) => {
      program = await compile(store, active.state, signal, route, args, rolesToSign.length);
      signers = plan === 'prepare' ? [] : rolesToSign.map(role => roles[role]);
    };
    if (plan === 'create') {
      await successor({ owner: 'owner', candidate: 'owner', delay: number(body.delay, 1, 10000), nonce: 0, pending: 0 },
        BigInt(number(body.amount, CARRIER, max)));
    } else {
      if (!active || active.outpoint !== body.outpoint) fail(409, 'Refresh and select the live Recovery UTXO.');
      const state = active.state;
      const balance = BigInt(active.kas);
      if (Boolean(state.pending) !== ['cancel', 'finalize'].includes(plan)) fail(409, 'This operation is unavailable in the current state.');
      if (plan === 'deposit') {
        const value = balance + BigInt(number(body.amount, 1, max));
        if (value > max) fail(400, 'Maximum balance is 100 KAS.');
        await invoke('deposit', [], []);
        await successor(state, value);
      } else if (plan === 'pay') {
        if (!Object.hasOwn(roles, body.recipient)) fail(400, 'Select a recipient.');
        const amount = BigInt(number(body.amount, CARRIER, max));
        if (balance - amount < CARRIER) fail(409, 'Leave at least 1 KAS, or close the wallet.');
        await invoke('pay', [store.keys[body.recipient], Number(amount)], [fault === 'oldowner' ? 'owner' : fault === 'guardianpay' ? 'alice' : state.owner]);
        await successor(state, balance - amount);
        outputs.push({ address: roles[body.recipient].address, value: amount });
      } else if (plan === 'close') {
        await invoke('close', [], [state.owner]);
        outputs.push({ address: roles[state.owner].address, value: balance });
      } else if (['prepare', 'request'].includes(plan)) {
        const next = body.candidate;
        if (!['candidate', 'next'].includes(next) || next === state.owner) fail(400, 'Choose a distinct replacement owner.');
        pair = typeof body.pair === 'string' ? body.pair.split(',') : [];
        const [first, second] = pair.map(role => guardians.indexOf(role));
        if (pair.length !== 2 || first < 0 || second <= first) fail(400, 'Choose two distinct registered guardians in canonical order.');
        await invoke('request', [store.keys[next], first, fault === 'duplicate' ? first : second],
          [pair[0], fault === 'duplicate' ? pair[0] : fault === 'single' ? 'executor' : fault === 'unknown' ? 'outsider' : pair[1],
            fault === 'proof' ? 'outsider' : next]);
        await successor({ ...state, pending: 1, candidate: fault === 'candidate' ? state.owner : next,
          nonce: state.nonce + (fault === 'nonce' ? 1 : 0), delay: state.delay - (fault === 'policy' ? 1 : 0),
          ...(fault === 'tag' ? { tag: 'ab'.repeat(32) } : {}) },
        balance - (fault === 'drain' ? CARRIER : 0n));
      } else {
        await invoke(plan, [], plan === 'cancel' ? [fault === 'guardiancancel' ? 'alice' : fault ? 'outsider' : state.owner] : []);
        sequence = plan !== 'finalize' || fault === 'zero' ? 0n : fault === 'disabled' ? 1n << 63n : BigInt(state.delay);
        const owner = plan === 'cancel' || fault === 'finalizecandidate' ? state.owner : state.candidate;
        await successor({ ...state, owner, candidate: owner, nonce: state.nonce + 1, pending: 0 }, balance - (fault === 'finalizedrain' ? CARRIER : 0n));
      }
    }
    const assemble = coin => withFunds(rpc, info, payer, plan === 'create' || plan === 'deposit' ? BigInt(body.amount) : 0n, async sponsor => {
      if (plan === 'finalize') {
        const remaining = coin.blockDaaScore + BigInt(active.state.delay) - info.virtualDaaScore;
        if (!fault && remaining > 0n) fail(409, 'The relative DAA delay has not elapsed.');
        if (fault === 'early' && remaining < 60n) fail(409, 'Use a fresh Pending UTXO with at least 60 DAA remaining.');
      }
      const built = await build(rpc, signal, { payer, sponsor, coin, program, signers, outputs, genesis: plan === 'create', sequence, replay: fault === 'replay' });
      const created = outputs.map(({ value, ...item }, index) => ({
        ...item, outpoint: built.tx.id + ':' + index, kas: String(value),
        covenantId: plan === 'create' ? genesisId(built.tx) : item.covenantId ?? null,
      }));
      return { built, program, pair, record: fundingRecord(built, {
        action: plan === 'prepare' ? 'request' : plan, spent: active?.outpoint, feeInput: inputId(sponsor),
        previous: active?.state, created, mass: built.mass, inputCount: built.inputCount,
        outputCount: built.outputCount, executionPayer: payer.address,
      }) };
    });
    return active ? withProtected(rpc, info, active, coin => {
      if (!coin) fail(409, 'The state UTXO is spent or does not match the covenant.');
      return assemble(coin);
    }) : assemble(null);
  }

  async function rejected(store, { built, record }) {
    try {
      await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
    } catch (error) {
      if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: record.txid,
        reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
      throw error;
    } finally {
      built.tx.free();
    }
    store.history.push({ ...record, state: 'submitted' });
    fail(502, 'Unexpected acceptance of an invalid Recovery transaction.');
  }

  async function sweep(rpc, info, signal, store, payer, role) {
    return withFunds(rpc, info, payer, 0n, async sponsor => {
      const spent = inputId(sponsor);
      if (store.sweeps.some(row => row.spent === spent)) fail(409, 'Wait for the previous return.');
      const destination = getFaucet().address;
      const result = await sdk.createTransactions({ entries: [sponsor], outputs: [], changeAddress: destination,
        priorityFee: 0n, networkId: 'devnet' });
      result.summary.free();
      let built;
      try {
        const [pending] = result.transactions;
        if (result.transactions.length !== 1 || pending.feeAmount > 1_000_000n || pending.feeAmount * 2n >= sponsor.amount) {
          fail(422, 'The SDK could not build an economical return.');
        }
        pending.sign([payer.key], true);
        built = { tx: pending.transaction, fee: String(pending.feeAmount), amount: String(pending.aggregateOutputAmount),
          change: String(pending.aggregateOutputAmount) };
      } finally {
        for (const item of result.transactions) item.free();
      }
      return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { spent, role }));
    });
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    const store = wallet?.recovery;
    const roles = store ? { owner: wallet, ...store.roles } : {};
    const pending = store?.history.at(-1);
    if (pending && pending.confirmation?.state !== 'accepted') pending.confirmation = await acceptance(rpc, signal, pending.txid);
    if (store?.uncertain?.length) {
      const uncertain = store.uncertain;
      const observed = await Promise.all(uncertain.map(async record => ({ ...record, confirmation: await acceptance(rpc, signal, record.txid) })));
      const winner = observed.find(record => record.confirmation.state === 'accepted');
      if (winner && store.uncertain === uncertain) {
        store.history.push(winner);
        store.uncertain = [];
      }
    }
    const active = currentState(store?.history ?? []);
    if (['status', 'generate'].includes(action)) {
      const live = active ? await withProtected(rpc, info, active, coin => coin ? {
        ...active, creationDaa: String(coin.blockDaaScore), readyDaa: active.state.pending
          ? String(coin.blockDaaScore + BigInt(active.state.delay)) : null,
      } : null) : null;
      return { source, tag: store?.tag, keys: store?.keys, roles: Object.fromEntries(Object.entries(roles).map(([role, actor]) => [role, actor.address])),
        daa: String(info.virtualDaaScore), live, history: store?.history ?? [], draft: active?.outpoint === store?.draft?.record.spent
          ? viewDraft(store?.draft) : null, uncertain: store?.uncertain ?? [], sweeps: store?.sweeps ?? [] };
    }
    if (!store) fail(409, 'Generate Recovery participants first.');
    if (action === 'sweep') {
      if (!Object.hasOwn(roles, body.role)) fail(400, 'Choose a development wallet.');
      if (active || pending?.confirmation?.state !== 'accepted' || store.uncertain?.length) fail(409, 'Close the wallet and reconcile transactions first.');
      return sweep(rpc, info, signal, store, roles[body.role], body.role);
    }
    if (store.uncertain?.length || pending && pending.confirmation?.state !== 'accepted') fail(409, 'Wait for acceptance or reconcile the submitted transactions.');
    if (action === 'compile') {
      const delay = number(body.delay, 1, 10000);
      const { bytecode, address, script } = await compile(store, { owner: 'owner', candidate: 'owner', nonce: 0, pending: 0, delay }, signal);
      return { bytecode, address, script, delay };
    }
    if (action === 'create' && store.history.length) fail(409, 'This session already created a Recovery wallet.');

    if (['approve', 'submit'].includes(action)) {
      const draft = store.draft;
      if (!draft || body.txid !== draft.record.txid || active?.outpoint !== draft.record.spent) fail(409, 'Prepare a fresh recovery transaction.');
      return withProtected(rpc, info, active, async coin => {
        if (!coin) fail(409, 'The draft input is no longer live.');
        if (action === 'approve') {
          if (!draft.pair.includes(body.guardian)) fail(400, 'Choose a guardian selected for this transaction.');
          if (draft.approvals.has(body.guardian)) fail(409, 'This guardian already approved the transaction.');
          draft.approvals.set(body.guardian, sdk.createInputSignature(draft.built.tx, 0, roles[body.guardian].key, sdk.SighashType.All));
          return viewDraft(draft);
        }
        if (draft.approvals.size !== 2) fail(409, 'Two distinct guardian approvals are required.');
        const tx = draft.built.tx;
        const inputs = tx.inputs;
        try {
          inputs[0].signatureScript = witness(draft.program, [...draft.pair.map(role => draft.approvals.get(role)), draft.proof]);
          tx.inputs = inputs;
          tx.finalize().free();
          if (tx.id !== draft.record.txid) fail(409, 'The approved transaction changed.');
        } finally {
          for (const item of inputs) item.free();
        }
        store.draft = null;
        return broadcast(rpc, signal, draft.built, store.history, draft.record);
      });
    }
    const options = { rpc, info, signal, roles, store, active, body };
    if (action === 'race') {
      const plans = {
        'pay-request': ['pay', 'request'], 'request-request': ['request', 'request'],
        'finalize-finalize': ['finalize', 'finalize'], 'cancel-finalize': ['cancel', 'finalize'],
      };
      if (!Object.hasOwn(plans, body.mode)) fail(400, 'Choose a recovery race.');
      const drafts = await Promise.allSettled(plans[body.mode].map((plan, index) =>
        prepare({ ...options, plan, payerRole: index ? 'outsider' : 'executor' })));
      try {
        const failure = drafts.find(result => result.status === 'rejected');
        if (failure) throw failure.reason;
        const results = await Promise.all(drafts.map(async ({ value: { built, record } }) => {
          try {
            const result = await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
            if (result.transactionId !== record.txid) throw new Error('Unexpected transaction ID.');
            return { state: 'submitted', record };
          } catch (error) {
            return { state: /Rejected transaction/i.test(String(error)) ? 'node-rejected' : 'submission-unknown', record };
          }
        }));
        const submitted = results.filter(result => result.state === 'submitted');
        if (submitted.length === 1 && results.every(result => result.state !== 'submission-unknown')) {
          store.history.push({ ...submitted[0].record, state: 'submitted' });
        } else {
          store.uncertain = results.filter(result => result.state !== 'node-rejected').map(result => result.record);
        }
        clearDraft(store);
        return results;
      } finally {
        for (const draft of drafts) if (draft.status === 'fulfilled') draft.value.built.tx.free();
      }
    }
    if (action === 'test') {
      if (!Object.hasOwn(faults, body.scenario)) fail(400, 'Choose a rejection test.');
      return rejected(store, await prepare({ ...options, plan: faults[body.scenario], fault: body.scenario }));
    }
    const prepared = await prepare({ ...options, plan: action });
    clearDraft(store);
    if (action === 'prepare') {
      const next = roles[body.candidate];
      try {
        const proof = sdk.createInputSignature(prepared.built.tx, 0, next.key, sdk.SighashType.All);
        store.draft = { ...prepared, proof, approvals: new Map() };
        return viewDraft(store.draft);
      } catch (error) {
        prepared.built.tx.free();
        throw error;
      }
    }
    return broadcast(rpc, signal, prepared.built, store.history, prepared.record);
  };
}
