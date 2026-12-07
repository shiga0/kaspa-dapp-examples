import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const contract = readFileSync(new URL('../contracts/stablecoin.sil', import.meta.url), 'utf8');
const feedSource = readFileSync(new URL('../contracts/feed.sil', import.meta.url), 'utf8');
const consumer = readFileSync(new URL('../../oracle/contracts/consumer.sil', import.meta.url), 'utf8');
export const stableOracleOptions = { compiler, source: { feed: feedSource, consumer }, slot: 'stableOracle' };
const EMPTY = '00'.repeat(32);
const ROLES = ['alice', 'bob', 'carol', 'liquidator', 'executor'];
const MAX_COLLATERAL = 100n * CARRIER;
const RESERVE = 3n * CARRIER;
const KINDS = ['authority', 'position', 'token'];

export function collateralMetrics(collateral, price, debt) {
  const value = BigInt(collateral) * BigInt(price);
  const validPrice = price > 0 && price <= 100_000_000;
  const denominator = BigInt(debt) * 100_000_000_000_000n;
  return { value: String(value), maximumMint: validPrice ? Number(value / 150_000_000_000_000n) : 0,
    ratioBps: denominator ? String(value * 10000n / denominator) : null,
    canMint: validPrice && denominator > 0n && value * 2n >= denominator * 3n,
    belowLiquidation: denominator > 0n && value * 4n < denominator * 5n };
}

