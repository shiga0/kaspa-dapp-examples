import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';
import { createGameTransactions } from '../../shared/transactions.mjs';
import { winningLines, nextBoard, readBoard } from './board.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/board.sil', import.meta.url), 'utf8');
const markers = [PLACEHOLDER, '41' + Buffer.from(Array.from({ length: 64 }, (_, i) => 65 + i)).toString('hex') + '01'];
const principal = 3n * CARRIER;
const gameBudget = 30;
const rolesToGenerate = ['x', 'o', 'executor', 'attacker'];

export function createGame({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Tic-Tac-Toe' });
  const fail = (status, message) => { throw new RequestError(status, message); };
  function integer(value, min, max) {
    if (typeof value !== 'string' || !/^(0|[1-9]\d{0,4})$/.test(value) || Number(value) < min || Number(value) > max) {
      fail(400, 'Enter an integer within the supported range.');
    }
    return Number(value);
  }

  function generate(wallet) {
    if (wallet.tictactoe) return;
    const roles = {};
    try {
      for (const role of rolesToGenerate) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ owner: wallet, ...roles }).map(([role, actor]) => [role, publicKey(actor)]));
      if (new Set(Object.values(keys)).size !== Object.keys(keys).length) throw new Error('Game keys must be distinct.');
      wallet.tictactoe = { roles, keys, history: [], sweeps: [] };
    } catch (error) {
      for (const actor of Object.values(roles)) actor.key.free();
      throw error;
    }
  }

  async function compile(store, state, signal, route, args = [], signatures = 0) {
    const result = await compileAsset(compiler, {
      parameters: [store.keys.owner, store.keys.x, store.keys.o, state.delay, state.id, state.board, state.turn, state.moves, state.result],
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
    signatures.forEach((signature, i) => {
      const marker = markers[i];
      if (!call.includes(marker) || call.indexOf(marker) !== call.lastIndexOf(marker)) throw new Error('Unexpected game ABI.');
      call = call.replace(marker, signature);
    });
    const builder = sdk.ScriptBuilder.fromScript(program.bytecode);
    try { return builder.encodePayToScriptHashSignatureScript(call); } finally { builder.free(); }
  }

  const { build, sweep } = createGameTransactions({ sdk, RequestError, fail, withFunds, inputId, getFaucet, input, output,
    makeTx, witness, broadcast, fundingRecord, computeBudget: gameBudget });

  const probes = {
    wrongturn: 'move', attacker: 'move', range: 'move', occupied: 'move', multiple: 'move',
    rollback: 'move', count: 'move', winner: 'move', id: 'move', game: 'move', drain: 'move', omission: 'move',
    terminal: 'move', early: 'timeout', zero: 'timeout', disabled: 'timeout', unilateral: 'cancel',
  };

  async function prepare({ rpc, info, signal, store, roles, active, plan, body, fault, sponsorRole = 'executor' }) {
    const payer = roles[plan === 'create' ? 'owner' : sponsorRole];
    let program, sequence = 0n;
    let signers = [];
    const outputs = [];
    async function invoke(route, args, names) {
      signers = names.map(name => roles[name]);
      program = await compile(store, active.state, signal, route, args, names.length);
    }
    async function successor(state, amount) {
      const { address, script, bytecode } = await compile(store, state, signal);
      outputs.push({ address, script, state, bytes: bytecode.length / 2, value: amount,
        covenantId: fault === 'id' ? 'ab'.repeat(32) : active?.covenantId });
    }

    if (plan === 'create') {
      if (active) fail(409, 'Finish or recover the current game first.');
      const state = { id: randomBytes(32).toString('hex'), delay: integer(body.delay, 1, 10000), board: 0, turn: 1, moves: 0, result: 0 };
      await successor(state, principal);
    } else {
      if (!active || active.outpoint !== body.outpoint) fail(409, 'Refresh and select the current outpoint.');
      const { state } = active;
      const value = BigInt(active.kas);
      if (plan === 'move') {
        const cell = integer(body.cell, 0, 8);
        const occupied = readBoard(state.board)[cell] !== 0;
        if (occupied !== (fault === 'occupied') || Boolean(state.result) !== (fault === 'terminal')) {
          fail(409, 'Choose a cell and game state suitable for this action.');
        }
        const player = state.turn === 1 ? 'x' : 'o';
        const signer = fault === 'wrongturn' ? (player === 'x' ? 'o' : 'x') : fault === 'attacker' ? 'attacker' : player;
        await invoke('move', [fault === 'range' ? 9 : cell], [signer]);
        const next = nextBoard(state, cell);
        if (fault === 'multiple') {
          const extra = readBoard(next.board).indexOf(0);
          if (extra < 0) fail(409, 'Use a board with two empty cells.');
          next.board += state.turn * 3 ** extra;
        }
        if (fault === 'rollback') next.board = state.board;
        if (fault === 'count') next.moves += 1;
        if (fault === 'winner') next.result = next.result === 1 ? 2 : 1;
        if (fault === 'game') next.id = 'cd'.repeat(32);
        if (fault === 'omission') outputs.push({ address: roles.owner.address, value });
        else await successor(next, value - (fault === 'drain' ? CARRIER : 0n));
      } else {
        if (Boolean(state.result) !== (plan === 'close')) fail(409, 'Choose the exit appropriate for this game state.');
        if (plan === 'cancel' && !fault && !(body.x === true && body.o === true)) fail(409, 'Both players must approve cancellation.');
        await invoke(plan, [], plan === 'cancel' ? ['x', fault === 'unilateral' ? 'x' : 'o'] : ['owner']);
        if (plan === 'timeout') sequence = fault === 'zero' ? 0n : fault === 'disabled' ? 1n << 63n : BigInt(state.delay);
        outputs.push({ address: roles.owner.address, value });
      }
    }
    const execute = coin => withFunds(rpc, info, payer, coin ? 0n : principal, async sponsor => {
      if (plan === 'timeout') {
        const remaining = coin.blockDaaScore + BigInt(active.state.delay) - info.virtualDaaScore;
        if (!fault && remaining > 0n) fail(409, 'The relative DAA lower bound has not elapsed.');
        if (fault === 'early' && remaining < 60n) fail(409, 'Use a recent state with at least 60 DAA remaining.');
      }
      const built = await build(rpc, signal, { payer, sponsor, coin, program, signers, outputs, genesis: plan === 'create', sequence });
      const created = outputs.map(({ value, ...item }, index) => ({ ...item, outpoint: built.tx.id + ':' + index,
        kas: String(value), covenantId: plan === 'create' ? genesisId(built.tx) : item.covenantId ?? null }));
      const record = fundingRecord(built, { action: plan, spent: active?.outpoint, gameId: active?.state.id ?? created[0].state.id,
        feeInput: inputId(sponsor), created, previous: active?.state, mass: built.mass, inputCount: built.inputCount,
        outputCount: built.outputCount, computeBudget: gameBudget });
      return { built, record };
    });
    return active ? withProtected(rpc, info, active, coin => {
      if (!coin) fail(409, 'The referenced state UTXO is no longer live.');
      return execute(coin);
    }) : execute(null);
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    const store = wallet?.tictactoe;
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
      return { source, winningLines, keys: store?.keys, daa: String(info.virtualDaaScore), live,
        roles: Object.fromEntries(Object.entries(roles).map(([name, actor]) => [name, actor.address])),
        history: store?.history ?? [], sweeps: store?.sweeps ?? [], uncertain: store?.uncertain ?? [] };
    }
    if (!store) fail(409, 'Generate the participants first.');
    if (store.uncertain?.length || last && last.confirmation?.state !== 'accepted') fail(409, 'Wait for acceptance or reconcile the submitted transaction.');
    if (action === 'sweep') {
      if (active || !Object.hasOwn(roles, body.role)) fail(409, 'Close the game and choose a development wallet.');
      return sweep(rpc, info, signal, store, roles[body.role], body.role);
    }
    const options = { rpc, info, signal, store, roles, active, body };
    if (action === 'race') {
      const modes = { movemove: ['move', 'move'], movetimeout: ['move', 'timeout'], cancelmove: ['cancel', 'move'] };
      if (!Object.hasOwn(modes, body.mode)) fail(400, 'Choose an available competition.');
      const drafts = await Promise.allSettled(modes[body.mode].map((plan, index) => prepare({
        ...options, plan, sponsorRole: index ? 'attacker' : 'executor',
        body: index && body.mode === 'movemove' ? { ...body, cell: body.other } : body,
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
    const fault = action === 'test' ? body.scenario : null;
    if (action === 'test' && !Object.hasOwn(probes, fault)) fail(400, 'Choose a rejection probe.');
    const { built, record } = await prepare({ ...options, plan: fault ? probes[fault] : action, fault });
    if (!fault) return broadcast(rpc, signal, built, store.history, record);
    try {
      await withNode(client => client.submitTransaction({ transaction: built.tx, allowOrphan: false }));
    } catch (error) {
      if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: record.txid,
        reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
      throw new RequestError(502, 'Could not establish a node rejection.');
    } finally {
      built.tx.free();
    }
    store.history.push({ ...record, state: 'submitted' });
    fail(502, 'Unexpected acceptance. Refresh and reconcile the transaction.');
  };
}
