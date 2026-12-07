import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const QR_SCRIPT = fileURLToPath(new URL('qr.py', import.meta.url));
const MAX_FEE = 10_000_000n;
const HASH = /^[a-f0-9]{64}$/;
const SAMPLES = ['1', '0.1', '0.01', '0.001', '0.0001', '0.00001', '0.000001', '0.00000001'];
const ROLES = ['merchant', 'customer', 'creator', 'supporter'];

export function paymentStatus(invoice, now = Date.now()) {
  const receipt = invoice.receipt;
  if (!receipt) return now >= invoice.expiresAt ? 'Expired' : 'Unpaid';
  if (!receipt.acceptedAt) return 'Pending';
  if (receipt.acceptedAt >= invoice.expiresAt) return 'Late Payment';
  if (BigInt(receipt.amount) < BigInt(invoice.amount)) return 'Underpaid';
  return receipt.amount === invoice.amount ? 'Paid' : 'Overpaid';
}

function qrCode(request, signal) {
  return new Promise((resolve, reject) => {
    const child = execFile('python3', ['-I', QR_SCRIPT], { signal, maxBuffer: 256_000 },
      (error, svg) => error ? reject(error) : resolve('data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')));
    child.stdin.on('error', reject);
    child.stdin.end(JSON.stringify(request));
  });
}

