import { randomBytes, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CARRIER, BUDGET, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../03-assets/shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const principal = 3n * CARRIER;
const MAX_COUNT = 2147483647;
const draftLifetime = 5 * 60_000;
const templates = {
  counter: { title: 'Counter', constructor: [['owner', 'pubkey'], ['initial_count', 'int']], entrypoints: { increment: ['int', 'sig'], close: ['sig'] } },
  timelock: { title: 'Relative Timelock', constructor: [['owner', 'pubkey'], ['delay', 'int']], entrypoints: { close: ['sig'] } },
};
for (const [name, template] of Object.entries(templates)) {
  template.source = readFileSync(new URL('../templates/' + name + '.sil', import.meta.url), 'utf8');
}

export function freeWorkspace(wallet) {
  wallet?.scaffold?.draft?.tx.free();
}

export function createWorkspace({ sdk, RequestError, withNode, withUtxos, inputId, acceptance, indexer, accountInfo, getFaucet }) {
  const { input, output, publicKey, makeTx, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Scaffold Kaspa' });
  const fail = (status, message) => { throw new RequestError(status, message); };

  function integer(value, min, max) {
    if (typeof value !== 'string' || !/^(0|[1-9]\d{0,9})$/.test(value) || Number(value) < min || Number(value) > max) {
      fail(400, 'Enter an integer within the displayed range.');
    }
    return Number(value);
  }

  function stateFor(template, inputValue) {
    return template === 'counter' ? { count: integer(inputValue, 0, MAX_COUNT) } : { delay: integer(inputValue, 1, 10000) };
  }

  async function compile(template, owner, state, signal, route, args = []) {
    let artifact;
    try {
      artifact = await compileAsset(compiler, { template, owner, value: state.count ?? state.delay, route, args }, signal);
    } catch {
      fail(422, 'Silverscript compilation failed. Check the pinned SDK and the starter arguments.');
    }
    const builder = sdk.ScriptBuilder.fromScript(artifact.bytecode);
    const script = builder.createPayToScriptHashScript();
    const address = sdk.addressFromScriptPublicKey(script, 'devnet');
    try {
      return { ...artifact, address: address.toString(), bytes: artifact.bytecode.length / 2,
        script: { version: script.version, script: script.script } };
    } finally {
      address.free();
      script.free();
      builder.free();
    }
  }

  function witness(program, signature) {
    const { call } = program;
    if (!call.includes(PLACEHOLDER) || call.indexOf(PLACEHOLDER) !== call.lastIndexOf(PLACEHOLDER)) throw new Error('Unexpected starter witness ABI.');
    const builder = sdk.ScriptBuilder.fromScript(program.bytecode);
    try { return builder.encodePayToScriptHashSignatureScript(signature ? call.replace(PLACEHOLDER, signature) : call); }
    finally { builder.free(); }
  }

  function withSponsor(rpc, info, wallet, minimum, callback, expected) {
    return withUtxos(rpc, info, wallet.address, (entries, rows) => {
      const eligible = entries.filter((entry, i) => rows[i].spendable && (!expected || rows[i].outpoint === expected));
      if (expected && !eligible.length) fail(409, 'The preview fee input is spent or no longer spendable.');
      const total = eligible.reduce((sum, entry) => sum + entry.amount, 0n);
      const selected = eligible.reduce((best, entry) => !best || entry.amount > best.amount ? entry : best, null);
      if (!selected || total <= minimum) fail(409, 'Insufficient spendable balance.');
      if (selected.amount <= minimum) fail(409, 'Balance is split across inputs. Fund one UTXO large enough for this starter.');
      return callback(selected);
    });
  }

  function track(history) {
    const states = new Map();
    for (const row of history) {
      if (row.confirmation?.state !== 'accepted') continue;
      if (row.spent) states.delete(row.spent);
      for (const created of row.created) if (created.state) states.set(created.outpoint, created);
    }
    return [...states.values()];
  }

  function commitment(tx) {
    const data = JSON.parse(tx.serializeToSafeJSON());
    for (const entry of data.inputs) delete entry.signatureScript;
    return createHash('sha256').update(JSON.stringify(data)).digest('hex');
  }

  function signDraft(draft, wallet, badSignature = false) {
    if (commitment(draft.tx) !== draft.fingerprint) fail(409, 'The transaction changed after preview.');
    const inputs = draft.tx.inputs;
    try {
      for (const [i, item] of inputs.entries()) {
        const signature = sdk.createInputSignature(draft.tx, i, wallet.key, sdk.SighashType.All);
        item.signatureScript = draft.program && i === 0
          ? witness(draft.program, badSignature ? '41' + '00'.repeat(64) + '01' : signature) : signature;
      }
      draft.tx.inputs = inputs;
      draft.tx.finalize().free();
      if (draft.tx.id !== draft.record.txid || commitment(draft.tx) !== draft.fingerprint) {
        fail(409, 'The transaction changed during signing.');
      }
      draft.signed = true;
    } finally {
      for (const item of inputs) item.free();
    }
  }

  function viewDraft(draft) {
    return draft ? { id: draft.id, signed: draft.signed, expires: draft.expires, fingerprint: draft.fingerprint, ...draft.record } : null;
  }

  function discard(store) {
    store.draft?.tx.free();
    store.draft = null;
  }

  async function prepare({ rpc, info, signal, wallet, template, body, active, fault }) {
    const owner = publicKey(wallet);
    const action = body.operation;
    const genesis = action === 'genesis';
    let next, program, destination, sequence = 0n;
    if (genesis) {
      if (active.some(row => row.template === template)) fail(409, 'Close the current template instance first.');
      next = stateFor(template, body.value);
      destination = await compile(template, owner, next, signal);
    } else {
      const state = active.find(row => row.template === template && row.outpoint === body.outpoint);
      if (!state) fail(409, 'Select the current live outpoint.');
      if (action === 'increment' && template === 'counter') {
        const delta = integer(body.value, 1, 100);
        if (state.state.count > MAX_COUNT - delta) fail(422, 'The next count exceeds the template range.');
        next = { count: state.state.count + delta + (fault === 'successor' ? 1 : 0) };
        program = await compile(template, owner, state.state, signal, 'increment', [delta]);
        destination = await compile(template, owner, next, signal);
      } else if (action === 'close') {
        sequence = BigInt(state.state.delay ?? 0);
        program = await compile(template, owner, state.state, signal, 'close');
        destination = { address: wallet.address };
      } else fail(400, 'This operation is unavailable for the selected template.');
    }

    const current = genesis ? null : active.find(row => row.outpoint === body.outpoint);
    const assemble = coin => withSponsor(rpc, info, wallet, genesis ? principal : 0n, async sponsor => {
      if (sequence && info.virtualDaaScore < coin.blockDaaScore + sequence) fail(409, 'The relative DAA delay has not elapsed.');
      const inputs = coin ? [{ ...input(coin, witness(program)), sequence }, input(sponsor)] : [input(sponsor)];
      const { estimate } = await rpc.getFeeEstimate();
      const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
      let fee = 0n;
      for (let attempt = 0; attempt < 8; attempt++) {
        signal.throwIfAborted();
        const change = sponsor.amount - (genesis ? principal : 0n) - fee;
        if (change <= 0n) fail(409, 'The selected fee input cannot cover principal and estimated fee.');
        const value = fault === 'amount' ? principal - CARRIER : principal;
        const covenantId = fault === 'covenant' ? 'ab'.repeat(32) : next && current ? current.covenantId : undefined;
        const tx = makeTx(inputs, [output(destination.script ?? destination.address, value, covenantId), output(wallet.address, change)], genesis);
        let keep = false;
        try {
          const mass = sdk.calculateTransactionMass('devnet', tx, 0);
          const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
          if (required > fee) {
            fee = required;
            continue;
          }
          tx.finalize().free();
          const created = [{ outpoint: tx.id + ':0', kas: String(value), address: destination.address,
            script: destination.script, bytes: destination.bytes, templateHash: destination.templateHash,
            covenantId: genesis ? genesisId(tx) : covenantId ?? null, state: next, template,
            genesisOutpoint: genesis ? tx.id + ':0' : current.genesisOutpoint }];
          const record = fundingRecord({ tx, amount: String(value), fee: String(fee), change: String(change) }, {
            action, template, spent: current?.outpoint, feeInput: inputId(sponsor), mass: String(mass), computeBudget: BUDGET,
            sequence: String(sequence), previous: current?.state, created,
            inputs: [...(current ? [{ outpoint: current.outpoint, kas: current.kas }] : []), { outpoint: inputId(sponsor), kas: String(sponsor.amount) }],
            outputs: [...created, { outpoint: tx.id + ':1', address: wallet.address, kas: String(change) }],
          });
          const draft = { tx, program, record, id: randomBytes(16).toString('hex'), fingerprint: commitment(tx),
            expires: Date.now() + draftLifetime, signed: false };
          keep = true;
          return draft;
        } finally {
          if (!keep) tx.free();
        }
      }
      fail(422, 'Fee estimation did not converge.');
    });
    return current ? withProtected(rpc, info, current, coin => {
      if (!coin) fail(409, 'The selected Covenant UTXO is no longer live.');
      return assemble(coin);
    }) : assemble(null);
  }

  async function sweep(rpc, info, signal, wallet, store) {
    return withSponsor(rpc, info, wallet, 0n, async sponsor => {
      const spent = inputId(sponsor);
      if (store.sweeps.some(row => row.spent === spent)) fail(409, 'Reconcile the previous Faucet return first.');
      const result = await sdk.createTransactions({ entries: [sponsor], outputs: [], changeAddress: getFaucet().address,
        priorityFee: 0n, networkId: 'devnet' });
      result.summary.free();
      let built;
      try {
        const [pending] = result.transactions;
        if (result.transactions.length !== 1 || pending.feeAmount > 1_000_000n || pending.feeAmount * 2n >= sponsor.amount) {
          fail(422, 'The SDK could not build an economical Faucet return.');
        }
        pending.sign([wallet.key], true);
        built = { tx: pending.transaction, fee: String(pending.feeAmount), amount: String(pending.aggregateOutputAmount),
          change: String(pending.aggregateOutputAmount) };
      } finally {
        for (const item of result.transactions) item.free();
      }
      return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { spent }));
    });
  }

  return async function run({ action, rpc, info, signal, wallet, body, localRpc }) {
    const store = wallet ? wallet.scaffold ??= { history: [], sweeps: [], rejections: [], draft: null } : null;
    const last = store?.history.at(-1);
    if (last && last.confirmation?.state !== 'accepted') last.confirmation = await acceptance(rpc, signal, last.txid);
    const active = track(store?.history ?? []);
    if (action === 'status') {
      const ledger = wallet ? await accountInfo(rpc, info, wallet.address, 1) : null;
      const checked = await Promise.all(active.map(row => withProtected(rpc, info, row, coin => ({
        ...row, live: Boolean(coin), readyDaa: coin && row.state.delay ? String(coin.blockDaaScore + BigInt(row.state.delay)) : null,
      }))));
      let indexed;
      try { indexed = await indexer(rpc, signal); }
      catch { indexed = { state: 'unavailable', source: 'REST indexer' }; }
      return { node: { version: info.serverVersion, network: info.networkId, synced: info.isSynced, daa: String(info.virtualDaaScore) },
        indexed, ledger, templates, active: checked, history: store?.history ?? [], sweeps: store?.sweeps ?? [], rejections: store?.rejections ?? [],
        owner: wallet ? publicKey(wallet) : null, expires: wallet?.expires, localRpc,
        draft: store?.draft?.expires > Date.now() ? viewDraft(store.draft) : null };
    }

    if (!store) fail(409, 'Generate a development wallet first.');
    if (store.draft && store.draft.expires <= Date.now()) discard(store);
    if (action === 'discard') { discard(store); return { discarded: true }; }
    if (last && last.confirmation?.state !== 'accepted') fail(409, 'Wait for acceptance or reconcile the public TXID.');
    if (action === 'sweep') {
      if (active.length || store.draft) fail(409, 'Close live contracts and discard the current preview before returning funds.');
      return sweep(rpc, info, signal, wallet, store);
    }
    if (action === 'sign' || action === 'submit') {
      const draft = store.draft;
      if (!draft || body.id !== draft.id || body.txid !== draft.record.txid) fail(409, 'Refresh and use the current immutable preview.');
      const previous = active.find(row => row.outpoint === draft.record.spent);
      if (draft.record.spent && !previous) fail(409, 'The preview state is obsolete.');
      if (previous) await withProtected(rpc, info, previous, coin => {
        if (!coin) fail(409, 'The preview input was spent.');
      });
      await withSponsor(rpc, info, wallet, 0n, () => {}, draft.record.feeInput);
      if (action === 'sign') {
        if (!draft.signed) signDraft(draft, wallet);
        return viewDraft(draft);
      }
      if (!draft.signed || commitment(draft.tx) !== draft.fingerprint) fail(409, 'Sign the current preview before submission.');
      store.draft = null;
      return broadcast(rpc, signal, draft, store.history, draft.record);
    }
    const template = body.template;
    if (!Object.hasOwn(templates, template)) fail(400, 'Choose a supported starter template.');
    if (action === 'compile') return { ...await compile(template, publicKey(wallet), stateFor(template, body.value), signal),
      constructor: templates[template].constructor, entrypoints: templates[template].entrypoints };
    const fault = action === 'test' ? body.scenario : null;
    if (action === 'test' && !['signature', 'successor', 'covenant', 'amount'].includes(fault)) fail(400, 'Choose a node rejection test.');
    const requested = fault ? { ...body, operation: 'increment', value: '1' } : body;
    const draft = await prepare({ rpc, info, signal, wallet, template, body: requested, active, fault });
    if (!fault) {
      discard(store);
      store.draft = draft;
      return viewDraft(draft);
    }
    try {
      signDraft(draft, wallet, fault === 'signature');
      await withNode(client => client.submitTransaction({ transaction: draft.tx, allowOrphan: false }));
    } catch (error) {
      if (/Rejected transaction/i.test(String(error))) {
        const state = active.find(row => row.outpoint === draft.record.spent);
        store.rejections.push({ scenario: fault, txid: draft.record.txid, covenantId: state?.covenantId });
        return { state: 'node-rejected', txid: draft.record.txid };
      }
      throw error;
    } finally {
      draft.tx.free();
    }
    store.history.push({ ...draft.record, state: 'submitted' });
    fail(502, 'Unexpected acceptance. Reconcile the transaction.');
  };
}
