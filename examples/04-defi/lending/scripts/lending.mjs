import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const oracleCompiler = fileURLToPath(new URL('../../oracle/scripts/compile.py', import.meta.url));
const source = Object.fromEntries(['token', 'loan'].map(name =>
  [name, readFileSync(new URL('../contracts/' + name + '.sil', import.meta.url), 'utf8')]));
const EMPTY = '00'.repeat(32);
const MAX_COLLATERAL = 100n * CARRIER;
const ROLES = ['lender', 'borrower', 'liquidator', 'executor'];

export function loanValuation(collateralSompi, debtUnits, price) {
  const value = BigInt(collateralSompi) * BigInt(price);
  const debt = BigInt(debtUnits) * 100_000_000_000_000n;
  return { collateralValueScaled: String(value), collateralRatioBps: String(value * 10000n / debt),
    ltvBps: value ? String(debt * 10000n / value) : null,
    eligible: price > 0 && price <= 100_000_000 && value >= debt * 125n / 100n };
}

export function createLending({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode, runOracle }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Lending' });

  function number(value, max) {
    if (typeof value !== 'string' || !/^(0|[1-9]\d{0,11})$/.test(value) || BigInt(value) > BigInt(max)) {
      throw new RequestError(400, 'Enter a non-negative integer within range.');
    }
    return Number(value);
  }

  function generate(wallet) {
    if (wallet.lending) return;
    const roles = {};
    try {
      for (const role of ROLES) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ issuer: wallet, ...roles }).map(([role, participant]) => [role, publicKey(participant)]));
      if (new Set(Object.values(keys)).size !== 5) throw new Error('Lending role keys must be distinct.');
      wallet.lending = { roles, keys, history: [], sweeps: [], offers: [] };
    } catch (error) {
      for (const participant of Object.values(roles)) participant.key.free();
      throw error;
    }
  }

  async function compile(contract, details, signal, route, args = [], signed = true) {
    const compiled = await compileAsset(compiler, { ...details, contract, route, args, signed }, signal);
    const builder = sdk.ScriptBuilder.fromScript(compiled.bytecode);
    const script = builder.createPayToScriptHashScript();
    const address = sdk.addressFromScriptPublicKey(script, 'devnet');
    try {
      return { ...details, ...compiled, name: contract, script: { version: script.version, script: script.script },
        address: address.toString() };
    } finally {
      address.free();
      script.free();
      builder.free();
    }
  }

  function witness(program, signature) {
    const call = program.call;
    const index = call.indexOf(PLACEHOLDER);
    if (signature && (index < 0 || index !== call.lastIndexOf(PLACEHOLDER))) throw new Error('Unexpected Lending ABI.');
    const builder = sdk.ScriptBuilder.fromScript(program.bytecode);
    try {
      return builder.encodePayToScriptHashSignatureScript(signature ? call.replace(PLACEHOLDER, signature) : call);
    } finally {
      builder.free();
    }
  }

  function active(history) {
    const live = new Map();
    for (const row of history) {
      if (row.confirmation?.state !== 'accepted') continue;
      for (const point of row.spent) live.delete(point);
      for (const item of row.created) if (item.name && item.name !== 'feed') live.set(item.outpoint, item);
    }
    return [...live.values()];
  }

  async function refresh(rpc, signal, store) {
    const row = store?.history.at(-1);
    if (row) row.confirmation = await acceptance(rpc, signal, row.txid, true);
  }

  function withEntries(rpc, info, records, callback, entries = []) {
    if (!records.length) return callback(entries);
    return withProtected(rpc, info, records[0], entry => {
      if (!entry) throw new RequestError(409, 'A selected UTXO is no longer available.');
      return withEntries(rpc, info, records.slice(1), callback, [...entries, entry]);
    });
  }

  async function build(rpc, signal, { payer, sponsor, coins, programs, signers, outputs, genesis, lockTime, sweep }) {
    const inputs = [...coins.map((entry, i) => input(entry, witness(programs[i]))), input(sponsor)];
    const delta = outputs.reduce((sum, item) => sum + item.value, 0n) - coins.reduce((sum, item) => sum + item.amount, 0n);
    const { estimate } = await rpc.getFeeEstimate();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      signal.throwIfAborted();
      const change = sponsor.amount - delta - fee;
      if (change <= 0n) throw new RequestError(409, 'The separate KAS input cannot pay the principal and fee.');
      const tx = makeTx(inputs, [...outputs.map(item => output(item.script ?? item.address, item.value,
        item.covenantId, item.authorizingInput ?? 0)), output(sweep ?? payer.address, change)], genesis, true, lockTime);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        tx.inputs = inputs.map((item, i) => {
          const program = programs[i];
          const signer = program ? signers[i] : payer;
          const signature = signer && sdk.createInputSignature(tx, i, signer.key, sdk.SighashType.All);
          return { ...item, signatureScript: program ? witness(program, signature) : signature };
        });
        tx.finalize().free();
        keep = true;
        return { tx, fee: String(fee), mass: String(mass), amount: String(outputs[0]?.value ?? change),
          change: String(change), inputs: inputs.length, outputs: outputs.length + 1 };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Lending fee estimation did not converge.');
  }

  async function sweep(rpc, info, signal, payer, store, role) {
    return withFunds(rpc, info, payer, 0n, async sponsor => {
      const spent = inputId(sponsor);
      if (store.sweeps.some(row => row.spent === spent)) throw new RequestError(409, 'Wait for the earlier KAS return.');
      const destination = getFaucet().address;
      let built;
      try {
        built = await build(rpc, signal, { payer, sponsor, coins: [], programs: [], signers: [], outputs: [], sweep: destination });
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
          for (const item of result.transactions) item.free();
        }
      }
      return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { spent, role, mass: built.mass }));
    });
  }

  function metrics(loan, feed) {
    if (!feed || feed.covenantId !== loan.oracleId || feed.round < loan.minimumRound) return null;
    return loanValuation(loan.kas, loan.debt, feed.price);
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    const store = wallet?.lending;
    if (store?.uncertain?.length && !['status', 'generate'].includes(action)) {
      for (const row of store.uncertain) {
        const confirmation = await acceptance(rpc, signal, row.txid);
        if (confirmation.state === 'accepted') {
          store.history.push({ ...row, confirmation, state: 'submitted' });
          store.uncertain = [];
          break;
        }
      }
      if (store.uncertain.length) throw new RequestError(409, 'Reconcile the published race transaction IDs before continuing.');
    }
    await refresh(rpc, signal, store);
    const read = ['status', 'generate'].includes(action);
    if (!read && !store) throw new RequestError(409, 'Generate Lending participants first.');
    const live = active(store?.history ?? []);
    const roles = store ? { issuer: wallet, ...store.roles } : {};
    const getOracle = () => runOracle({ action: 'status', rpc, info, signal, wallet });
    const last = store?.history.at(-1);
    if (read) {
      const oracle = wallet?.oracle ? await getOracle() : {};
      const checked = await Promise.all(live.map(row => withProtected(rpc, info, row, entry => entry ? row : null)));
      return { source, roles: Object.fromEntries(Object.entries(roles).map(([role, item]) => [role, item.address])),
        daa: String(info.virtualDaaScore), offers: (store?.offers ?? []).map(offer => {
          const origin = store.history.find(row => row.offer === offer.id);
          return origin ? { ...offer, status: origin.confirmation?.state === 'accepted' ? 'accepted' : 'pending' } : offer;
        }), live: checked.filter(Boolean).map(row =>
          row.name === 'loan' ? { ...row, valuation: metrics(row, oracle.feed) } : row),
        oracle: oracle.feed ? { price: oracle.feed.price, round: oracle.feed.round, id: oracle.feed.covenantId,
          identity: oracle.identity, outpoint: oracle.feed.outpoint } : null, history: store?.history ?? [],
        sweeps: store?.sweeps ?? [], uncertain: store?.uncertain ?? [] };
    }
    if (action === 'sweep') {
      if (!Object.hasOwn(roles, body.role)) throw new RequestError(400, 'Choose a development wallet.');
      return sweep(rpc, info, signal, roles[body.role], store, body.role);
    }
    if (last && last.confirmation?.state !== 'accepted') throw new RequestError(409, 'Wait for the preceding Lending transaction.');

    const token = live.find(row => row.outpoint === body.token && row.name === 'token');
    const loan = live.find(row => row.outpoint === body.loan && row.name === 'loan');
    const offer = store.offers.find(row => row.id === body.offer);
    const tokenState = (quantity, role) => ({ quantity, owner: store.keys[role], role });
    const confirmedOffer = offer && offer.status === 'offered' && !store.history.some(row => row.offer === offer.id);
    if (action === 'offer') {
      const interest = number(body.interest, 999);
      const collateral = BigInt(number(body.collateral, MAX_COLLATERAL));
      const delay = number(body.delay, 100000);
      if (!token || token.role !== 'lender' || token.quantity + interest > 1000 || collateral < CARRIER || delay < 1) {
        throw new RequestError(400, 'Select a lender lot, 1–100 KAS collateral and a positive term.');
      }
      const oracle = body.oracle === true ? await getOracle() : null;
      if (oracle && !oracle.feed) throw new RequestError(409, 'Initialize a separate Phase 24 feed in this wallet session.');
      const id = randomBytes(16).toString('hex');
      const created = { id, token: token.outpoint, asset: token.covenantId, principal: token.quantity, interest,
        debt: token.quantity + interest, collateral: String(collateral), delay, status: 'offered',
        oracleId: oracle?.feed.covenantId ?? EMPTY, oracleTemplate: oracle?.feed.template ?? EMPTY,
        oracleIdentity: oracle?.identity ?? EMPTY, span: oracle?.feed.span ?? [0, 0], minimumRound: oracle?.feed.round ?? 0 };
      store.offers.push(created);
      return created;
    }
    if (action === 'cancel') {
      if (!confirmedOffer) throw new RequestError(409, 'Choose an open offer.');
      offer.status = 'cancelled';
      return offer;
    }

    if (action === 'race') {
      if (!loan || !['repay', 'default'].includes(body.opponent)) throw new RequestError(400, 'Choose an active loan and a competing settlement.');
      const drafts = await Promise.allSettled(['repay', body.opponent].map((settlement, i) =>
        run({ action: 'prepare', rpc, info, signal, wallet,
          body: { ...body, settlement, sponsor: i ? 'borrower' : 'issuer' } })));
      try {
        const failure = drafts.find(item => item.status === 'rejected');
        if (failure) throw failure.reason;
        const result = await Promise.all(drafts.map(async ({ value: { built, record } }) => {
          try {
            const response = await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
            if (response.transactionId !== record.txid) throw new Error('Unexpected transaction ID.');
            return { state: 'submitted', record };
          } catch (error) {
            return { state: /Rejected transaction/i.test(String(error)) ? 'node-rejected' : 'submission-unknown', record };
          }
        }));
        const winner = result.find(item => item.state === 'submitted');
        if (winner) store.history.push({ ...winner.record, state: 'submitted' });
        else store.uncertain = result.filter(item => item.state === 'submission-unknown').map(item => item.record);
        return result;
      } finally {
        for (const item of drafts) if (item.status === 'fulfilled') item.value.built.tx.free();
      }
    }

    const records = [];
    const programs = [];
    const signers = [];
    const outputs = [];
    let payer = wallet;
    let genesis;
    let lockTime = 0n;
    let feedMirror;
    const fault = action === 'test' ? body.scenario : null;
    const allowed = ['wrongasset', 'shortpay', 'destination', 'reduction', 'borrower', 'default', 'lender',
      'adddebt', 'loanid', 'collateral', 'oracle', 'ratio'];
    if (action === 'test' && !allowed.includes(fault)) throw new RequestError(400, 'Choose a Lending rejection test.');
    const plan = fault ? ['default', 'lender'].includes(fault) ? 'default'
      : ['oracle', 'ratio'].includes(fault) ? 'certify'
        : ['adddebt', 'loanid', 'collateral'].includes(fault) ? 'add' : 'repay' : action === 'prepare' ? body.settlement : action;
    const put = (program, value, covenantId, authorizingInput) => outputs.push({ ...program, value, covenantId, authorizingInput });
    const plain = (address, value) => outputs.push({ address, value });
    const addInput = (record, program, signer) => {
      records.push(record);
      programs.push(program);
      signers.push(signer);
    };
    const move = async (record, units, role) => {
      addInput(record, await compile('token', record, signal, 'move', [units, store.keys[role]]), roles[record.role]);
      put(await compile('token', tokenState(units, role), signal), CARRIER, record.covenantId);
      if (record.quantity > units) {
        put(await compile('token', tokenState(record.quantity - units, record.role), signal), CARRIER, record.covenantId);
      }
    };
    if (plan === 'mint' || plan === 'mintclone') {
      if (plan === 'mint' && store.history.some(row => row.action === 'mint')) throw new RequestError(409, 'Supply already exists.');
      const quantity = plan === 'mint' ? 1000 : number(body.units, 1000);
      const role = plan === 'mint' ? 'issuer' : 'borrower';
      if (!quantity) throw new RequestError(400, 'Positive token quantity required.');
      put(await compile('token', tokenState(quantity, role), signal), CARRIER);
      genesis = { input: 0, output: 0 };
    } else if (plan === 'allocate') {
      const units = number(body.units, 1000);
      if (!token || !units || units > token.quantity || !['issuer', 'lender', 'borrower'].includes(body.role)) {
        throw new RequestError(400, 'Choose a live lot, a recipient and a quantity.');
      }
      await move(token, units, body.role);
    } else if (plan === 'merge') {
      const other = live.find(row => row.name === 'token' && row.outpoint === body.second);
      if (!token || !other || token.outpoint === other.outpoint || token.role !== other.role ||
          token.covenantId !== other.covenantId || token.quantity + other.quantity > 1000) {
        throw new RequestError(409, 'Choose two compatible token lots.');
      }
      addInput(token, await compile('token', token, signal, 'merge'), roles[token.role]);
      addInput(other, await compile('token', other, signal, 'join'), roles[other.role]);
      put(await compile('token', tokenState(token.quantity + other.quantity, token.role), signal), CARRIER, token.covenantId);
      plain(roles[token.role].address, CARRIER);
    } else if (plan === 'accept') {
      const original = confirmedOffer && live.find(row => row.outpoint === offer.token && row.name === 'token' &&
        row.role === 'lender' && row.covenantId === offer.asset && row.quantity === offer.principal);
      if (!original) throw new RequestError(409, 'The offered lender token is unavailable.');
      const deadline = Number(info.virtualDaaScore) + offer.delay;
      if (deadline >= 500000000000) throw new RequestError(409, 'Deadline exceeds the DAA locktime range.');
      const repayment = await compile('token', tokenState(offer.debt, 'lender'), signal);
      await move(original, offer.principal, 'borrower');
      const terms = { ...offer, borrower: store.keys.borrower, lender: store.keys.lender,
        paymentScript: repayment.script.version.toString(16).padStart(4, '0') + repayment.script.script, deadline, status: 'active' };
      payer = roles.borrower;
      put(await compile('loan', terms, signal), BigInt(offer.collateral), undefined, 1);
      genesis = { input: 1, output: 1 };
    } else if (plan === 'retire') {
      if (!token || live.some(item => item.name === 'loan')) {
        throw new RequestError(409, 'Close active loans before retiring test tokens.');
      }
      addInput(token, await compile('token', token, signal, 'retire'), roles[token.role]);
      plain(roles[token.role].address, CARRIER);
    } else if (!loan) {
      throw new RequestError(409, 'Refresh and choose an active loan.');
    } else if (plan === 'repay') {
      const units = fault === 'shortpay' ? loan.debt - 1 : loan.debt;
      if (!units || !token || token.role !== 'borrower' || token.quantity !== units ||
          (token.covenantId !== loan.asset && fault !== 'wrongasset') ||
          (fault === 'wrongasset' && token.covenantId === loan.asset)) {
        throw new RequestError(409, 'Choose a borrower lot from the correct asset with enough repayment units.');
      }
      await move(token, units, 'lender');
      addInput(loan, await compile('loan', loan, signal, 'repay'), fault === 'borrower' ? roles.liquidator : roles.borrower);
      plain(fault === 'destination' ? roles.lender.address : roles.borrower.address,
        BigInt(loan.kas) - (fault === 'reduction' ? 1n : 0n));
    } else if (plan === 'add') {
      const addition = BigInt(number(body.amount, MAX_COLLATERAL));
      const total = BigInt(loan.kas) + addition;
      if (!addition || total > MAX_COLLATERAL) throw new RequestError(400, 'Collateral must increase up to 100 KAS.');
      addInput(loan, await compile('loan', loan, signal, 'add'), roles.borrower);
      const next = fault === 'adddebt' ? await compile('loan', { ...loan, debt: loan.debt + 1 }, signal)
        : await compile('loan', loan, signal);
      payer = roles.borrower;
      put(next, fault === 'collateral' ? BigInt(loan.kas) - 1n : total,
        fault === 'loanid' ? 'ab'.repeat(32) : loan.covenantId);
    } else if (plan === 'default') {
      if (fault !== 'default' && info.virtualDaaScore <= BigInt(loan.deadline)) {
        throw new RequestError(409, 'Wait for the repayment deadline DAA to pass.');
      }
      lockTime = fault === 'default' ? 0n : BigInt(loan.deadline);
      addInput(loan, await compile('loan', loan, signal, 'defaultLoan'), fault === 'lender' ? roles.liquidator : roles.lender);
      plain(roles.lender.address, BigInt(loan.kas));
    } else if (plan === 'certify') {
      const oracle = await getOracle();
      if (oracle.history.at(-1)?.confirmation?.state !== 'accepted') {
        throw new RequestError(409, 'Wait for the last Oracle transaction to be accepted.');
      }
      let feed = oracle.feed;
      if (fault === 'oracle') feed = oracle.history.flatMap(row => row.created).find(row => row.name === 'clone' && row.outpoint === body.clone);
      if (!feed || loan.minimumRound < 1 ||
          (fault !== 'oracle' && (feed.covenantId !== loan.oracleId || feed.round < loan.minimumRound))) {
        throw new RequestError(409, 'An authenticated Oracle round is unavailable.');
      }
      if (!fault && !metrics(loan, feed)?.eligible) throw new RequestError(409, 'Collateral is below 125% in the selected price round.');
      const compiled = await compileAsset(oracleCompiler, { contract: 'feed', identity: oracle.identity,
        keys: ['a', 'b', 'c'].map(role => wallet.oracle.keys[role]).concat(wallet.oracle.recovery),
        state: [feed.price, feed.round, feed.observed], route: 'attest' }, signal);
      addInput(feed, compiled, null);
      addInput(loan, await compile('loan', loan, signal, 'certify', [], false), null);
      put({ ...feed, ...compiled }, CARRIER, feed.covenantId);
      put(await compile('loan', loan, signal), BigInt(loan.kas), loan.covenantId, 1);
      if (!fault) feedMirror = feed;
    } else {
      throw new RequestError(404, 'Unknown Lending action.');
    }

    if (action === 'prepare') payer = roles[body.sponsor];
    const delta = outputs.reduce((sum, row) => sum + row.value, 0n) - records.reduce((sum, row) => sum + BigInt(row.kas), 0n);
    return withEntries(rpc, info, records, coins => withFunds(rpc, info, payer, delta > 0n ? delta : 0n, async sponsor => {
      const built = await build(rpc, signal, { payer, sponsor, coins, programs, signers, outputs, genesis, lockTime });
      const created = outputs.map(({ call, bytecode, value, ...item }, index) => ({
        ...item, kas: String(value), outpoint: built.tx.id + ':' + index,
        covenantId: genesis?.output === index ? genesisId(built.tx, index) : item.covenantId ?? null,
        ...(bytecode ? { scriptBytes: bytecode.length / 2 } : {}),
      }));
      const record = fundingRecord(built, { action: plan, spent: records.map(row => row.outpoint), feeInput: inputId(sponsor),
        mass: built.mass, inputCount: built.inputs, outputCount: built.outputs, created,
        offer: plan === 'accept' ? offer.id : undefined,
        burned: plan === 'retire' ? { quantity: token.quantity, asset: token.covenantId } : undefined,
        loanId: loan?.id ?? (plan === 'accept' ? offer.id : undefined),
      });
      if (action === 'prepare') return { built, record };
      if (fault) {
        try {
          await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
        } catch (error) {
          if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: record.txid,
            reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
          throw error;
        } finally {
          built.tx.free();
        }
        throw new RequestError(502, 'Unexpected acceptance of an invalid Lending transaction.');
      }
      if (!feedMirror) return broadcast(rpc, signal, built, store.history, record);
      const mirror = { ...record, action: 'lending', spent: [feedMirror.outpoint], created: [created[0]] };
      wallet.oracle.history.push(mirror);
      try {
        const result = await broadcast(rpc, signal, built, store.history, record);
        mirror.state = result.state;
        return result;
      } catch (error) {
        if (!store.history.includes(record)) wallet.oracle.history.pop();
        throw error;
      }
    }));
  };
}
