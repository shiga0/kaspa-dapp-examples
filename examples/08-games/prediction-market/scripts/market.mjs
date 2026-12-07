import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';
import { createOracle } from '../../../04-defi/oracle/scripts/oracle.mjs';
import { PUBLISHERS, SCALE } from '../../../04-defi/oracle/scripts/messages.mjs';
import { createGameTransactions } from '../../shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const oracleCompiler = fileURLToPath(new URL('../../../04-defi/oracle/scripts/compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/prediction.sil', import.meta.url), 'utf8');
const target = 5_000_000;
const targetRound = 2;
const principal = 3n * CARRIER;

export function createMarket(dependencies) {
  const { sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet } = dependencies;
  const runFeed = createOracle(dependencies, { slot: 'predictionOracle' });
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Prediction Market' });
  const fail = (status, message) => { throw new RequestError(status, message); };

  function generate(wallet) {
    if (wallet.prediction) return;
    const roles = {};
    try {
      for (const role of ['alice', 'bob', 'executor', 'attacker']) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ owner: wallet, ...roles }).map(([name, actor]) => [name, publicKey(actor)]));
      if (new Set(Object.values(keys)).size !== Object.keys(keys).length) throw new Error('Prediction keys must be distinct.');
      wallet.prediction = { roles, keys, history: [], sweeps: [] };
    } catch (error) {
      for (const actor of Object.values(roles)) actor.key.free();
      throw error;
    }
  }

  function program(result) {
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

  function marketProgram(store, state, signal, route, args = [], signatures = 0) {
    return compileAsset(compiler, { parameters: [
      store.keys.owner, store.keys.alice, store.keys.bob, state.delay, state.id, state.oracle.id, state.oracle.template,
      state.oracle.identity, ...state.oracle.span, SCALE, target, targetRound, ...state.choices, state.phase, state.outcome,
    ], route, args, signatures }, signal).then(program);
  }

  function feedProgram(store, feed, signal) {
    return compileAsset(oracleCompiler, {
      contract: 'feed', keys: [...PUBLISHERS.map(role => store.keys[role]), store.recovery],
      state: [feed.price, feed.round, feed.observed], identity: store.identity, route: 'attest',
    }, signal).then(program);
  }

  function witness(compiled, signatures) {
    let call = compiled.call;
    if (signatures.length) {
      if (!call.includes(PLACEHOLDER) || call.indexOf(PLACEHOLDER) !== call.lastIndexOf(PLACEHOLDER)) throw new Error('Unexpected Market ABI.');
      call = call.replace(PLACEHOLDER, signatures[0]);
    }
    const builder = sdk.ScriptBuilder.fromScript(compiled.bytecode);
    try { return builder.encodePayToScriptHashSignatureScript(call); } finally { builder.free(); }
  }
  const { build, sweep } = createGameTransactions({ sdk, RequestError, fail, withFunds, inputId, getFaucet, input, output,
    makeTx, witness, broadcast, fundingRecord });

  async function assembleAttestation({ rpc, signal, feed, coin, sponsor, payer, compiledFeed, current, signer, next }) {
    const inputs = [input(feed, witness(compiledFeed, [])), input(coin, witness(current, [])), input(sponsor)];
    const { estimate } = await rpc.getFeeEstimate();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      signal.throwIfAborted();
      const change = sponsor.amount - fee;
      if (change <= 0n) fail(409, 'Fund the fee sponsor.');
      const tx = makeTx(inputs, [output(compiledFeed.script, CARRIER, next.feedId), output(next.script, principal, next.covenantId, 1),
        output(payer.address, change)], false);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt((inputs.length * BUDGET) * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        const sign = (i, actor) => sdk.createInputSignature(tx, i, actor.key, sdk.SighashType.All);
        tx.inputs = [inputs[0], { ...inputs[1], signatureScript: witness(current, signer ? [sign(1, signer)] : []) },
          { ...inputs[2], signatureScript: sign(2, payer) }];
        tx.finalize().free();
        keep = true;
        return { tx, fee: String(fee), mass: String(mass), change: String(change), amount: String(principal),
          inputCount: 3, outputCount: 3 };
      } finally {
        if (!keep) tx.free();
      }
    }
    fail(422, 'Prediction fee estimation did not converge.');
  }

  function appendFeed(oracleStore, row, confirmation) {
    if (!oracleStore.history.some(item => item.txid === row.txid)) {
      oracleStore.history.push({ ...row, action: 'market-attestation', confirmation, spent: [row.spent[0]],
        created: [row.created[0]], state: 'submitted' });
    }
  }

  return async function run(context) {
    const { action, wallet, rpc, info, signal, body } = context;
    if (action === 'generate') {
      generate(wallet);
      await runFeed({ ...context, action: 'generate' });
    }
    const store = wallet?.prediction;
    const roles = store ? { owner: wallet, ...store.roles } : {};
    const oracleStore = wallet?.predictionOracle;
    const last = store?.history.at(-1);
    if (last && last.confirmation?.state !== 'accepted') last.confirmation = await acceptance(rpc, signal, last.txid);
    if (last?.confirmation?.state === 'accepted' && ['seal', 'resolve'].includes(last.action)) appendFeed(oracleStore, last, last.confirmation);
    const active = store?.history.findLast(row => row.confirmation?.state === 'accepted')?.created.find(item => item.state);
    const oracle = await runFeed({ ...context, action: 'status' });
    if (action === 'status' || action === 'generate') {
      const live = active ? await withProtected(rpc, info, active, coin => coin ? {
        ...active, readyDaa: String(coin.blockDaaScore + BigInt(active.state.delay)),
      } : null) : null;
      return { source, target, targetRound, scale: SCALE, pair: 'KAS/USD', daa: String(info.virtualDaaScore), live,
        feed: oracle.feed, oracleHistory: oracle.history, oracleRoles: oracle.roles, identity: oracle.identity, keys: store?.keys,
        roles: Object.fromEntries(Object.entries(roles).map(([name, actor]) => [name, actor.address])),
        history: store?.history ?? [], sweeps: store?.sweeps ?? [] };
    }
    if (!store) fail(409, 'Generate the participants first.');
    if (last && last.confirmation?.state !== 'accepted') fail(409, 'Wait for acceptance or reconcile the submitted transaction.');
    const feedActions = { feedinitialize: 'initialize', feedpublish: 'publish', feedclose: 'close', feedclone: 'clone', feedcloseclone: 'closeclone' };
    if (Object.hasOwn(feedActions, action)) {
      if (action === 'feedpublish' && active?.state.phase === 0) fail(409, 'Seal the predictions before publishing the target round.');
      if (action === 'feedclose' && active) fail(409, 'Recover the market principal before closing its feed.');
      return runFeed({ ...context, action: feedActions[action] });
    }
    if (action === 'sweep') {
      if (active || oracle.feed || !Object.hasOwn(roles, body.role)) fail(409, 'Close the market and feed, then choose a development wallet.');
      return sweep(rpc, info, signal, store, roles[body.role], body.role);
    }

    const fault = action === 'test' ? body.scenario : null;
    if (action === 'test' && !['round', 'outcome', 'genesis'].includes(fault)) fail(400, 'Choose a rejection test.');
    const plan = fault ? 'resolve' : action;
    const feed = fault === 'genesis' ? oracle.history.flatMap(row => row.created).find(row => row.name === 'clone' && row.outpoint === body.clone)
      : oracle.feed;
    let successor, current, signer, sequence = 0n;
    const attests = ['seal', 'resolve'].includes(plan);
    if (plan === 'create') {
      if (active || !feed || feed.round >= targetRound) fail(409, 'Use an initialized feed before the target round.');
      successor = { id: randomBytes(32).toString('hex'), delay: 300, choices: [0, 0], phase: 0, outcome: 0,
        oracle: { id: feed.covenantId, template: feed.template, identity: oracle.identity, span: feed.span } };
    } else {
      if (!active || active.outpoint !== body.outpoint) fail(409, 'Refresh and select the live market.');
      const state = active.state;
      successor = { ...state };
      if (plan === 'predict') {
        const member = ['alice', 'bob'].indexOf(body.member);
        const choice = Number(body.choice);
        if (state.phase !== 0 || member < 0 || state.choices[member] || ![1, 2].includes(choice)) fail(409, 'Select an unused prediction and a registered participant.');
        signer = roles[body.member];
        successor.choices = state.choices.map((old, i) => i === member ? choice : old);
        current = await marketProgram(store, state, signal, 'predict', [member, choice], 1);
      } else if (attests) {
        if (!feed || (!fault && feed.covenantId !== state.oracle.id)) fail(409, 'Select the canonical live feed.');
        if (plan === 'seal') {
          if (state.phase !== 0 || state.choices.includes(0) || feed.round >= targetRound) fail(409, 'Seal before the target round after both predictions.');
          signer = wallet;
          successor.phase = 1;
        } else {
          if (state.phase !== 1 || (!fault && feed.round !== targetRound) || (fault === 'round' && feed.round === targetRound)) {
            fail(409, 'Select a sealed market with the appropriate observation round.');
          }
          successor.phase = 2;
          successor.outcome = feed.price >= target ? 2 : 1;
          if (fault === 'outcome') successor.outcome = 3 - successor.outcome;
        }
        current = await marketProgram(store, state, signal, plan, [], signer ? 1 : 0);
      } else {
        signer = wallet;
        if (state.phase !== 2) sequence = BigInt(state.delay);
        current = await marketProgram(store, state, signal, 'recover', [], 1);
        successor = null;
      }
    }

    const next = successor ? await marketProgram(store, successor, signal) : { address: wallet.address };
    const payer = plan === 'create' ? wallet : roles.executor;
    const compiledFeed = attests ? await feedProgram(oracleStore, feed, signal) : null;
    const execute = (coin, feedCoin) => withFunds(rpc, info, payer, coin ? 0n : principal, async sponsor => {
      if (sequence && info.virtualDaaScore < coin.blockDaaScore + sequence) fail(409, 'The relative refund delay has not elapsed.');
      const built = attests ? await assembleAttestation({ rpc, signal, coin, feed: feedCoin, sponsor, payer, compiledFeed, current, signer,
        next: { ...next, covenantId: active.covenantId, feedId: feed.covenantId } })
        : await build(rpc, signal, { payer, sponsor, coin, program: current, signers: signer ? [signer] : [],
          outputs: [{ address: next.address, script: next.script, value: principal, covenantId: successor && active?.covenantId }],
          sequence, genesis: plan === 'create' });
      const created = [];
      if (attests) created.push({ ...feed, outpoint: built.tx.id + ':0' });
      const index = attests ? 1 : 0;
      created.push({ address: next.address, ...(successor ? { state: successor, script: next.script, bytes: next.bytecode.length / 2 } : {}),
        outpoint: built.tx.id + ':' + index, kas: String(principal),
        covenantId: plan === 'create' ? genesisId(built.tx) : successor ? active.covenantId : null });
      const record = fundingRecord(built, { action: plan, spent: [attests && feed.outpoint, active?.outpoint].filter(Boolean),
        feeInput: inputId(sponsor), previous: active?.state, created, mass: built.mass, inputCount: built.inputCount,
        outputCount: built.outputCount, computeBudget: BUDGET });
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
    });
    if (!active) return execute(null);
    return withProtected(rpc, info, active, coin => {
      if (!coin) fail(409, 'The current market UTXO is unavailable.');
      if (!attests) return execute(coin);
      return withProtected(rpc, info, feed, feedCoin => {
        if (!feedCoin) fail(409, 'The current Oracle UTXO is unavailable.');
        return execute(coin, feedCoin);
      });
    });
  };
}