export function createStablecoin({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet, runOracle }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Stablecoin' });

  function integer(value, max) {
    if (typeof value !== 'string' || !/^[1-9]\d{0,10}$/.test(value) || BigInt(value) > BigInt(max)) {
      throw new RequestError(400, 'Enter a positive whole number within range.');
    }
    return Number(value);
  }

  function generate(wallet) {
    if (wallet.stablecoin) return;
    const roles = {};
    try {
      for (const role of ROLES) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ issuer: wallet, ...roles }).map(([role, item]) => [role, publicKey(item)]));
      if (new Set(Object.values(keys)).size !== 6) throw new Error('Stablecoin role keys must be distinct.');
      wallet.stablecoin = { keys, roles, history: [], sweeps: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  async function compile(details, signal, route, args = [], signed = true) {
    const { issuer, oracleId, oracleTemplate, oracleIdentity, span, minimumRound, kind, units, owner, minted, burned, position } = details;
    const program = await compileAsset(compiler, { contract: 'stablecoin', issuer, oracleId, oracleTemplate,
      oracleIdentity, span, minimumRound, kind, units, owner, minted, burned, position,
      route, args, signatures: signed ? 1 : 0 }, signal);
    const builder = sdk.ScriptBuilder.fromScript(program.bytecode);
    const script = builder.createPayToScriptHashScript();
    const address = sdk.addressFromScriptPublicKey(script, 'devnet');
    try {
      return { ...details, ...program, name: KINDS[kind], address: address.toString(),
        script: { version: script.version, script: script.script } };
    } finally {
      address.free();
      script.free();
      builder.free();
    }
  }

  function witness(program, signature) {
    const call = program.call;
    const marker = call.indexOf(PLACEHOLDER);
    if (signature && (marker < 0 || marker !== call.lastIndexOf(PLACEHOLDER))) throw new Error('Unexpected Stablecoin ABI.');
    const builder = sdk.ScriptBuilder.fromScript(program.bytecode);
    try { return builder.encodePayToScriptHashSignatureScript(signature ? call.replace(PLACEHOLDER, signature) : call); }
    finally { builder.free(); }
  }

  function active(history) {
    const live = new Map();
    for (const row of history) {
      if (row.confirmation?.state !== 'accepted') continue;
      for (const point of row.spent) live.delete(point);
      for (const item of row.created) if (KINDS.includes(item.name)) live.set(item.outpoint, item);
    }
    return [...live.values()];
  }

  function withEntries(rpc, info, records, callback, entries = []) {
    if (!records.length) return callback(entries);
    return withProtected(rpc, info, records[0], entry => {
      if (!entry) throw new RequestError(409, 'Refresh and choose a live Stablecoin UTXO.');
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
    throw new RequestError(422, 'Stablecoin fee estimation did not converge.');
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

  function mirrorOracle(wallet, result) {
    if (!result.feedMirror) return;
    wallet.stableOracle.history.push({ ...result.record, action: 'stablecoin', state: 'submitted',
      spent: [result.feedMirror.outpoint], created: [result.record.created[1]] });
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    const store = wallet?.stablecoin;
    if (store?.uncertain?.length && !['status', 'generate'].includes(action)) {
      for (const draft of store.uncertain) {
        const confirmation = await acceptance(rpc, signal, draft.record.txid);
        if (confirmation.state === 'accepted') {
          store.history.push({ ...draft.record, confirmation, state: 'submitted' });
          mirrorOracle(wallet, draft);
          store.uncertain = [];
          break;
        }
      }
      if (store.uncertain.length) throw new RequestError(409, 'Resolve the pending transaction IDs before continuing.');
    }
    const last = store?.history.at(-1);
    if (last) last.confirmation = await acceptance(rpc, signal, last.txid);
    const live = active(store?.history ?? []);
    const roles = store ? { issuer: wallet, ...store.roles } : {};
    const protocol = store?.history.find(row => row.action === 'genesis')?.created[0];
    const getOracle = () => runOracle({ action: 'status', rpc, info, signal, wallet });
    if (['generate', 'status'].includes(action)) {
      const oracle = wallet?.stableOracle ? await getOracle() : {};
      const verified = (await Promise.all(live.map(row => withProtected(rpc, info, row, entry => entry ? row : null)))).filter(Boolean);
      const authority = verified.find(row => row.name === 'authority' && row.covenantId === protocol?.covenantId);
      return { source: contract, protocol, authority, roles: Object.fromEntries(Object.entries(roles).map(([role, item]) => [role, item.address])),
        live: verified, history: store?.history ?? [], uncertain: store?.uncertain ?? [], sweeps: store?.sweeps ?? [],
        oracle: oracle.feed ? { price: oracle.feed.price, round: oracle.feed.round, outpoint: oracle.feed.outpoint,
          covenantId: oracle.feed.covenantId, identity: oracle.identity } : null };
    }
    if (!store) throw new RequestError(409, 'Generate Stablecoin participants first.');
    if (action === 'sweep') {
      if (!Object.hasOwn(roles, body.role)) throw new RequestError(400, 'Choose a wallet to return KAS.');
      return sweep(rpc, info, signal, roles[body.role], store, body.role);
    }
    if (last && last.confirmation?.state !== 'accepted') throw new RequestError(409, 'Confirm the prior transaction before continuing.');
    const authority = live.find(row => row.name === 'authority' && row.covenantId === (body.asset ?? protocol?.covenantId));
    const position = live.find(row => row.name === 'position' && row.outpoint === body.position);
    const token = live.find(row => row.name === 'token' && row.outpoint === body.token);
    if (action === 'race') {
      const mode = body.mode;
      if (!['mintmint', 'burnburn', 'mintburn'].includes(mode)) throw new RequestError(400, 'Choose a competing operation.');
      const mint = member => ({ ...body, plan: 'mint', role: member });
      const burn = sponsor => ({ ...body, plan: 'repay', sponsor });
      const choices = mode === 'mintmint' ? [mint('alice'), mint('bob')]
        : mode === 'burnburn' ? [burn('issuer'), burn('alice')] : [mint('bob'), burn('issuer')];
      const drafts = await Promise.allSettled(choices.map(candidate =>
        run({ action: 'prepare', rpc, info, signal, wallet, body: candidate })));
      try {
        const failed = drafts.find(draft => draft.status === 'rejected');
        if (failed) throw failed.reason;
        const results = await Promise.all(drafts.map(async ({ value: { built, ...draft } }) => {
          try {
            const response = await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
            if (response.transactionId !== draft.record.txid) throw new Error('Unexpected transaction ID.');
            return { state: 'submitted', ...draft };
          } catch (error) {
            return { state: /Rejected transaction/i.test(String(error)) ? 'node-rejected' : 'submission-unknown', ...draft };
          }
        }));
        const winner = results.find(row => row.state === 'submitted');
        if (winner) {
          store.history.push({ ...winner.record, state: 'submitted' });
          mirrorOracle(wallet, winner);
        } else {
          store.uncertain = results.filter(row => row.state === 'submission-unknown');
        }
        return results.map(({ state, record }) => ({ state, record }));
      } finally {
        for (const draft of drafts) if (draft.status === 'fulfilled') draft.value.built.tx.free();
      }
    }

    const records = [];
    const programs = [];
    const signers = [];
    const outputs = [];
    let payer = wallet;
    let genesis = false;
    let feedMirror;
    let accounting;
    const fault = action === 'test' ? body.scenario : null;
    const variants = {
      ratio: 'mint', signer: 'mint', excess: 'mint', fabricate: 'mint', fakeoracle: 'mint',
      asset: 'repay', recipient: 'repay', short: 'repay', borrower: 'repay', supply: 'repay',
      collateral: 'add', coin: 'move', id: 'move',
    };
    if (action === 'test' && !Object.hasOwn(variants, fault)) throw new RequestError(400, 'Choose a rejection test.');
    const plan = fault ? variants[fault] : action === 'prepare' ? body.plan : action;
    const addInput = (record, program, signer) => {
      records.push(record);
      programs.push(program);
      signers.push(signer);
    };
    const out = (item, value, covenantId, authorizingInput) => outputs.push({ ...item, value, covenantId, authorizingInput });
    const plain = (address, value) => outputs.push({ address, value });
    const state = (base, kind, role, units) =>
      ({ ...base, kind, role, owner: store.keys[role], units, minted: 0, burned: 0, position: EMPTY });
    const requireAuthority = () => {
      if (!authority || authority.outpoint !== body.authority) throw new RequestError(409, 'Refresh and choose the current authority UTXO.');
    };
    const requirePosition = () => {
      if (!position) throw new RequestError(409, 'Choose a live collateral position.');
    };
    const requireToken = () => {
      if (!token) throw new RequestError(409, 'Choose a live KUSD-LAB lot.');
    };
    if (['genesis', 'clone'].includes(plan)) {
      if (plan === 'genesis' && protocol) throw new RequestError(409, 'The main Stablecoin lineage already exists.');
      if (plan === 'clone') requireAuthority();
      const oracle = await getOracle();
      if (!oracle.feed || oracle.history.at(-1)?.confirmation?.state !== 'accepted') {
        throw new RequestError(409, 'Initialize and confirm this session’s Stablecoin Oracle first.');
      }
      const binding = plan === 'clone' ? authority : { issuer: store.keys.issuer, oracleId: oracle.feed.covenantId,
        oracleIdentity: oracle.identity, oracleTemplate: oracle.feed.template,
        span: oracle.feed.span, minimumRound: oracle.feed.round };
      out(await compile(state(binding, 0, 'issuer', 0), signal), RESERVE);
      genesis = true;
    } else if (plan === 'mint') {
      requireAuthority();
      const role = body.role;
      if (!['alice', 'bob'].includes(role)) throw new RequestError(400, 'Choose Alice or Bob.');
      const quantity = integer(body.units, 1000);
      const collateral = BigInt(integer(body.collateral, MAX_COLLATERAL));
      if (collateral < CARRIER) throw new RequestError(400, 'Lock at least 1 KAS.');
      const oracle = await getOracle();
      if (oracle.history.at(-1)?.confirmation?.state !== 'accepted') throw new RequestError(409, 'Confirm the latest Oracle transaction.');
      const feed = fault === 'fakeoracle'
        ? oracle.history.flatMap(row => row.created).find(row => row.name === 'clone' && row.outpoint === body.clone) : oracle.feed;
      if (!feed || (fault !== 'fakeoracle' && feed.covenantId !== authority.oracleId) ||
          (body.feed && feed.outpoint !== body.feed) || feed.round < authority.minimumRound) {
        throw new RequestError(409, 'Choose the authenticated Oracle round.');
      }
      const metrics = collateralMetrics(collateral, feed.price, quantity);
      if (!fault && (!metrics.canMint || authority.minted - authority.burned + quantity > 1000)) {
        throw new RequestError(409, 'The collateral ratio or circulating supply limit would be exceeded.');
      }
      const feedProgram = await compileAsset(compiler, { contract: 'feed', identity: oracle.identity,
        keys: ['a', 'b', 'c'].map(name => wallet.stableOracle.keys[name]).concat(wallet.stableOracle.recovery),
        state: [feed.price, feed.round, feed.observed], route: 'attestMint' }, signal);
      addInput(feed, feedProgram, null);
      addInput(authority, await compile(authority, signal, 'mintCoins', [quantity, store.keys[role]]),
        fault === 'signer' ? roles.liquidator : wallet);
      const after = authority.minted + quantity;
      out(await compile({ ...authority, minted: fault === 'fabricate' ? authority.minted : after }, signal),
        RESERVE, authority.covenantId, 1);
      out({ ...feed, ...feedProgram }, CARRIER, feed.covenantId, 0);
      const loan = state(authority, 1, role, quantity);
      loan.position = authority.outpoint.split(':')[0];
      out(await compile(loan, signal), collateral, authority.covenantId, 1);
      out(await compile(state(authority, 2, role, quantity + (fault === 'excess' ? 1 : 0)), signal),
        RESERVE, authority.covenantId, 1);
      payer = roles[role];
      accounting = { previousMinted: authority.minted, minted: after, burned: authority.burned,
        previousDebt: 0, debt: quantity, oracle: feed.covenantId, round: feed.round, price: feed.price, position: loan.position };
      if (!fault) feedMirror = feed;
    } else if (plan === 'repay') {
      requireAuthority();
      requirePosition();
      requireToken();
      if (position.covenantId !== authority.covenantId || (fault === 'asset' ? token.covenantId === authority.covenantId
        : token.covenantId !== authority.covenantId) || token.role !== position.role || token.units > position.units) {
        throw new RequestError(409, 'Select a token lot owned by the position holder and no larger than the debt.');
      }
      if (fault === 'recipient' && token.units !== position.units) throw new RequestError(400, 'Choose a full repayment to test its payout.');
      addInput(authority, await compile(authority, signal, 'settle', [], false), null);
      addInput(position, await compile(position, signal, 'repayPosition'), fault === 'borrower' ? roles.liquidator : roles[position.role]);
      addInput(token, await compile(token, signal, 'burnCoins'), roles[token.role]);
      const after = authority.burned + token.units;
      out(await compile({ ...authority, burned: fault === 'supply' ? authority.burned : after }, signal),
        RESERVE, authority.covenantId, 0);
      const remaining = position.units - token.units;
      if (remaining && fault !== 'short') {
        out(await compile({ ...position, units: remaining }, signal), BigInt(position.kas), authority.covenantId, 0);
      } else {
        plain(roles[fault === 'recipient' ? 'issuer' : position.role].address, BigInt(position.kas));
      }
      plain(roles[token.role].address, RESERVE);
      accounting = { previousMinted: authority.minted, minted: authority.minted, burned: after, previousBurned: authority.burned,
        previousDebt: position.units, debt: remaining, position: position.position };
    } else if (plan === 'add') {
      requirePosition();
      const amount = BigInt(integer(body.collateral, MAX_COLLATERAL));
      const total = BigInt(position.kas) + amount;
      if (total > MAX_COLLATERAL) throw new RequestError(400, 'Maximum collateral is 100 KAS.');
      addInput(position, await compile(position, signal, 'addCollateral'), roles[position.role]);
      out(await compile(position, signal), fault === 'collateral' ? BigInt(position.kas) - 1n : total, position.covenantId);
      payer = roles[position.role];
    } else if (plan === 'move') {
      requireToken();
      const quantity = integer(body.units, 1000);
      if (!['alice', 'bob', 'carol'].includes(body.role) || quantity > token.units) throw new RequestError(400, 'Choose a recipient and available units.');
      addInput(token, await compile(token, signal, 'move', [quantity, store.keys[body.role]]), roles[token.role]);
      out(await compile(state(token, 2, body.role, quantity + (fault === 'coin' ? 1 : 0)), signal),
        RESERVE, fault === 'id' ? 'ab'.repeat(32) : token.covenantId);
      if (quantity < token.units) {
        out(await compile(state(token, 2, token.role, token.units - quantity), signal), RESERVE, token.covenantId);
      }
    } else if (plan === 'merge') {
      requireToken();
      const other = live.find(row => row.name === 'token' && row.outpoint === body.second);
      if (!other || other.outpoint === token.outpoint || other.role !== token.role || other.covenantId !== token.covenantId) {
        throw new RequestError(409, 'Choose two distinct lots with the same owner and asset.');
      }
      addInput(token, await compile(token, signal, 'merge'), roles[token.role]);
      addInput(other, await compile(other, signal, 'join'), roles[other.role]);
      out(await compile(state(token, 2, token.role, token.units + other.units), signal), RESERVE, token.covenantId);
      plain(roles[token.role].address, RESERVE);
    } else if (plan === 'close') {
      requireAuthority();
      if (authority.minted !== authority.burned) throw new RequestError(409, 'Repay all debt before closing the authority.');
      addInput(authority, await compile(authority, signal, 'close'), wallet);
      plain(wallet.address, RESERVE);
    } else {
      throw new RequestError(404, 'Unknown Stablecoin action.');
    }

    if (action === 'prepare' && body.sponsor) payer = roles[body.sponsor];
    const delta = outputs.reduce((sum, item) => sum + item.value, 0n) - records.reduce((sum, item) => sum + BigInt(item.kas), 0n);
    return withEntries(rpc, info, records, coins => withFunds(rpc, info, payer, delta > 0n ? delta : 0n, async sponsor => {
      const built = await build(rpc, signal, { payer, sponsor, coins, programs, signers, outputs, genesis });
      const created = outputs.map(({ call, bytecode, value, ...item }, index) => ({ ...item,
        outpoint: built.tx.id + ':' + index, kas: String(value), covenantId: genesis && index === 0
          ? genesisId(built.tx) : item.covenantId ?? null,
        ...(bytecode ? { scriptBytes: bytecode.length / 2 } : {}),
      }));
      const record = fundingRecord(built, { action: plan, spent: records.map(row => row.outpoint), feeInput: inputId(sponsor),
        mass: built.mass, inputCount: built.inputs, outputCount: built.outputs, created, accounting });
      if (action === 'prepare') return { built, record, feedMirror };
      if (fault) {
        try {
          await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
        } catch (error) {
          if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: record.txid,
            reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
          throw error;
        } finally { built.tx.free(); }
        throw new RequestError(502, 'Unexpected acceptance of an invalid Stablecoin transaction.');
      }
      if (!feedMirror) return broadcast(rpc, signal, built, store.history, record);
      const mirror = { ...record, action: 'stablecoin', spent: [feedMirror.outpoint], created: [created[1]] };
      wallet.stableOracle.history.push(mirror);
      try {
        const result = await broadcast(rpc, signal, built, store.history, record);
        mirror.state = result.state;
        return result;
      } catch (error) {
        if (!store.history.includes(record)) wallet.stableOracle.history.pop();
        throw error;
      }
    }));
  };
}
