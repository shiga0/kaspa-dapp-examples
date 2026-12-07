import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const sources = Object.fromEntries(['commit-reveal', 'secret-voting'].map(sample =>
  [sample, readFileSync(new URL(`../../${sample}/contracts/${sample}.sil`, import.meta.url), 'utf8')]));
const members = ['alice', 'bob', 'carol'];
const empty = '00'.repeat(32);
const principal = 3n * CARRIER;
const privacyBudget = 30;

export function createPrivacy({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Privacy' });
  const fail = (status, message) => { throw new RequestError(status, message); };
  function validHex(value, bytes) {
    if (typeof value !== 'string' || value.length !== bytes * 2 || !/^[0-9a-f]+$/.test(value)) fail(400, 'Invalid fixed-width hexadecimal input.');
    return value;
  }

  function generate(wallet, sample) {
    wallet.privacy ??= {};
    if (wallet.privacy[sample]) return;
    const roles = {};
    try {
      for (const role of [...(sample === 'secret-voting' ? members : []), 'executor', 'outsider']) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ owner: wallet, ...roles }).map(([role, actor]) => [role, publicKey(actor)]));
      if (new Set(Object.values(keys)).size !== Object.keys(keys).length) throw new Error('Privacy keys must be distinct.');
      wallet.privacy[sample] = { roles, keys, context: randomBytes(32).toString('hex'), dao: randomBytes(32).toString('hex'), history: [], sweeps: [] };
    } catch (error) {
      for (const actor of Object.values(roles)) actor.key.free();
      throw error;
    }
  }

  async function compile(sample, store, state, signal, route, args = [], signed = false) {
    const parameters = sample === 'secret-voting'
      ? ['4b415350412d535601', store.keys.owner, ...members.map(role => store.keys[role]), store.dao, store.context, state.delay,
        ...state.hashes, state.committed, state.revealed, state.yes, state.no, state.phase]
      : ['4b415350412d435201', store.keys.owner, store.context, state.digest, state.delay];
    const result = await compileAsset(compiler, { sample, parameters, route, args, signed }, signal);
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
    if (signatures.length) {
      if (!call.includes(PLACEHOLDER) || call.indexOf(PLACEHOLDER) !== call.lastIndexOf(PLACEHOLDER)) throw new Error('Unexpected Privacy ABI.');
      call = call.replace(PLACEHOLDER, signatures[0]);
    }
    const builder = sdk.ScriptBuilder.fromScript(program.bytecode);
    try { return builder.encodePayToScriptHashSignatureScript(call); } finally { builder.free(); }
  }

  async function build(rpc, signal, { payer, sponsor, coin, program, signers, outputs, genesis, sequence = 0n }) {
    const inputs = coin ? [{ ...input(coin, witness(program, [])), sequence, computeBudget: privacyBudget }, input(sponsor)] : [input(sponsor)];
    const delta = outputs.reduce((sum, item) => sum + item.value, 0n) - (coin?.amount ?? 0n);
    const { estimate } = await rpc.getFeeEstimate();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      signal.throwIfAborted();
      const change = sponsor.amount - delta - fee;
      if (change <= 0n) fail(409, 'The separate KAS input cannot pay the principal and fee.');
      const outputsFor = changeValue => [...outputs.map(item => output(item.script ?? item.address, item.value, item.covenantId)),
        output(payer.address, changeValue)];
      const tx = makeTx(inputs, outputsFor(change), genesis);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt((BUDGET + (coin ? privacyBudget : 0)) * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        // SIGHASH_ALL commits to the transaction and referenced inputs, excluding witnesses.
        const sponsorSignature = sdk.createInputSignature(tx, inputs.length - 1, payer.key, sdk.SighashType.All);
        const signatures = signers.map(actor => sdk.createInputSignature(tx, 0, actor.key, sdk.SighashType.All));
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
    fail(422, 'Privacy fee estimation did not converge.');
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

  async function prepare({ sample, action, rpc, info, signal, wallet, body, store, roles, active, last,
    sponsorRole = 'executor' }) {
    const voting = sample === 'secret-voting';
    const fault = action === 'test' ? body.scenario : null;
    const revealFaults = { message: 'reveal', salt: 'reveal', owner: 'reveal', drain: 'reveal' };
    const faults = voting ? { ...revealFaults, duplicate: 'commit', phase: 'open', tally: 'reveal', bitmap: 'reveal', id: 'commit' }
      : { ...revealFaults, early: 'reveal', zero: 'reveal', disabled: 'reveal' };
    if (action === 'test' && !Object.hasOwn(faults, fault)) fail(400, 'Choose an available rejection probe.');
    const plan = fault ? faults[fault] : action;
    const payer = plan === 'create' ? wallet : roles[sponsorRole];
    const outputs = [];
    let program, signer, sequence = 0n;
    const successor = async (state, value = principal) => {
      const { address, script, bytecode } = await compile(sample, store, state, signal);
      outputs.push({ address, script, bytes: bytecode.length / 2, state, value,
        covenantId: fault === 'id' ? 'ab'.repeat(32) : active?.covenantId });
    };
    const invoke = async (route, args, role) => {
      signer = roles[role];
      program = await compile(sample, store, active.state, signal, route, args, Boolean(signer));
    };
    if (plan === 'create') {
      if (last) fail(409, 'This session already registered a covenant.');
      const delay = Number(body.delay);
      if (!Number.isInteger(delay) || delay < 1 || delay > 10000) fail(400, 'Enter a delay between 1 and 10000 DAA.');
      await successor(voting ? { delay, hashes: [empty, empty, empty], committed: 0, revealed: 0, yes: 0, no: 0, phase: 0 }
        : { delay, digest: validHex(body.digest, 32) });
    } else {
      if (!active || body.outpoint !== active.outpoint) fail(409, 'Select the current unspent covenant.');
      const state = active.state;
      const value = BigInt(active.kas);
      const member = members.indexOf(body.member);
      const bit = 2 ** member;
      if (voting && ['commit', 'reveal'].includes(plan) && member < 0) fail(400, 'Select a registered voter.');
      if (plan === 'commit' && voting) {
        if (!fault && (state.phase !== 0 || (state.committed & bit))) fail(409, 'Commit requires an unused registered voter in Commit phase.');
        if (fault === 'duplicate' && !(state.committed & bit)) fail(409, 'First register this member’s commitment.');
        const digest = validHex(body.digest, 32);
        const hashes = state.hashes.map((hash, i) => i === member ? digest : hash);
        await invoke('commit', [member, digest], body.member);
        await successor({ ...state, hashes, committed: state.committed | bit }, value);
      } else if (plan === 'open' && voting) {
        if (!fault && (state.phase !== 0 || state.committed !== 7)) fail(409, 'Wait for all three commitments.');
        if (fault && state.phase === 0 && state.committed === 7) fail(409, 'This transition is valid once all votes are committed.');
        await invoke('openReveal', []);
        await successor({ ...state, phase: 1 }, value);
      } else if (plan === 'reveal') {
        const message = validHex(body.message, 1);
        const salt = validHex(body.salt, 32);
        if (fault && ['early', 'zero', 'disabled'].includes(fault) && voting) fail(400, 'Use the standalone CSV probe.');
        const owner = voting ? body.member : 'owner';
        const expected = voting ? state.hashes[member] : state.digest;
        const domain = voting ? '4b415350412d535601' : '4b415350412d435201';
        const digest = createHash('sha256').update(Buffer.from(domain + store.context + store.keys[owner] + message + salt, 'hex')).digest('hex');
        if (digest !== expected) fail(422, 'The opening does not match the commitment.');
        const choice = Number.parseInt(message, 16);
        if (voting && !fault && (state.phase !== 1 || (state.revealed & bit) || choice > 1)) fail(409, 'Reveal needs an unrevealed vote in Reveal phase.');
        const opened = fault === 'message' ? (choice === 0 ? '01' : '00') : message;
        const saltArg = fault === 'salt' ? (salt.startsWith('00') ? '01' : '00') + salt.slice(2) : salt;
        await invoke('reveal', [...(voting ? [member] : []), opened, saltArg], fault === 'owner' ? 'outsider' : owner);
        if (voting) {
          await successor({ ...state, revealed: fault === 'bitmap' ? 0 : state.revealed | bit,
            yes: state.yes + choice + (fault === 'tally' ? 1 : 0), no: state.no + 1 - choice }, value - (fault === 'drain' ? CARRIER : 0n));
        } else {
          sequence = fault === 'zero' ? 0n : fault === 'disabled' ? 1n << 63n : BigInt(state.delay);
          outputs.push({ address: wallet.address, value: value - (fault === 'drain' ? CARRIER : 0n) });
        }
      } else if (plan === 'finalize' && voting) {
        if (state.phase !== 1 || state.revealed !== 7) fail(409, 'Wait for all three openings.');
        await invoke('finalize', []);
        await successor({ ...state, phase: 2 }, value);
      } else if (voting ? ['close', 'refund'].includes(plan) : plan === 'cancel') {
        if (voting && (plan === 'close') !== (state.phase === 2)) fail(409, 'Choose the exit that matches the proposal phase.');
        if (plan === 'refund') sequence = BigInt(state.delay);
        await invoke(plan, [], 'owner');
        outputs.push({ address: wallet.address, value });
      } else {
        fail(404, 'Unknown Privacy action.');
      }
    }

    const execute = coin => withFunds(rpc, info, payer, plan === 'create' ? principal : 0n, async sponsor => {
      if (coin && (plan === 'refund' || plan === 'reveal' && !voting)) {
        const remaining = coin.blockDaaScore + BigInt(active.state.delay) - info.virtualDaaScore;
        if (!fault && remaining > 0n) fail(409, 'The relative DAA lower bound has not elapsed.');
        if (fault === 'early' && remaining < 60n) fail(409, 'Use a fresh commitment with at least 60 DAA remaining.');
      }
      const built = await build(rpc, signal, { payer, sponsor, coin, program, signers: signer ? [signer] : [],
        outputs, genesis: plan === 'create', sequence });
      const created = outputs.map(({ value, ...item }, index) => ({ ...item, outpoint: built.tx.id + ':' + index,
        kas: String(value), covenantId: plan === 'create' ? genesisId(built.tx) : item.covenantId ?? null }));
      const record = fundingRecord(built, { action: plan, spent: active?.outpoint, feeInput: inputId(sponsor), created,
        previous: active?.state,
        ...(plan === 'create' || plan === 'commit' ? { publicTransaction: JSON.parse(built.tx.serializeToSafeJSON()) } : {}),
        mass: built.mass, inputCount: built.inputCount, outputCount: built.outputCount });
      return { built, record, fault };
    });
    return active ? withProtected(rpc, info, active, coin => {
      if (!coin) fail(409, 'The referenced covenant is spent or changed.');
      return execute(coin);
    }) : execute(null);
  }

  return async function run({ sample, action, rpc, info, signal, wallet, body }) {
    const voting = sample === 'secret-voting';
    if (action === 'generate') generate(wallet, sample);
    const store = wallet?.privacy?.[sample];
    const roles = store ? { owner: wallet, ...store.roles } : {};
    let last = store?.history.at(-1);
    if (last && last.confirmation?.state !== 'accepted') last.confirmation = await acceptance(rpc, signal, last.txid);
    if (store?.uncertain?.length) {
      const batch = store.uncertain;
      const checked = await Promise.all(batch.map(async row => ({ ...row, confirmation: await acceptance(rpc, signal, row.txid) })));
      const accepted = checked.find(row => row.confirmation.state === 'accepted');
      if (accepted && store.uncertain === batch) {
        store.history.push(accepted);
        last = accepted;
        store.uncertain = [];
      }
    }
    const active = store?.history.findLast(row => row.confirmation?.state === 'accepted')?.created.find(item => item.state);
    if (['status', 'generate'].includes(action)) {
      const live = active ? await withProtected(rpc, info, active, coin => coin ? {
        ...active, creationDaa: String(coin.blockDaaScore), readyDaa: String(coin.blockDaaScore + BigInt(active.state.delay)),
      } : null) : null;
      const addresses = Object.fromEntries(Object.entries(roles).map(([role, actor]) => [role, actor.address]));
      return { source: sources[sample], context: store?.context, dao: voting ? store?.dao : undefined,
        roles: addresses, keys: store?.keys, live, history: store?.history ?? [], sweeps: store?.sweeps ?? [],
        daa: String(info.virtualDaaScore), uncertain: store?.uncertain ?? [] };
    }
    if (!store) fail(409, 'Generate the Privacy participants first.');
    if (store.uncertain?.length || last && last.confirmation?.state !== 'accepted') fail(409, 'Wait for acceptance or reconcile the submitted transaction.');
    if (action === 'sweep') {
      if (active || !Object.hasOwn(roles, body.role)) fail(409, 'Close the covenant and choose a development wallet.');
      return sweep(rpc, info, signal, store, roles[body.role], body.role);
    }

    const options = { sample, action, rpc, info, signal, wallet, body, store, roles, active, last };
    if (action === 'race') {
      const modes = voting ? { 'commit-commit': ['commit', 'commit'] }
        : { 'reveal-reveal': ['reveal', 'reveal'], 'cancel-reveal': ['cancel', 'reveal'] };
      if (!Object.hasOwn(modes, body.mode)) fail(400, 'Choose an available race.');
      const drafts = await Promise.allSettled(modes[body.mode].map((plan, index) => prepare({
        ...options, action: plan, sponsorRole: index ? 'outsider' : 'executor',
        body: index && voting ? { ...body, member: body.otherMember, digest: body.otherDigest } : body,
      })));
      try {
        const failed = drafts.find(draft => draft.status === 'rejected');
        if (failed) throw failed.reason;
        const results = await Promise.all(drafts.map(async ({ value: { built, record } }) => {
          try {
            signal.throwIfAborted();
            const response = await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
            if (response.transactionId !== record.txid) throw new Error('Unexpected transaction ID.');
            return { state: 'submitted', record };
          } catch (error) {
            return { state: /Rejected transaction/i.test(String(error)) ? 'node-rejected' : 'submission-unknown', record };
          }
        }));
        const submitted = results.filter(row => row.state === 'submitted');
        if (submitted.length === 1 && results.every(row => row.state !== 'submission-unknown')) {
          store.history.push({ ...submitted[0].record, state: 'submitted' });
        } else {
          store.uncertain = results.filter(row => row.state !== 'node-rejected').map(row => row.record);
        }
        return results;
      } finally {
        for (const draft of drafts) if (draft.status === 'fulfilled') draft.value.built.tx.free();
      }
    }
    const { built, record, fault } = await prepare(options);
    if (!fault) return broadcast(rpc, signal, built, store.history, record);
    try {
      await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
    } catch (error) {
      if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: record.txid };
      throw new RequestError(502, 'Could not establish a node rejection.');
    } finally {
      built.tx.free();
    }
    store.history.push({ ...record, state: 'submitted' });
    fail(502, 'Unexpected acceptance. Refresh and reconcile the transaction.');
  };
}
