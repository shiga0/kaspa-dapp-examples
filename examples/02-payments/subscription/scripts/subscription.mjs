import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/subscription.sil', import.meta.url), 'utf8');
const PRICE = 2n * CARRIER;
const COUNT = 3;
const DAY = 86_400_000n;

export function createSubscription({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, runPayments }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Subscription' });

  async function setup(context) {
    if (context.wallet.subscription) return;
    await runPayments({ ...context, action: 'setup' });
    const { customer, merchant } = context.wallet.payments.roles;
    const executor = makeWallet();
    try {
      context.wallet.subscription = { roles: { subscriber: customer, provider: merchant, executor, attacker: makeWallet() },
        plans: [], manual: [], contracts: [] };
    } catch (error) {
      executor.key.free();
      throw error;
    }
  }

  async function artifact(store, plan, remaining, signal, route) {
    const result = await compileAsset(compiler, { subscriber: publicKey(store.roles.subscriber),
      provider: publicKey(store.roles.provider), delay: plan.delay, remaining, route }, signal);
    const builder = sdk.ScriptBuilder.fromScript(result.bytecode);
    const script = builder.createPayToScriptHashScript();
    const address = sdk.addressFromScriptPublicKey(script, 'devnet');
    try {
      return { address: address.toString(), bytes: result.bytecode.length / 2, script: { version: script.version, script: script.script },
        call: route ? builder.encodePayToScriptHashSignatureScript(result.call) : undefined };
    } finally {
      address.free();
      script.free();
      builder.free();
    }
  }

  async function build(rpc, { payer, sponsor, prior, route, current, next, successor, destination, principal, covenantId, delay, fault }) {
    const funding = input(sponsor);
    const witness = prior ? { ...input(prior, current.call), sequence: route === 'cancel' || fault === 'early' ? 0n : BigInt(delay) } : null;
    const inputs = prior ? [witness, funding] : [funding];
    const sponsorCost = prior || !next ? 0n : principal;
    const { estimate } = await rpc.getFeeEstimate();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let i = 0; i < 8; i++) {
      const change = sponsor.amount - sponsorCost - fee;
      if (change <= 0n) throw new RequestError(409, 'The funding input does not cover the operation.');
      const outputs = [];
      if (next) outputs.push(output(next.script, successor, covenantId));
      if (destination) outputs.push(output(destination, principal));
      outputs.push(output(payer.address, change));
      const tx = makeTx(inputs, outputs, Boolean(next && !prior));
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
        if (required > 10_000_000n) throw new RequestError(422, 'Fee exceeds the demo limit.');
        if (required > fee) {
          fee = required;
          continue;
        }
        const sponsorSig = sdk.createInputSignature(tx, inputs.length - 1, payer.key, sdk.SighashType.All);
        const signedFunding = { ...funding, signatureScript: sponsorSig };
        if (route === 'cancel') {
          if (!current.call.includes(PLACEHOLDER)) throw new Error('Unexpected cancellation ABI.');
          const sig = sdk.createInputSignature(tx, 0, payer.key, sdk.SighashType.All);
          witness.signatureScript = current.call.replace(PLACEHOLDER, sig);
        }
        tx.inputs = prior ? [witness, signedFunding] : [signedFunding];
        tx.finalize().free();
        keep = true;
        return { tx, fee: String(fee), mass: String(mass), change: String(change), amount: String(principal),
          sequence: String(witness?.sequence ?? 0n) };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Fee estimation did not converge.');
  }

  async function resolveRace({ rpc, signal }, contract) {
    for (const row of contract.uncertain ?? []) {
      const confirmed = await acceptance(rpc, signal, row.txid);
      if (confirmed.state === 'accepted') {
        row.confirmation = confirmed;
        contract.history.push(row);
        delete contract.uncertain;
        break;
      }
    }
  }

  async function current(context, contract) {
    const { rpc, info, signal } = context;
    await resolveRace(context, contract);
    if (contract.uncertain) return null;
    const latest = contract.history.at(-1);
    latest.confirmation = await acceptance(rpc, signal, latest.txid);
    if (latest.confirmation.state !== 'accepted' || !latest.kas) return null;
    return withProtected(rpc, info, latest, (_, row) => row ? {
      ...latest, nextDaa: String(BigInt(row.blockDaaScore) + BigInt(contract.delay)),
    } : null);
  }

  async function show(context, store) {
    if (!store) return { plans: [], manual: [], contracts: [], source };
    const payment = await runPayments({ ...context, action: 'status' });
    const manual = store.manual.map(item => {
      const invoices = item.invoices.map(id => payment.invoices.find(row => row.id === id));
      const paid = invoices.filter(row => row?.status === 'Paid');
      const remaining = Math.max(0, item.total - paid.length * (item.mode === 'prepaid' ? item.total : 1));
      const paidThrough = paid.reduce((until, row) => {
        const accepted = BigInt(row.receipt.acceptedAt);
        return (until > accepted ? until : accepted) + DAY * BigInt(item.mode === 'prepaid' ? item.total : 1);
      }, 0n);
      return { ...item, invoices, remaining, paidThrough: Number(paidThrough),
        status: item.cancelled ? 'Cancelled' : remaining ? 'Active' : 'Completed' };
    });
    const contracts = await Promise.all(store.contracts.map(async contract => ({
      ...contract, current: await current(context, contract),
    })));
    return { manual, contracts, plans: store.plans, roles: Object.fromEntries(Object.entries(store.roles).map(([name, role]) =>
      [name, { address: role.address, key: publicKey(role) }])), daa: String(context.info.virtualDaaScore), source };
  }

  async function recordOperation(context, store, contract, live, operation, fault, sponsorRole) {
    const { rpc, info, signal } = context;
    const payer = store.roles[sponsorRole];
    const route = operation === 'cancel' ? 'cancel' : live.remaining === 1 ? 'complete' : 'advance';
    const remaining = route === 'advance' ? live.remaining - 1 : 0;
    const next = remaining ? await artifact(store, contract, fault === 'state' ? live.remaining : remaining, signal) : null;
    const previous = await artifact(store, contract, live.remaining, signal, route);
    const destination = route === 'cancel' ? store.roles.subscriber.address : store.roles.provider.address;
    const principal = route === 'cancel' ? BigInt(live.kas) : PRICE;
    const successor = BigInt(remaining) * PRICE;
    return withProtected(rpc, info, live, prior => {
      if (!prior) throw new RequestError(409, 'Refresh the current subscription input.');
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const built = await build(rpc, { payer, sponsor, prior, route, current: previous, next, successor,
          destination: fault === 'destination' ? store.roles.attacker.address : destination,
          principal: principal + (fault === 'amount' ? 1n : 0n), covenantId: fault === 'id' ? '11'.repeat(32) : live.covenantId,
          delay: contract.delay, fault });
        const row = fundingRecord(built, { operation, remaining, status: route === 'cancel' ? 'Cancelled' : remaining ? 'Active' : 'Completed',
          address: next?.address, script: next?.script, scriptBytes: previous.bytes, kas: next ? String(successor) : undefined,
          paid: String(principal), destination, payoutIndex: next ? 1 : 0, spent: live.outpoint, feeInput: inputId(sponsor),
          covenantId: live.covenantId, mass: built.mass, sequence: built.sequence, locktime: '0', subscriptionId: contract.id });
        return { built, row };
      });
    });
  }

  async function trySubmit(client, { built, row }) {
    try {
      const response = await client.submitTransaction({ transaction: built.tx, allowOrphan: false });
      if (response.transactionId !== row.txid) throw new Error('Unexpected TXID.');
      return { state: 'submitted', txid: row.txid };
    } catch (error) {
      if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: row.txid };
      throw error;
    }
  }

  return async function run(context) {
    const { action, rpc, info, signal, wallet, body } = context;
    if (action === 'setup') await setup(context);
    const store = wallet?.subscription;
    if (action === 'setup' || action === 'status') return show(context, store);
    if (!store) throw new RequestError(409, 'Generate participants first.');
    if (action === 'plan') {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const delay = body.delay;
      if (!name || name.length > 100 || !Number.isInteger(delay) || delay < 20 || delay > 10000 || store.plans.length >= 8) {
        throw new RequestError(400, 'Enter a name and an interval of 20–10,000 DAA units.');
      }
      const plan = { id: randomBytes(12).toString('hex'), name, delay, total: COUNT, amount: String(PRICE) };
      store.plans.push(plan);
      return plan;
    }
    if (action === 'sweep') {
      if (body.invoiceId) {
        if (!store.manual.some(item => item.invoices.includes(body.invoiceId))) throw new RequestError(400, 'Choose a subscription invoice.');
        return runPayments({ ...context, action: 'sweep' });
      }
      if (!Object.hasOwn(store.roles, body.role)) throw new RequestError(400, 'Choose a role.');
      const aliases = { subscriber: 'customer', provider: 'merchant' };
      return runPayments({ ...context, action: 'sweep', authorizedPayer: store.roles[body.role],
        body: { role: aliases[body.role] ?? body.role } });
    }
    const plan = store.plans.find(item => item.id === body.planId);
    if (action === 'subscribe') {
      if (!plan || !['manual', 'prepaid'].includes(body.mode) || store.manual.length >= 8) {
        throw new RequestError(400, 'Choose a plan and billing mode.');
      }
      const item = { id: randomBytes(12).toString('hex'), planId: plan.id, mode: body.mode, total: COUNT, invoices: [] };
      store.manual.push(item);
      return item;
    }
    if (['invoice', 'preview', 'submit', 'stop'].includes(action)) {
      const item = (await show(context, store)).manual.find(item => item.id === body.id);
      if (!item || item.status !== 'Active') throw new RequestError(409, 'Choose an active manual or prepaid subscription.');
      const entry = store.manual.find(item => item.id === body.id);
      if (action === 'stop') {
        entry.cancelled = true;
        return { status: 'Cancelled' };
      }
      const last = item.invoices.at(-1);
      if (action === 'invoice') {
        if (last && last.status !== 'Paid') throw new RequestError(409, 'The current period already has an invoice.');
        const plan = store.plans.find(plan => plan.id === item.planId);
        const created = await runPayments({ ...context, action: 'invoice', body: {
          description: plan.name, amount: item.mode === 'prepaid' ? '6' : '2', seconds: 3600,
        } });
        entry.invoices.push(created.id);
        return created;
      }
      if (!last || last.receipt) throw new RequestError(409, 'Generate an unpaid invoice first.');
      if (action === 'preview') {
        const draft = await runPayments({ ...context, action: 'preview', body: { kind: 'payment',
          invoiceId: last.id, amount: item.mode === 'prepaid' ? '6' : '2' } });
        entry.draftId = draft.id;
        return draft;
      }
      if (entry.draftId !== body.draftId) throw new RequestError(409, 'Preview this subscription first.');
      return runPayments({ ...context, action: 'submit', body: { id: body.draftId } });
    }
    if (action === 'deposit') {
      if (!plan || store.contracts.length >= 8) throw new RequestError(400, 'Choose a plan.');
      const payer = store.roles.subscriber;
      const next = await artifact(store, plan, COUNT, signal);
      return withFunds(rpc, info, payer, PRICE * BigInt(COUNT), async sponsor => {
        const locked = PRICE * BigInt(COUNT);
        const built = await build(rpc, { payer, sponsor, next, successor: locked, principal: locked });
        const contract = { id: built.tx.id + ':0', planId: plan.id, delay: plan.delay, history: [] };
        const row = fundingRecord(built, { operation: 'deposit', remaining: COUNT, status: 'Active', address: next.address,
          script: next.script, scriptBytes: next.bytes, kas: String(locked), covenantId: genesisId(built.tx),
          feeInput: inputId(sponsor), mass: built.mass, sequence: '0', locktime: '0', subscriptionId: contract.id });
        store.contracts.push(contract);
        try {
          return await broadcast(rpc, signal, built, contract.history, row);
        } finally {
          if (!contract.history.length) store.contracts.pop();
        }
      });
    }
    const contract = store.contracts.find(item => item.id === body.id);
    const live = contract && await current(context, contract);
    if (contract?.uncertain) throw new RequestError(409, 'Resolve the earlier submission before using this UTXO.');
    if (!live || live.outpoint !== body.outpoint) throw new RequestError(409, 'Select the current live outpoint.');
    const operation = action === 'cancel' || (action === 'test' && body.scenario === 'thirdparty') ? 'cancel' : 'pay';
    if (operation === 'pay' && action !== 'test' && BigInt(info.virtualDaaScore) < BigInt(live.nextDaa)) {
      throw new RequestError(409, 'The payment interval has not elapsed.');
    }
    if (action === 'race' || action === 'racecancel') {
      const candidates = await Promise.allSettled([
        recordOperation(context, store, contract, live, 'pay', null, 'executor'),
        recordOperation(context, store, contract, live, action === 'racecancel' ? 'cancel' : 'pay', null,
          action === 'racecancel' ? 'subscriber' : 'provider'),
      ]);
      try {
        const failed = candidates.find(item => item.status === 'rejected');
        if (failed) throw failed.reason;
        const drafts = candidates.map(item => item.value);
        contract.uncertain = drafts.map(item => item.row);
        const results = await Promise.allSettled(drafts.map(item => withNode(client => trySubmit(client, item))));
        const outcomes = results.map((result, index) => result.status === 'fulfilled' ? result.value :
          { state: 'submission-unknown', txid: drafts[index].row.txid });
        const winner = outcomes.findIndex(item => item.state === 'submitted');
        if (winner >= 0 && outcomes.every(item => item.state !== 'submission-unknown')) {
          drafts[winner].row.state = 'submitted';
          contract.history.push(drafts[winner].row);
          delete contract.uncertain;
        } else if (outcomes.every(item => item.state === 'node-rejected')) {
          delete contract.uncertain;
        }
        return { outcomes, row: winner >= 0 ? drafts[winner].row : null };
      } finally {
        for (const item of candidates) if (item.status === 'fulfilled') item.value.built.tx.free();
      }
    }
    const fault = action === 'test' ? body.scenario : null;
    if (action === 'test' && !['early', 'destination', 'amount', 'id', 'state', 'thirdparty'].includes(fault)) {
      throw new RequestError(400, 'Choose a negative test.');
    }
    if (fault === 'early' && BigInt(info.virtualDaaScore) + 5n >= BigInt(live.nextDaa)) {
      throw new RequestError(409, 'Use a fresh subscription with at least six DAA units left.');
    }
    if (['state', 'id'].includes(fault) && live.remaining === 1) throw new RequestError(409, 'Select a non-final state.');
    const payer = fault === 'thirdparty' ? 'attacker' : operation === 'cancel' ? 'subscriber' :
      body.executor === 'provider' ? 'provider' : 'executor';
    const draft = await recordOperation(context, store, contract, live, operation, fault, payer);
    if (!fault) return broadcast(rpc, signal, draft.built, contract.history, draft.row);
    try {
      const result = await trySubmit(rpc, draft);
      if (result.state === 'node-rejected') return result;
      contract.history.push(draft.row);
      throw new RequestError(502, 'The invalid test was submitted. Check its transaction ID.');
    } finally {
      draft.built.tx.free();
    }
  };
}
