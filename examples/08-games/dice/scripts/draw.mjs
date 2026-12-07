import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';
import { createGameTransactions } from '../../shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/draw.sil', import.meta.url), 'utf8');
const empty = '00'.repeat(32);
const principal = 3n * CARRIER;
const profiles = {
  dice: { members: ['alice', 'bob'], faces: 6, domain: '4b415350412d444901' },
  lottery: { members: ['alice', 'bob', 'carol'], faces: 3, domain: '4b415350412d4c4f01' },
};

export function createDraw({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Random Draw' });
  const fail = (status, message) => { throw new RequestError(status, message); };
  function hex(value, bytes) {
    if (typeof value !== 'string' || value.length !== bytes * 2 || !/^[0-9a-f]+$/.test(value)) fail(400, 'Invalid fixed-width hexadecimal input.');
    return value;
  }
  function generate(wallet, sample, profile) {
    wallet.draw ??= {};
    if (wallet.draw[sample]) return;
    const roles = {};
    try {
      for (const role of [...profile.members, 'executor', 'attacker']) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ owner: wallet, ...roles }).map(([name, actor]) => [name, publicKey(actor)]));
      if (new Set(Object.values(keys)).size !== Object.keys(keys).length) throw new Error('Draw keys must be distinct.');
      wallet.draw[sample] = { roles, keys, history: [], sweeps: [] };
    } catch (error) {
      for (const actor of Object.values(roles)) actor.key.free();
      throw error;
    }
  }

  async function compile(store, profile, state, signal, route, args = [], signatures = 0) {
    const result = await compileAsset(compiler, {
      parameters: [store.keys.owner, store.keys.alice, store.keys.bob, store.keys.carol ?? store.keys.owner, profile.domain,
        profile.members.length, profile.faces, state.delay, state.id, ...state.hashes, state.registered, state.committed,
        state.revealed, state.total, state.phase],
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
    if (signatures.length) {
      if (!call.includes(PLACEHOLDER) || call.indexOf(PLACEHOLDER) !== call.lastIndexOf(PLACEHOLDER)) throw new Error('Unexpected draw ABI.');
      call = call.replace(PLACEHOLDER, signatures[0]);
    }
    const builder = sdk.ScriptBuilder.fromScript(program.bytecode);
    try { return builder.encodePayToScriptHashSignatureScript(call); } finally { builder.free(); }
  }
  const { build, sweep } = createGameTransactions({ sdk, RequestError, fail, withFunds, inputId, getFaucet, input, output,
    makeTx, witness, broadcast, fundingRecord });

  async function prepare({ rpc, info, signal, store, profile, roles, active, plan, body, fault, sponsorRole = 'executor' }) {
    const payer = roles[plan === 'create' ? 'owner' : sponsorRole];
    let program, sequence = 0n;
    let signers = [];
    const outputs = [];
    async function invoke(route, args, role) {
      signers = role ? [roles[role]] : [];
      program = await compile(store, profile, active.state, signal, route, args, signers.length);
    }
    async function successor(state) {
      const { address, script, bytecode } = await compile(store, profile, state, signal);
      outputs.push({ address, script, state, bytes: bytecode.length / 2, value: principal, covenantId: active?.covenantId });
    }

    if (plan === 'create') {
      if (active) fail(409, 'Finish the active round first.');
      const delay = Number(body.delay);
      if (!Number.isInteger(delay) || delay < 1 || delay > 10000) fail(400, 'Enter a delay between 1 and 10000 DAA.');
      const lottery = profile.members.length === 3;
      await successor({ id: randomBytes(32).toString('hex'), delay, hashes: [empty, empty, empty],
        registered: lottery ? 0 : 3, committed: 0, revealed: 0, total: 0, phase: lottery ? 0 : 1 });
    } else {
      if (!active || active.outpoint !== body.outpoint) fail(409, 'Refresh and select the current outpoint.');
      const { state } = active;
      const member = profile.members.indexOf(body.member);
      if (['register', 'commit', 'reveal'].includes(plan) && member < 0) fail(400, 'Choose a participant.');
      const bit = 2 ** member;
      if (plan === 'register') {
        const duplicate = Boolean(state.registered & bit);
        if (state.phase !== 0 || profile.members.length !== 3 || duplicate !== (fault === 'duplicate')) fail(409, 'Registration is unavailable for this seat.');
        await invoke('register', [member, fault === 'ticket' ? 4 : member + 1], body.member);
        await successor({ ...state, registered: state.registered | bit });
      } else if (plan === 'seal') {
        if (state.phase !== 0 || state.registered !== 7) fail(409, 'Wait for all three tickets.');
        await invoke('seal', [], 'owner');
        await successor({ ...state, phase: 1 });
      } else if (plan === 'commit') {
        if (state.phase !== 1 || !(state.registered & bit) || state.committed & bit) fail(409, 'This seat cannot commit in the current state.');
        const digest = hex(body.digest, 32);
        await invoke('commit', [member, digest], body.member);
        await successor({ ...state, committed: state.committed | bit, hashes: state.hashes.map((old, i) => i === member ? digest : old) });
      } else if (plan === 'open') {
        if (state.phase !== 1 || state.committed !== state.registered) fail(409, 'Wait for all commitments.');
        await invoke('openReveal', []);
        await successor({ ...state, phase: 2 });
      } else if (plan === 'reveal') {
        if (state.phase !== 2 || !(state.committed & bit) || state.revealed & bit) fail(409, 'This seat cannot reveal in the current state.');
        const share = hex(body.share, 1);
        const salt = hex(body.salt, 32);
        const value = Number.parseInt(share, 16);
        if (value >= profile.faces) fail(400, 'The share is outside the permitted range.');
        const digest = createHash('sha256').update(Buffer.from(profile.domain + state.id + store.keys[body.member] + share + salt, 'hex')).digest('hex');
        if (digest !== state.hashes[member]) fail(422, 'The opening does not match the commitment.');
        await invoke('reveal', [member, fault === 'share' ? (value === 0 ? '01' : '00') : share,
          fault === 'salt' ? (salt.startsWith('00') ? '01' : '00') + salt.slice(2) : salt], fault === 'signer' ? 'attacker' : body.member);
        await successor({ ...state, revealed: state.revealed | bit, total: (state.total + value + (fault === 'result' ? 1 : 0)) % profile.faces });
      } else if (plan === 'resolve') {
        if (state.phase !== 2 || state.revealed !== state.registered) fail(409, 'Wait for all openings.');
        await invoke('resolve', []);
        await successor({ ...state, phase: 3 });
      } else {
        if ((plan === 'close') !== (state.phase === 3)) fail(409, 'Choose the exit appropriate for this round.');
        if (plan === 'refund') sequence = BigInt(state.delay);
        await invoke(plan, [], 'owner');
        outputs.push({ address: roles.owner.address, value: principal });
      }
    }
    const assemble = coin => withFunds(rpc, info, payer, coin ? 0n : principal, async sponsor => {
      if (plan === 'refund' && info.virtualDaaScore < coin.blockDaaScore + BigInt(active.state.delay)) fail(409, 'The relative DAA lower bound has not elapsed.');
      const built = await build(rpc, signal, { payer, sponsor, coin, program, signers, outputs, genesis: plan === 'create', sequence });
      const created = outputs.map(({ value, ...item }, index) => ({ ...item, outpoint: built.tx.id + ':' + index,
        kas: String(value), covenantId: plan === 'create' ? genesisId(built.tx) : item.covenantId ?? null }));
      const record = fundingRecord(built, { action: plan, spent: active?.outpoint, feeInput: inputId(sponsor), created,
        previous: active?.state, mass: built.mass, inputCount: built.inputCount, outputCount: built.outputCount, computeBudget: 30 });
      return { built, record };
    });
    return active ? withProtected(rpc, info, active, coin => {
      if (!coin) fail(409, 'The referenced state UTXO is no longer live.');
      return assemble(coin);
    }) : assemble(null);
  }

  const probes = { duplicate: 'register', ticket: 'register', share: 'reveal', salt: 'reveal', signer: 'reveal', result: 'reveal' };
  return async function run({ sample, action, rpc, info, signal, wallet, body }) {
    const profile = profiles[sample];
    if (action === 'generate') generate(wallet, sample, profile);
    const store = wallet?.draw?.[sample];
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
      return { source, ...profile, keys: store?.keys, daa: String(info.virtualDaaScore), live,
        roles: Object.fromEntries(Object.entries(roles).map(([name, actor]) => [name, actor.address])),
        history: store?.history ?? [], sweeps: store?.sweeps ?? [], uncertain: store?.uncertain ?? [] };
    }
    if (!store) fail(409, 'Generate the participants first.');
    if (store.uncertain?.length || last && last.confirmation?.state !== 'accepted') fail(409, 'Wait for acceptance or reconcile the submitted transaction.');
    if (action === 'sweep') {
      if (active || !Object.hasOwn(roles, body.role)) fail(409, 'Close the round and choose a development wallet.');
      return sweep(rpc, info, signal, store, roles[body.role], body.role);
    }
    const options = { rpc, info, signal, store, profile, roles, active, body };
    if (action === 'race') {
      const plan = sample === 'lottery' ? 'register' : 'reveal';
      const drafts = await Promise.allSettled([body.member, sample === 'lottery' ? body.other : body.member].map((member, index) =>
        prepare({ ...options, body: { ...body, member }, plan, sponsorRole: index ? 'attacker' : 'executor' })));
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
    const fault = action === 'test' ? body.scenario : null;
    if (action === 'test' && !Object.hasOwn(probes, fault)) fail(400, 'Choose a rejection probe.');
    const { built, record } = await prepare({ ...options, plan: fault ? probes[fault] : action, fault });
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
