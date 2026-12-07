import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = Object.fromEntries(['governance', 'treasury'].map(name =>
  [name, readFileSync(new URL('../contracts/' + name + '.sil', import.meta.url), 'utf8')]));
const MARKERS = [PLACEHOLDER, '41' + Buffer.from(Array.from({ length: 64 }, (_, i) => 65 + i)).toString('hex') + '01'];
const RESERVE = 3n * CARRIER;
const MAX = 100n * CARRIER;
const EMPTY = '00'.repeat(32);
const MEMBERS = ['alice', 'bob', 'carol'];
const ROLES = [...MEMBERS, 'recipient', 'executor', 'attacker'];

export function createTreasury({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Treasury' });

  function integer(value, max, positive = true) {
    if (typeof value !== 'string' || !/^(0|[1-9]\d{0,10})$/.test(value) || BigInt(value) > BigInt(max) || (positive && value === '0')) {
      throw new RequestError(400, 'Enter an integer within the supported range.');
    }
    return Number(value);
  }

  function generate(wallet) {
    if (wallet.treasury) return;
    const roles = {};
    try {
      for (const role of ROLES) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ founder: wallet, ...roles }).map(([role, value]) => [role, publicKey(value)]));
      if (new Set(Object.values(keys)).size !== 7) throw new Error('Treasury keys must be distinct.');
      wallet.treasury = { roles, keys, dao: randomBytes(32).toString('hex'), history: [], sweeps: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  async function compile(store, name, state, signal, route, args = [], signatures = 0) {
    const result = await compileAsset(compiler, { ...state, contract: name, founder: store.keys.founder,
      keys: [store.keys.founder, ...MEMBERS.map(role => store.keys[role])], route, args, signatures }, signal);
    const builder = sdk.ScriptBuilder.fromScript(result.bytecode);
    const script = builder.createPayToScriptHashScript();
    const address = sdk.addressFromScriptPublicKey(script, 'devnet');
    try {
      return { ...state, ...result, address: address.toString(), script: { version: script.version, script: script.script } };
    } finally {
      address.free();
      script.free();
      builder.free();
    }
  }

  function witness(program, signatures = []) {
    let call = program.call;
    for (let i = 0; i < signatures.length; i++) {
      const marker = MARKERS[i];
      if (!call.includes(marker) || call.indexOf(marker) !== call.lastIndexOf(marker)) throw new Error('Unexpected Treasury ABI.');
      call = call.replace(marker, signatures[i]);
    }
    const builder = sdk.ScriptBuilder.fromScript(program.bytecode);
    try { return builder.encodePayToScriptHashSignatureScript(call); } finally { builder.free(); }
  }

  function liveRows(history) {
    const live = new Map();
    for (const row of history) {
      if (row.confirmation?.state !== 'accepted') continue;
      for (const point of row.spent) live.delete(point);
      for (const item of row.created) if (item.name) live.set(item.outpoint, item);
    }
    return [...live.values()];
  }

  function withEntries(rpc, info, records, callback, entries = []) {
    if (!records.length) return callback(entries);
    return withProtected(rpc, info, records[0], entry => {
      if (!entry) throw new RequestError(409, 'Refresh and select a live Treasury or Proposal UTXO.');
      return withEntries(rpc, info, records.slice(1), callback, [...entries, entry]);
    });
  }

  async function build(rpc, signal, { payer, sponsor, coins, programs, signers, outputs, genesis, sequence = 0n, sweep }) {
    const inputs = [...coins.map((entry, i) => ({ ...input(entry, witness(programs[i])), sequence: i === 1 ? sequence : 0n })), input(sponsor)];
    const delta = outputs.reduce((sum, item) => sum + item.value, 0n) - coins.reduce((sum, item) => sum + item.amount, 0n);
    const { estimate } = await rpc.getFeeEstimate();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      signal.throwIfAborted();
      const change = sponsor.amount - delta - fee;
      if (change <= 0n) throw new RequestError(409, 'The separate KAS input cannot pay the principal and fee.');
      const tx = makeTx(inputs, [...outputs.map(item => output(item.script ?? item.address, item.value,
        item.covenantId, item.authorizingInput ?? 0)), output(sweep ?? payer.address, change)], genesis);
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
          const sign = role => sdk.createInputSignature(tx, i, role.key, sdk.SighashType.All);
          return { ...item, signatureScript: program ? witness(program, signers[i].map(sign)) : sign(payer) };
        });
        tx.finalize().free();
        keep = true;
        return { tx, fee: String(fee), mass: String(mass), amount: String(outputs[0]?.value ?? change),
          change: String(change), inputs: inputs.length, outputs: outputs.length + 1 };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Treasury fee estimation did not converge.');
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

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    const store = wallet?.treasury;
    const roles = store ? { founder: wallet, ...store.roles } : {};
    if (store?.uncertain?.length && !['status', 'generate'].includes(action)) {
      for (const row of store.uncertain) {
        const confirmation = await acceptance(rpc, signal, row.txid);
        if (confirmation.state === 'accepted') {
          store.history.push({ ...row, confirmation, state: 'submitted' });
          store.uncertain = [];
          break;
        }
      }
      if (store.uncertain.length) throw new RequestError(409, 'Reconcile the race transaction IDs before continuing.');
    }
    const last = store?.history.at(-1);
    if (last) last.confirmation = await acceptance(rpc, signal, last.txid);
    const live = liveRows(store?.history ?? []);
    const registryGenesis = store?.history.find(row => row.action === 'registry')?.created[0];
    const treasuryGenesis = store?.history.find(row => row.action === 'initialize')?.created[0];
    const treasury = live.find(row => row.name === 'treasury' && row.covenantId === (body?.treasuryId ?? treasuryGenesis?.covenantId));
    const registry = live.find(row => row.name === 'registry' && row.covenantId === (body?.governanceId ?? registryGenesis?.covenantId));
    const proposal = live.find(row => row.name === 'proposal' && row.outpoint === body?.proposal);
    if (['status', 'generate'].includes(action)) {
      const checked = await Promise.all(live.map(row => withProtected(rpc, info, row, (entry, entryRow) =>
        entry ? { ...row, daa: String(entry.blockDaaScore ?? entryRow.daa) } : null)));
      const verified = checked.filter(Boolean);
      return { source, dao: store?.dao, memberKeys: store ? MEMBERS.map(role => store.keys[role]) : [],
        roles: Object.fromEntries(Object.entries(roles).map(([role, payer]) => [role, payer.address])),
        daa: String(info.virtualDaaScore), registryGenesis, treasuryGenesis,
        registry: verified.find(row => row.outpoint === registry?.outpoint),
        treasury: verified.find(row => row.outpoint === treasury?.outpoint), live: verified,
        history: store?.history ?? [], sweeps: store?.sweeps ?? [], uncertain: store?.uncertain ?? [] };
    }
    if (!store) throw new RequestError(409, 'Generate Treasury participants first.');
    if (action === 'sweep') {
      if (!Object.hasOwn(roles, body.role)) throw new RequestError(400, 'Choose a development wallet.');
      return sweep(rpc, info, signal, roles[body.role], store, body.role);
    }
    if (last && last.confirmation?.state !== 'accepted') throw new RequestError(409, 'Wait for the previous transaction to be accepted.');

    if (action === 'race') {
      const competing = body.other ?? body.proposal;
      const drafts = await Promise.allSettled([body.proposal, competing].map((point, index) =>
        run({ action: 'prepare', rpc, info, signal, wallet, body: { ...body, proposal: point,
          payer: index ? 'attacker' : 'executor', plan: index === 1 && body.mode === 'deposit' ? 'deposit' : 'execute' } })));
      try {
        const error = drafts.find(draft => draft.status === 'rejected');
        if (error) throw error.reason;
        const results = await Promise.all(drafts.map(async ({ value: { built, record } }) => {
          try {
            const response = await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
            if (response.transactionId !== record.txid) throw new Error('Unexpected transaction ID.');
            return { state: 'submitted', record };
          } catch (failure) {
            return { state: /Rejected transaction/i.test(String(failure)) ? 'node-rejected' : 'submission-unknown', record };
          }
        }));
        const winner = results.find(row => row.state === 'submitted');
        if (winner) store.history.push({ ...winner.record, state: 'submitted' });
        else store.uncertain = results.filter(row => row.state === 'submission-unknown').map(row => row.record);
        return results;
      } finally {
        for (const draft of drafts) if (draft.status === 'fulfilled') draft.value.built.tx.free();
      }
    }

    const records = [];
    const programs = [];
    const signers = [];
    const outputs = [];
    let payer = wallet;
    let sequence = 0n;
    let genesis = false;
    const fault = action === 'test' ? body.scenario : null;
    const variants = { signer: 'vote', duplicate: 'vote', tally: 'vote', bitmap: 'vote', terms: 'vote',
      reduce: 'deposit', fake: 'execute', early: 'execute', wait: 'execute', active: 'execute', rejected: 'execute',
      recipient: 'execute', overpay: 'execute', underpay: 'execute', drain: 'execute', id: 'execute', omission: 'execute' };
    if (action === 'test' && !Object.hasOwn(variants, fault)) throw new RequestError(400, 'Choose a rejection test.');
    const plan = fault ? variants[fault] : action === 'prepare' ? body.plan : action;
    const put = (program, value, covenantId) => outputs.push({ ...program, value, covenantId });
    const plain = (address, value) => outputs.push({ address, value });
    const spend = (record, program, keys = []) => {
      records.push(record);
      programs.push(program);
      signers.push(keys);
    };
    const govern = (state, route, args, sigs) => compile(store, 'governance', state, signal, route, args, sigs);
    const vault = (state, route) => compile(store, 'treasury', state, signal, route);
    const requireTreasury = () => {
      if (!treasury || treasury.outpoint !== body.treasury) throw new RequestError(409, 'Refresh and select the current Treasury.');
    };
    const requireProposal = () => {
      if (!proposal) throw new RequestError(409, 'Select a live Proposal.');
    };
    const member = MEMBERS.indexOf(body.member);
    const initial = { name: 'registry', kind: 0, dao: store.dao, id: EMPTY, target: EMPTY,
      recipient: store.keys.founder, amount: 0, description: EMPTY, close: 0, delay: 0, yes: 0, no: 0, bitmap: 0 };

    if (plan === 'registry' || plan === 'cloneregistry') {
      if (plan === 'registry' && registryGenesis) throw new RequestError(409, 'Governance already exists.');
      put(await govern(initial), RESERVE);
      genesis = true;
    } else if (plan === 'initialize' || plan === 'clonetreasury') {
      if (!registry) throw new RequestError(409, 'Initialize registered governance first.');
      if (plan === 'initialize' && treasuryGenesis) throw new RequestError(409, 'Treasury already exists.');
      const amount = BigInt(integer(body.amount, MAX));
      if (amount < CARRIER) throw new RequestError(400, 'Fund a Treasury with at least 1 KAS.');
      put(await vault({ name: 'treasury', dao: store.dao, governanceId: registry.covenantId,
        template: registry.template, span: registry.span }), amount);
      genesis = true;
    } else if (plan === 'deposit') {
      requireTreasury();
      const amount = BigInt(integer(body.amount, MAX));
      const total = BigInt(treasury.kas) + amount;
      if (total > MAX) throw new RequestError(400, 'Maximum Treasury balance is 100 KAS.');
      spend(treasury, await vault(treasury, 'deposit'));
      put(await vault(treasury), fault === 'reduce' ? BigInt(treasury.kas) - 1n : total, treasury.covenantId);
    } else if (plan === 'propose') {
      requireTreasury();
      if (!registry || registry.covenantId !== treasury.governanceId || member < 0) {
        throw new RequestError(409, 'Choose an authorized member and the Treasury linked to its Governance.');
      }
      const role = body.recipient;
      if (!['recipient', 'founder', 'alice', 'bob', 'carol'].includes(role)) throw new RequestError(400, 'Choose a recipient.');
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const text = typeof body.description === 'string' ? body.description.trim() : '';
      if (!title || title.length > 80 || text.length > 500) throw new RequestError(400, 'Provide a title and a description within range.');
      const close = body.close === true ? 1 : 0;
      const amount = close ? Number(treasury.kas) : integer(body.amount, MAX);
      if (amount < Number(CARRIER)) throw new RequestError(400, 'Minimum payment is 1 KAS.');
      const delay = integer(body.delay, 10000, false);
      const digest = createHash('sha256').update(JSON.stringify(['kaspa-dapp-treasury/v1', title, text])).digest('hex');
      const state = { ...initial, name: 'proposal', kind: 1, id: registry.outpoint.split(':')[0], target: treasury.covenantId,
        recipient: store.keys[role], amount, description: digest, close, delay, title, text, recipientRole: role };
      spend(registry, await govern(registry, 'propose',
        [state.target, state.recipient, amount, digest, close, delay, member], 1), [roles[body.member]]);
      put(await govern(registry), RESERVE, registry.covenantId);
      put(await govern(state), RESERVE, registry.covenantId);
    } else if (plan === 'vote') {
      requireProposal();
      const choice = integer(body.choice, 1, false);
      if (member < 0 || proposal.yes >= 2 || proposal.no >= 2) throw new RequestError(409, 'Choose an active proposal and registered voter.');
      const bit = 2 ** member;
      if (!fault && proposal.bitmap & bit) throw new RequestError(409, 'This member has already voted.');
      const next = { ...proposal, yes: proposal.yes + choice + (fault === 'tally' ? 1 : 0),
        no: proposal.no + 1 - choice, bitmap: fault === 'bitmap' ? 0 : proposal.bitmap + bit,
        amount: proposal.amount + (fault === 'terms' ? 1 : 0) };
      spend(proposal, await govern(proposal, 'vote', [member, choice], 1),
        [fault === 'signer' ? roles.attacker : roles[body.member]]);
      put(await govern(next), RESERVE, proposal.covenantId);
    } else if (plan === 'execute') {
      requireTreasury();
      requireProposal();
      if (!fault && (proposal.yes !== 2 || proposal.target !== treasury.covenantId || proposal.covenantId !== treasury.governanceId)) {
        throw new RequestError(409, 'The Proposal is not approved for this Treasury.');
      }
      const amount = BigInt(proposal.amount);
      const remaining = BigInt(treasury.kas) - amount;
      if (proposal.close ? remaining !== 0n : remaining < CARRIER) throw new RequestError(409, 'Treasury funds cannot cover this Proposal.');
      sequence = fault === 'early' ? 0n : BigInt(proposal.delay);
      payer = roles.executor;
      spend(treasury, await vault(treasury, 'pay'));
      spend(proposal, await govern(proposal, 'execute'));
      if (!proposal.close && fault !== 'omission') {
        put(await vault(treasury), remaining - (fault === 'drain' ? 1n : 0n),
          fault === 'id' ? 'aa'.repeat(32) : treasury.covenantId);
      }
      plain(roles[fault === 'recipient' ? 'attacker' : proposal.recipientRole].address,
        amount + (fault === 'overpay' ? 1n : fault === 'underpay' ? -1n : 0n));
      plain(wallet.address, RESERVE);
    } else if (plan === 'retire') {
      requireProposal();
      if (proposal.no !== 2) throw new RequestError(409, 'Only rejected proposals can be retired.');
      spend(proposal, await govern(proposal, 'retireRejected'));
      plain(wallet.address, RESERVE);
    } else if (plan === 'retireregistry') {
      if (!registry || live.some(row => (row.name === 'treasury' && row.governanceId === registry.covenantId) ||
          (row.name === 'proposal' && row.covenantId === registry.covenantId))) {
        throw new RequestError(409, 'Resolve proposals and close the Treasury before retiring its registry.');
      }
      spend(registry, await govern(registry, 'retireRegistry', [], 2), [roles.alice, roles.bob]);
      plain(wallet.address, RESERVE);
    } else {
      throw new RequestError(404, 'Unknown Treasury action.');
    }

    if (action === 'prepare') payer = roles[body.payer];
    const delta = outputs.reduce((sum, row) => sum + row.value, 0n) - records.reduce((sum, row) => sum + BigInt(row.kas), 0n);
    return withEntries(rpc, info, records, coins => withFunds(rpc, info, payer, delta > 0n ? delta : 0n, async sponsor => {
      if (plan === 'execute') {
        const ready = coins[1].blockDaaScore + BigInt(proposal.delay);
        if (!fault && info.virtualDaaScore < ready) throw new RequestError(409, 'The approved execution delay has not elapsed.');
        if (fault === 'wait' && info.virtualDaaScore + 100n >= ready) {
          throw new RequestError(409, 'Choose a freshly approved Proposal with at least 100 DAA remaining.');
        }
      }
      const built = await build(rpc, signal, { payer, sponsor, coins, programs, signers, outputs, genesis, sequence });
      const created = outputs.map(({ value, call, bytecode, ...item }, index) => ({ ...item,
        outpoint: built.tx.id + ':' + index, kas: String(value), covenantId: genesis && index === 0
          ? genesisId(built.tx) : item.covenantId ?? null, ...(bytecode ? { scriptBytes: bytecode.length / 2 } : {}),
      }));
      const record = fundingRecord(built, { action: plan, spent: records.map(row => row.outpoint), feeInput: inputId(sponsor),
        mass: built.mass, inputCount: built.inputs, outputCount: built.outputs, created, proposalId: proposal?.id,
        previousTreasury: plan === 'execute' || plan === 'deposit' ? treasury.kas : undefined,
        payment: plan === 'execute' ? proposal.amount : undefined,
        executor: plan === 'execute' ? payer.address : undefined,
      });
      if (action === 'prepare') return { built, record };
      if (!fault) return broadcast(rpc, signal, built, store.history, record);
      try {
        await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
      } catch (error) {
        if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: record.txid,
          reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
        throw error;
      } finally {
        built.tx.free();
      }
      throw new RequestError(502, 'Unexpected acceptance of an invalid Treasury transaction.');
    }));
  };
}
