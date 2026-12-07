import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';
import { MAX_OBSERVED, MAX_PRICE, MAX_ROUND, PUBLISHERS, SCALE, priceMessage, verifyReport, verifyReports } from './messages.mjs';

const defaultCompiler = fileURLToPath(new URL('compile.py', import.meta.url));
const defaultSource = Object.fromEntries(['feed', 'consumer'].map(name =>
  [name, readFileSync(new URL('../contracts/' + name + '.sil', import.meta.url), 'utf8')]));
const SECOND = '41' + Buffer.from(Array.from({ length: 64 }, (_, i) => i + 65)).toString('hex') + '01';
const now = () => Math.floor(Date.now() / 1000);

export function createOracle({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode },
  { compiler = defaultCompiler, source = defaultSource, slot = 'oracle' } = {}) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Oracle' });

  function integer(value, max) {
    if (typeof value !== 'string' || !/^[1-9]\d{0,12}$/.test(value) || Number(value) > max) {
      throw new RequestError(400, 'Enter a positive integer within range.');
    }
    return Number(value);
  }

  function generate(wallet) {
    if (wallet[slot]) return;
    const roles = {};
    try {
      for (const role of [...PUBLISHERS, 'consumer', 'attacker']) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries(roles).map(([role, participant]) => [role, publicKey(participant)]));
      const publisherKeys = PUBLISHERS.map(role => {
        const key = roles[role].key.toPublicKey();
        try { return key.toString(); } finally { key.free(); }
      });
      if (new Set([...Object.values(keys), publicKey(wallet)]).size !== 6) throw new Error('Oracle keys must be distinct.');
      wallet[slot] = { roles, keys, publisherKeys, identity: randomBytes(32).toString('hex'),
        recovery: publicKey(wallet), history: [], sweeps: [], reports: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  async function compile(store, signal, name, details, route, args, signatures) {
    const parameters = name === 'feed'
      ? { keys: [...PUBLISHERS.map(role => store.keys[role]), store.recovery],
        state: [details.price, details.round, details.observed] }
      : { ...details, beneficiary: store.keys.consumer, recovery: store.recovery };
    const compiled = await compileAsset(compiler, {
      contract: name, ...parameters, identity: store.identity, route, args, signatures,
    }, signal);
    const builder = sdk.ScriptBuilder.fromScript(compiled.bytecode);
    const script = builder.createPayToScriptHashScript();
    const address = sdk.addressFromScriptPublicKey(script, 'devnet');
    try {
      return { name, ...details, ...compiled, address: address.toString(),
        script: { version: script.version, script: script.script } };
    } finally {
      address.free();
      script.free();
      builder.free();
    }
  }

  function witness(program, signatures = []) {
    let call = program.call;
    for (const [i, signature] of signatures.entries()) {
      const marker = i ? SECOND : PLACEHOLDER;
      if (call.indexOf(marker) < 0 || call.indexOf(marker) !== call.lastIndexOf(marker)) throw new Error('Unexpected Oracle ABI.');
      call = call.replace(marker, signature);
    }
    const builder = sdk.ScriptBuilder.fromScript(program.bytecode);
    try { return builder.encodePayToScriptHashSignatureScript(call); } finally { builder.free(); }
  }

  function withEntries(rpc, info, records, callback, found = []) {
    if (!records.length) return callback(found);
    return withProtected(rpc, info, records[0], entry => {
      if (!entry) throw new RequestError(409, 'A required Oracle UTXO has already been consumed.');
      return withEntries(rpc, info, records.slice(1), callback, [...found, entry]);
    });
  }

  async function build(rpc, signal, payer, sponsor, coins, programs, signers, outputs, genesis = false, sweep) {
    const inputs = [...coins.map((entry, i) => input(entry, witness(programs[i]))), input(sponsor)];
    const delta = outputs.reduce((acc, item) => acc + item.value, 0n) - coins.reduce((acc, item) => acc + item.amount, 0n);
    const { estimate } = await rpc.getFeeEstimate();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      signal.throwIfAborted();
      const change = sponsor.amount - delta - fee;
      if (change <= 0n) throw new RequestError(409, 'The KAS sponsor cannot cover the amount and fee.');
      const tx = makeTx(inputs, [...outputs.map(item => output(item.script ?? item.address, item.value, item.covenantId)),
        output(sweep ?? payer.address, change)], genesis);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        tx.inputs = inputs.map((item, index) => {
          const sign = key => sdk.createInputSignature(tx, index, key, sdk.SighashType.All);
          const script = programs[index] ? witness(programs[index], signers[index].map(role => sign(role.key))) : sign(payer.key);
          return { ...item, signatureScript: script };
        });
        tx.finalize().free();
        keep = true;
        return { tx, fee: String(fee), mass: String(mass), amount: String(outputs[0]?.value ?? change),
          change: String(change), inputs: inputs.length, outputs: outputs.length + 1 };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Oracle fee estimation did not converge.');
  }

  function active(history) {
    const live = new Map();
    for (const row of history) {
      if (row.confirmation?.state !== 'accepted') continue;
      for (const point of row.spent) live.delete(point);
      for (const item of row.created) if (item.name) live.set(item.outpoint, item);
    }
    return [...live.values()];
  }

  async function refresh(rpc, signal, store) {
    const last = store?.history.at(-1);
    if (last) last.confirmation = await acceptance(rpc, signal, last.txid, true);
  }

  async function show(rpc, info, signal, wallet) {
    const store = wallet?.[slot];
    await refresh(rpc, signal, store);
    const visible = await Promise.all(active(store?.history ?? []).map(row =>
      withProtected(rpc, info, row, entry => entry ? row : null)));
    return { source, identity: store?.identity, scale: SCALE, pair: 'KAS/USD', publisherKeys: store?.publisherKeys,
      roles: store ? Object.fromEntries(Object.entries({ aggregator: wallet, ...store.roles }).map(([role, item]) =>
        [role, item.address])) : null, reports: store?.reports ?? [], median: store?.median,
      feed: visible.find(row => row?.name === 'feed'), payments: visible.filter(row => row?.name === 'consumer'),
      history: store?.history ?? [], uncertain: store?.uncertain ?? [], sweeps: store?.sweeps ?? [] };
  }

  function report(store, body) {
    const role = body.role;
    if (!PUBLISHERS.includes(role)) throw new RequestError(400, 'Choose a registered publisher.');
    const data = { oracle: store.identity, publisher: store.publisherKeys[PUBLISHERS.indexOf(role)],
      network: 'devnet', pair: 'KAS/USD', scale: SCALE, price: integer(body.price, MAX_PRICE),
      round: integer(body.round, MAX_ROUND), observed: body.observed === undefined ? now() : integer(body.observed, MAX_OBSERVED) };
    return { role, ...data, message: priceMessage(data) };
  }

  function describe(built, records, sponsor, outputs, action, ids) {
    return fundingRecord(built, { action, spent: records.map(row => row.outpoint), feeInput: inputId(sponsor),
      mass: built.mass, inputCount: built.inputs, outputCount: built.outputs,
      scriptBytes: records.map(row => row.scriptBytes), submittedAt: Date.now(),
      created: outputs.map(({ bytecode, call, value, ...item }, i) => ({
        ...item, outpoint: built.tx.id + ':' + i, kas: String(value), covenantId: ids[i] ?? item.covenantId ?? null,
        ...(bytecode ? { scriptBytes: bytecode.length / 2 } : {}),
      })) });
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    if (['generate', 'status'].includes(action)) return show(rpc, info, signal, wallet);
    const store = wallet[slot];
    if (!store) throw new RequestError(409, 'Generate Oracle participants first.');
    if (action === 'message' || action === 'sign') {
      const data = report(store, body);
      if (action === 'message') return data;
      const signed = { ...data, signature: sdk.signMessage({ message: data.message, privateKey: store.roles[data.role].key }) };
      store.reports = [...store.reports.filter(row => row.role !== data.role), signed];
      store.median = null;
      return signed;
    }
    if (action === 'aggregate' || action === 'verifymessage') {
      const round = integer(body.round, MAX_ROUND);
      try {
        const expected = { oracle: store.identity, keys: store.publisherKeys, round, now: now() };
        if (action === 'verifymessage') return { verified: true, price: verifyReport(sdk, body.report, expected), round };
        store.median = verifyReports(sdk, body.reports ?? store.reports, expected);
      } catch (error) {
        throw new RequestError(400, error.message);
      }
      return { median: store.median, round, count: 3 };
    }
    if (action === 'sweep') {
      const payer = body.role === 'aggregator' ? wallet : store.roles[body.role];
      if (!payer || !Object.hasOwn(store.roles, body.role) && body.role !== 'aggregator') {
        throw new RequestError(400, 'Choose a development wallet.');
      }
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const spent = inputId(sponsor);
        if (store.sweeps.some(row => row.spent === spent)) throw new RequestError(409, 'An earlier return used this input.');
        const destination = getFaucet().address;
        let built;
        try {
          built = await build(rpc, signal, payer, sponsor, [], [], [], [], false, destination);
        } catch (error) {
          if (!(error instanceof RequestError) || ![409, 422].includes(error.status)) throw error;
          const result = await sdk.createTransactions({ entries: [sponsor], outputs: [], changeAddress: destination,
            priorityFee: 0n, networkId: 'devnet' });
          result.summary.free();
          try {
            const [pending] = result.transactions;
            if (result.transactions.length !== 1 || pending.feeAmount > 1_000_000n || pending.feeAmount * 2n >= sponsor.amount) {
              throw new RequestError(422, 'The SDK could not build an economical return.');
            }
            pending.sign([payer.key], true);
            built = { tx: pending.transaction, fee: String(pending.feeAmount), mass: String(pending.mass),
              amount: String(pending.aggregateOutputAmount), change: String(pending.aggregateOutputAmount) };
          } finally {
            for (const pending of result.transactions) pending.free();
          }
        }
        return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { spent, role: body.role, mass: built.mass }));
      });
    }

    if (store.uncertain?.length) {
      for (const record of store.uncertain) {
        const confirmation = await acceptance(rpc, signal, record.txid, true);
        if (confirmation.state === 'accepted') {
          store.history.push({ ...record, confirmation, state: 'submitted' });
          store.uncertain = null;
          break;
        }
      }
      if (store.uncertain?.length) throw new RequestError(409, 'Race submission is unresolved. Check the public transaction IDs.');
    }
    await refresh(rpc, signal, store);
    if (store.history.at(-1) && store.history.at(-1).confirmation?.state !== 'accepted') {
      throw new RequestError(409, 'Wait for the last Oracle transaction to be accepted.');
    }
    const live = active(store.history);
    const feed = live.find(row => row.name === 'feed');
    const payment = live.find(row => row.name === 'consumer' && row.outpoint === body.payment);
    if (action === 'race') {
      const drafts = await Promise.allSettled(['a', 'b'].map((sponsor, index) =>
        run({ action: 'prepare', rpc, info, signal, wallet,
          body: { ...body, price: String(integer(body.price, MAX_PRICE - 1) + index), sponsor } })));
      try {
        const failed = drafts.find(draft => draft.status === 'rejected');
        if (failed) throw failed.reason;
        const results = await Promise.all(drafts.map(async ({ value: { built, record } }) => {
          try {
            const result = await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
            if (result.transactionId !== record.txid) throw new Error('Unexpected transaction ID.');
            return { state: 'submitted', record };
          } catch (error) {
            return { state: /Rejected transaction/i.test(String(error)) ? 'node-rejected' : 'submission-unknown', record };
          }
        }));
        const submitted = results.find(row => row.state === 'submitted');
        const uncertain = results.filter(row => row.state === 'submission-unknown');
        if (submitted) store.history.push({ ...submitted.record, state: 'submitted' });
        else if (uncertain.length) store.uncertain = uncertain.map(row => row.record);
        return results;
      } finally {
        for (const draft of drafts) if (draft.status === 'fulfilled') draft.value.built.tx.free();
      }
    }
    const records = [];
    const programs = [];
    const signers = [];
    const outputs = [];
    const contractOut = (program, covenantId) => ({ ...program, covenantId, value: CARRIER });
    const plain = address => ({ address, value: CARRIER });
    const addInput = (record, program, keys = []) => {
      records.push(record);
      programs.push(program);
      signers.push(keys);
    };
    const fault = action === 'test' ? body.scenario : null;
    const plan = action === 'test' ? (['rollback', 'price', 'principal', 'duplicate', 'signature', 'id'].includes(fault)
      ? 'publish' : 'pay') : action === 'prepare' ? 'publish' : action;
    if (action === 'test' && !['rollback', 'price', 'principal', 'duplicate', 'signature', 'id',
      'condition', 'recipient', 'amount', 'genesis'].includes(fault)) throw new RequestError(400, 'Choose an Oracle rejection test.');
    const requireFeed = () => {
      if (!feed || body.outpoint !== feed.outpoint) throw new RequestError(409, 'Refresh and choose the current Oracle outpoint.');
    };
    const requirePayment = () => {
      if (!payment) throw new RequestError(409, 'Choose an active Consumer payment.');
    };

    if (plan === 'initialize' || plan === 'clone') {
      if (plan === 'initialize' && store.history.some(row => row.action === 'initialize')) {
        throw new RequestError(409, 'This session already initialized an Oracle.');
      }
      if (plan === 'clone') requireFeed();
      const state = plan === 'clone' ? feed : { price: integer(body.price, MAX_PRICE), round: 1, observed: now() };
      outputs.push(contractOut(await compile(store, signal, 'feed',
        { price: state.price, round: state.round, observed: state.observed })));
    } else if (plan === 'publish') {
      requireFeed();
      const selected = body.approvals;
      if (!Array.isArray(selected) || selected.length !== 2 || selected.some(role => !PUBLISHERS.includes(role)) ||
          new Set(selected).size !== 2) throw new RequestError(400, 'Select two distinct publisher approvals.');
      const roles = [...selected].sort();
      const price = fault === 'price' ? 0 : integer(body.price, MAX_PRICE);
      const round = fault === 'rollback' ? feed.round : feed.round + 1;
      if (round > MAX_ROUND) throw new RequestError(409, 'Oracle round limit reached.');
      const observed = Math.max(now(), feed.observed + 1);
      const next = await compile(store, signal, 'feed', { price, round, observed });
      const [first, second] = roles.map(role => PUBLISHERS.indexOf(role));
      const current = await compile(store, signal, 'feed', feed, 'publish',
        [price, round, observed, first, fault === 'duplicate' ? first : second], 2);
      addInput(feed, current, [store.roles[roles[0]], store.roles[fault === 'signature' ? 'attacker' : roles[1]]]);
      const out = contractOut(next, fault === 'id' ? 'ab'.repeat(32) : feed.covenantId);
      if (fault === 'principal') out.value -= 1n;
      outputs.push(out);
    } else if (plan === 'lock') {
      requireFeed();
      const threshold = integer(body.threshold, MAX_PRICE);
      const minimumRound = integer(body.minimumRound, MAX_ROUND);
      outputs.push(contractOut(await compile(store, signal, 'consumer', {
        id: feed.covenantId, template: feed.template, span: feed.span, threshold, minimumRound,
      })));
    } else if (plan === 'pay') {
      requireFeed();
      requirePayment();
      if (!fault && (feed.price > payment.threshold || feed.round < payment.minimumRound)) {
        throw new RequestError(409, 'The current Oracle round does not satisfy this payment.');
      }
      if (fault === 'condition' && feed.price <= payment.threshold && feed.round >= payment.minimumRound) {
        throw new RequestError(400, 'Choose a payment with an unsatisfied price or round.');
      }
      if (fault && fault !== 'condition' && (feed.price > payment.threshold || feed.round < payment.minimumRound)) {
        throw new RequestError(400, 'Choose a payment whose price and round are satisfied before testing other faults.');
      }
      const actual = fault === 'genesis' ? live.find(row => row.name === 'clone' && row.outpoint === body.clone) : feed;
      if (!actual) throw new RequestError(409, 'Choose a same-template test genesis.');
      addInput(actual, await compile(store, signal, 'feed', actual, 'attest'));
      addInput(payment, await compile(store, signal, 'consumer', payment, 'pay'));
      outputs.push(contractOut(await compile(store, signal, 'feed', actual), actual.covenantId),
        plain(fault === 'recipient' ? store.roles.attacker.address : store.roles.consumer.address));
      if (fault === 'amount') outputs[1].value -= 1n;
    } else if (plan === 'close' || plan === 'closeclone') {
      const actual = plan === 'closeclone' ? live.find(row => row.name === 'clone' && row.outpoint === body.clone) : feed;
      if (plan === 'close') requireFeed();
      if (!actual) throw new RequestError(409, 'Choose a live feed.');
      addInput(actual, await compile(store, signal, 'feed', actual, 'close', [], 1), [wallet]);
      outputs.push(plain(wallet.address));
    } else if (plan === 'refund') {
      requirePayment();
      addInput(payment, await compile(store, signal, 'consumer', payment, 'refund', [], 1), [wallet]);
      outputs.push(plain(wallet.address));
    } else {
      throw new RequestError(404, 'Unknown Oracle action.');
    }

    const genesis = ['initialize', 'clone'].includes(plan);
    if (plan === 'clone') outputs[0].name = 'clone';
    const payer = action === 'prepare' ? store.roles[body.sponsor] : wallet;
    return withEntries(rpc, info, records, coins => withFunds(rpc, info, payer, records.length ? 0n : CARRIER, async sponsor => {
      const built = await build(rpc, signal, payer, sponsor, coins, programs, signers, outputs, genesis);
      const record = describe(built, records, sponsor, outputs, action === 'prepare' ? 'publish' : action,
        genesis ? [genesisId(built.tx)] : []);
      if (action === 'prepare') return { built, record };
      if (!fault) return broadcast(rpc, signal, built, store.history, record);
      try {
        const submit = rpc => rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
        await withNode(submit);
      } catch (error) {
        if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: record.txid,
          reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
        throw error;
      } finally {
        built.tx.free();
      }
      throw new RequestError(502, 'Unexpected acceptance of an invalid Oracle transaction.');
    }));
  };
}