export function createPaymentSuite({ sdk, RequestError, makeWallet, parseAmount, address, inputId, withUtxos,
  preview, updateDraft, discardDraft, acceptance, rest, getFaucet }) {
  function setup(wallet) {
    if (wallet.payments) return;
    const roles = {};
    try {
      for (const role of ROLES) roles[role] = makeWallet();
      wallet.payments = { roles, invoices: [], payments: [], claims: new Map(), sweeps: [] };
    } catch (error) {
      for (const payer of Object.values(roles)) payer.key.free();
      throw error;
    }
  }

  const publicInvoice = ({ wallet, ...invoice }) => ({ ...invoice, status: paymentStatus(invoice) });

  async function evidence(rpc, signal, txid, index, destination) {
    const confirmation = await acceptance(rpc, signal, txid);
    if (confirmation.state !== 'accepted') return { confirmation };
    const tx = await rest('/transactions/' + txid + '?inputs=false&outputs=true', signal);
    const output = tx.outputs?.find(row => row.index === index);
    if (tx.transaction_id !== txid || !output || output.transaction_id !== txid ||
      output.script_public_key_address !== destination || output.covenant_id ||
      !Number.isSafeInteger(output.amount) || output.amount <= 0 ||
      !Array.isArray(tx.block_hash) || !HASH.test(tx.block_hash[0] ?? '')) {
      throw new RequestError(409, 'The accepted output does not match the destination.');
    }
    const { block } = await rpc.getBlock({ hash: tx.block_hash[0], includeTransactions: true });
    const actual = block.transactions?.find(item => item.verboseData?.transactionId === txid)?.outputs?.[index];
    const key = sdk.payToAddressScript(destination);
    try {
      const encodedScript = key.version.toString(16).padStart(4, '0') + key.script;
      if (!actual || actual.value !== BigInt(output.amount) || actual.covenant ||
        actual.scriptPublicKey !== encodedScript || output.script_public_key !== key.script) {
        throw new RequestError(409, 'REST and wRPC did not agree on the selected output.');
      }
    } finally {
      key.free();
    }
    const acceptedAt = confirmation.acceptedAt;
    if (!Number.isSafeInteger(acceptedAt) || acceptedAt <= 0) throw new RequestError(409, 'Acceptance time is unavailable.');
    return { confirmation, acceptedAt, amount: String(output.amount), outputIndex: index };
  }

  function claim(store, invoice, receipt) {
    const key = receipt.txid + ':' + receipt.outputIndex;
    if (store.claims.has(key) && store.claims.get(key) !== invoice.id) {
      throw new RequestError(409, 'This output was recorded on another invoice.');
    }
    if (invoice.receipt && (invoice.receipt.txid !== receipt.txid ||
      invoice.receipt.outputIndex !== receipt.outputIndex)) {
      throw new RequestError(409, 'This invoice already has a payment attempt.');
    }
    store.claims.set(key, invoice.id);
    invoice.receipt = receipt;
  }

  async function show(store, rpc, signal) {
    if (!store) return { invoices: [], payments: [], samples: SAMPLES };
    await Promise.all(store.payments.filter(row => !row.acceptedAt).slice(0, 6).map(async row => {
      // A pending transaction is never counted as settled. Indexing lag is retried on refresh.
      const result = await evidence(rpc, signal, row.txid, row.outputIndex, row.to);
      if (result.amount !== undefined && result.amount !== row.amount) throw new RequestError(409, 'Unexpected payment amount.');
      Object.assign(row, result);
    }));
    for (const invoice of store.invoices) {
      const row = store.payments.find(item => item.invoiceId === invoice.id && item.txid === invoice.receipt?.txid);
      if (row) claim(store, invoice, { txid: row.txid, outputIndex: row.outputIndex,
        amount: row.amount, acceptedAt: row.acceptedAt, confirmation: row.confirmation });
    }
    const tips = store.payments.filter(row => row.kind === 'tipping' && row.acceptedAt);
    return {
      roles: Object.fromEntries(Object.entries(store.roles).map(([role, wallet]) => [role, wallet.address])),
      invoices: store.invoices.map(publicInvoice), payments: store.payments, sweeps: store.sweeps, samples: SAMPLES,
      creator: { id: store.roles.creator.address, name: 'Kaspa Devnet Creator', description: 'Local tipping demonstration.',
        receivingAddress: store.roles.creator.address, count: tips.length,
        total: String(tips.reduce((total, tip) => total + BigInt(tip.amount), 0n)) },
    };
  }

  function prepareSummary(payer, draft) {
    const tx = payer.draft.pending.transaction;
    const outputs = tx.outputs;
    try {
        // Change may have the same value as payment, so bind the exact script as well.
      const key = sdk.payToAddressScript(draft.to);
      try {
        const paymentIndex = outputs.findIndex(output => {
          const script = output.scriptPublicKey;
          try {
            return output.value === BigInt(draft.amount) && script.version === key.version && script.script === key.script;
          } finally {
            script.free();
          }
        });
        if (paymentIndex < 0) throw new Error('Preview did not contain its payment output.');
        return { ...draft, outputIndex: paymentIndex, outputs: outputs.map((output, index) => ({
          index, amount: String(output.value), to: index === paymentIndex ? draft.to : payer.address,
        })), mass: String(payer.draft.pending.mass), network: 'devnet', from: payer.address };
      } finally {
        key.free();
      }
    } finally {
      for (const output of outputs) output.free();
      tx.free();
    }
  }

  async function sweep(store, rpc, info, signal, payer, role) {
    const destination = getFaucet().address;
    return withUtxos(rpc, info, payer.address, async (entries, rows) => {
      const spendable = entries.filter((_, index) => rows[index].spendable);
      if (!spendable.length) throw new RequestError(409, 'No spendable outputs to return.');
      const prior = store.sweeps.findLast(item => item.role === role);
      if (prior && (await acceptance(rpc, signal, prior.txid)).state !== 'accepted') {
        throw new RequestError(409, 'Wait for the previous return or check its TXID.');
      }
      let built;
      try {
        built = await sdk.createTransactions({ entries: spendable, outputs: [], changeAddress: destination, networkId: 'devnet', priorityFee: 0n });
      } catch {
        throw new RequestError(422, 'The SDK could not combine these outputs economically.');
      }
      built.summary.free();
      try {
        const [pending] = built.transactions;
        if (built.transactions.length !== 1 || pending.feeAmount > MAX_FEE) {
          throw new RequestError(422, 'Return requires one transaction within the fee cap.');
        }
        const tx = pending.transaction;
        const outputs = tx.outputs;
        const expected = sdk.payToAddressScript(destination);
        try {
          if (outputs.length !== 1) throw new Error('Unexpected return output count.');
          const script = outputs[0].scriptPublicKey;
          try {
            if (script.script !== expected.script || script.version !== expected.version) throw new Error('Unexpected return address.');
          } finally {
            script.free();
          }
        } finally {
          expected.free();
          for (const output of outputs) output.free();
          tx.free();
        }
        pending.sign([payer.key], true);
        signal.throwIfAborted();
        const inputs = pending.getUtxoEntries().map(entry => {
          try {
            return inputId(entry);
          } finally {
            entry.free();
          }
        });
        const row = { txid: pending.id, inputs, role, fee: String(pending.feeAmount),
          amount: String(pending.aggregateOutputAmount), state: 'submission-unknown' };
        store.sweeps.push(row);
        try {
          if (await pending.submit(rpc) !== row.txid) throw new Error('Unexpected TXID.');
        } catch {
          throw new RequestError(502, 'Return was not confirmed. Check the recorded TXID before retrying.');
        }
        row.state = 'submitted';
        return row;
      } finally {
        for (const tx of built.transactions) tx.free();
      }
    });
  }

  return async function run({ action, rpc, info, signal, wallet, body, authorizedPayer }) {
    if (action === 'setup') setup(wallet);
    const store = wallet?.payments;
    if (action === 'status' || action === 'setup') return show(store, rpc, signal);
    if (!store) throw new RequestError(409, 'Generate payment participants first.');
    if (action === 'invoice') {
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      if (!description || description.length > 120 || !Number.isInteger(body.seconds) || body.seconds < 1 ||
        body.seconds > 3600 || store.invoices.length >= 20) throw new RequestError(400, 'Enter a description and a 1–3600 second expiry.');
      const amount = String(parseAmount(body.amount));
      const payee = makeWallet();
      try {
        const createdAt = Date.now();
        const id = randomBytes(16).toString('hex');
        const expiresAt = createdAt + body.seconds * 1000;
        const request = { schema: 'kaspa-devnet-invoice-v1', network: 'devnet', currency: 'KAS',
          id, address: payee.address, sompi: amount, expiresAt };
        const invoice = { id, address: payee.address, merchant: store.roles.merchant.address, currency: 'KAS', amount,
          createdAt, expiresAt, description, request, qr: await qrCode(request, signal), wallet: payee };
        store.invoices.push(invoice);
        return publicInvoice(invoice);
      } catch (error) {
        payee.key.free();
        throw error;
      }
    }
    const invoice = store.invoices.find(item => item.id === body.invoiceId);
    if (action === 'verify') {
      if (!invoice || !HASH.test(body.txid ?? '') || !Number.isInteger(body.outputIndex) ||
        body.outputIndex < 0 || body.outputIndex > 65535) throw new RequestError(400, 'Choose an invoice, TXID and output index.');
      const receipt = await evidence(rpc, signal, body.txid, body.outputIndex, invoice.address);
      if (!receipt.acceptedAt) {
        if (invoice.receipt?.txid === body.txid && invoice.receipt.outputIndex === body.outputIndex) {
          const payment = store.payments.find(row => row.txid === body.txid);
          if (payment) Object.assign(payment, { confirmation: receipt.confirmation, acceptedAt: undefined });
          claim(store, invoice, { ...invoice.receipt, confirmation: receipt.confirmation, acceptedAt: undefined });
        }
        return { status: paymentStatus(invoice), confirmation: receipt.confirmation };
      }
      claim(store, invoice, { ...receipt, txid: body.txid });
      return publicInvoice(invoice);
    }
    if (action === 'sweep') {
      const payer = authorizedPayer ?? invoice?.wallet ?? (ROLES.includes(body.role) ? store.roles[body.role] : null);
      if (!payer) throw new RequestError(400, 'Choose a demo wallet or invoice address.');
      return sweep(store, rpc, info, signal, payer, invoice?.id ?? body.role);
    }
    if (action === 'submit') {
      const context = store.active;
      if (!context || context.summary.id !== body.id) throw new RequestError(409, 'Preview a payment first.');
      const { payer, summary, kind, invoice } = context;
      if (invoice?.receipt) throw new RequestError(409, 'This invoice already has a payment attempt.');
      await updateDraft(rpc, info, signal, payer, body.id, false);
      const row = { ...summary, signed: true, txid: payer.draft.pending.id, state: 'submission-unknown',
        kind, invoiceId: invoice?.id };
      // Reserve the attempt before submit to handle ambiguous transport errors.
      store.active = undefined;
      store.payments.push(row);
      if (invoice) claim(store, invoice, { txid: row.txid, amount: row.amount, outputIndex: row.outputIndex });
      try {
        await updateDraft(rpc, info, signal, payer, body.id, true);
        row.state = 'submitted';
        return row;
      } finally {
        discardDraft(payer);
      }
    }
    if (!['payment', 'tipping', 'micropayment'].includes(body.kind)) throw new RequestError(400, 'Choose a payment type.');
    if (body.kind === 'payment' && (!invoice || invoice.receipt)) throw new RequestError(409, 'Choose an invoice without a payment attempt.');
    const payer = body.kind === 'tipping' && body.payer === 'supporter' ? store.roles.supporter : store.roles.customer;
    const destination = body.kind === 'payment' ? invoice.address :
      body.kind === 'micropayment' && body.destination ? address(body.destination) : store.roles.creator.address;
    if (store.active) discardDraft(store.active.payer);
    store.active = undefined;
    const form = { destination, amount: body.amount, input: body.input };
    if (action === 'measure') {
      if (body.kind !== 'micropayment' || !form.input) throw new RequestError(400, 'Choose one funding UTXO for the measurement.');
      const measurements = [];
      for (const amount of SAMPLES) {
        const sompi = String(parseAmount(amount));
        try {
          const draft = await preview(rpc, info, signal, payer, { ...form, amount });
          const summary = prepareSummary(payer, draft);
          measurements.push({ ...summary, kas: amount, sompi, feeRatio: Number(summary.fee) / Number(sompi) * 100,
            sdk: 'built', node: 'not sent', withinFeeCap: BigInt(summary.fee) <= MAX_FEE });
        } catch (error) {
          if (!(error instanceof RequestError) || ![409, 422].includes(error.status)) throw error;
          measurements.push({ kas: amount, sompi, sdk: 'rejected', node: 'not sent', reason: error.message });
        } finally {
          discardDraft(payer);
        }
      }
      return measurements;
    }
    const draft = await preview(rpc, info, signal, payer, form);
    if (BigInt(draft.fee) > MAX_FEE) {
      discardDraft(payer);
      throw new RequestError(422, 'Estimated fee exceeds the 0.1 KAS safety cap.');
    }
    const summary = prepareSummary(payer, draft);
    store.active = { payer, summary, kind: body.kind, invoice: body.kind === 'payment' ? invoice : undefined };
    return summary;
  };
}
