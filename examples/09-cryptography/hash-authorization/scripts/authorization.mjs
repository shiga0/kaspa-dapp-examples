import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';
import { createGameTransactions } from '../../../08-games/shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/authorization.sil', import.meta.url), 'utf8');
const domain = '4b415350412d484101';
const principal = 3n * CARRIER;
const hash = value => createHash('sha256').update(Buffer.from(value, 'hex')).digest('hex');
const members = ['executor', 'owner', 'attacker', 'recipient'];

export function createAuthorization({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, withNode, getFaucet }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Hash Authorization' });
  const fail = (status, message) => { throw new RequestError(status, message); };
  function hex(value) {
    if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) fail(400, 'Enter exactly 32 lowercase hexadecimal bytes.');
    return value;
  }
  function generate(wallet) {
    if (wallet.authorization) return;
    const roles = {};
    try {
      for (const name of members.filter(name => name !== 'owner')) roles[name] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ owner: wallet, ...roles }).map(([name, actor]) => [name, publicKey(actor)]));
      if (new Set(Object.values(keys)).size !== Object.keys(keys).length) throw new Error('Authorization keys must be distinct.');
      const context = randomBytes(32).toString('hex');
      const leaves = members.map(name => hash('00' + context + keys[name]));
      const uncle = hash('01' + leaves[2] + leaves[3]);
      const root = hash('01' + hash('01' + leaves[0] + leaves[1]) + uncle);
      wallet.authorization = { keys, roles, context, root, leaves, proof: { sibling: leaves[0], uncle, directions: 1 }, history: [], sweeps: [] };
    } catch (error) {
      for (const actor of Object.values(roles)) actor.key.free();
      throw error;
    }
  }

  async function compile(store, state, signal, route, args = []) {
    const result = await compileAsset(compiler, { parameters: [
      store.keys.owner, store.keys.recipient, store.context, state.root, state.commitment, domain, '00', '01', state.delay,
    ], route, args }, signal);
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
      if (!call.includes(PLACEHOLDER) || call.indexOf(PLACEHOLDER) !== call.lastIndexOf(PLACEHOLDER)) throw new Error('Unexpected authorization ABI.');
      call = call.replace(PLACEHOLDER, signatures[0]);
    }
    const builder = sdk.ScriptBuilder.fromScript(program.bytecode);
    try { return builder.encodePayToScriptHashSignatureScript(call); } finally { builder.free(); }
  }
  const { build, sweep } = createGameTransactions({ sdk, RequestError, fail, withFunds, inputId, getFaucet, input, output,
    makeTx, witness, broadcast, fundingRecord });

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    const store = wallet?.authorization;
    const roles = store ? { owner: wallet, ...store.roles } : {};
    const last = store?.history.at(-1);
    if (last && last.confirmation?.state !== 'accepted') last.confirmation = await acceptance(rpc, signal, last.txid);
    const active = store?.history.findLast(row => row.confirmation?.state === 'accepted')?.created.find(item => item.state);
    if (['status', 'generate'].includes(action)) {
      const live = active ? await withProtected(rpc, info, active, coin => coin ? {
        ...active, readyDaa: String(coin.blockDaaScore + BigInt(active.state.delay)),
      } : null) : null;
      return { source, domain, context: store?.context, root: store?.root, keys: store?.keys, leaves: store?.leaves,
        proof: store?.proof, daa: String(info.virtualDaaScore), live, history: store?.history ?? [], sweeps: store?.sweeps ?? [],
        roles: Object.fromEntries(Object.entries(roles).map(([name, actor]) => [name, actor.address])) };
    }
    if (!store) fail(409, 'Generate the participants first.');
    if (last && last.confirmation?.state !== 'accepted') fail(409, 'Wait for acceptance or reconcile the submitted transaction.');
    if (action === 'sweep') {
      if (active || !Object.hasOwn(roles, body.role)) fail(409, 'Close authorization and choose a development wallet.');
      return sweep(rpc, info, signal, store, roles[body.role], body.role);
    }

    const faults = ['secret', 'path', 'direction', 'recipient', 'amount', 'signature', 'early', 'zero', 'disabled'];
    const fault = action === 'test' ? body.scenario : null;
    if (action === 'test' && !faults.includes(fault)) fail(400, 'Choose a rejection test.');
    const plan = fault ? ['early', 'zero', 'disabled'].includes(fault) ? 'recover' : 'redeem' : action;
    const payer = plan === 'create' ? wallet : roles.executor;
    let program, successor, outputEntry, sequence = 0n;
    if (plan === 'create') {
      if (active) fail(409, 'Close the current authorization first.');
      const delay = Number(body.delay);
      if (!Number.isInteger(delay) || delay < 1 || delay > 10000) fail(400, 'Enter a delay between 1 and 10000 DAA.');
      successor = { delay, root: store.root, commitment: hex(body.commitment) };
      const { address, script, bytecode } = await compile(store, successor, signal);
      outputEntry = { address, script, value: principal, bytes: bytecode.length / 2 };
    } else {
      if (!active || body.outpoint !== active.outpoint) fail(409, 'Refresh and select the current authorization.');
      if (plan === 'redeem') {
        const secret = hex(body.secret);
        if (hash(domain + store.context + secret) !== active.state.commitment) fail(422, 'The opening does not match the commitment.');
        const { sibling, uncle, directions } = body.proof ?? store.proof;
        if (typeof directions !== 'number' || !Number.isInteger(directions) || directions < 0 || directions > 3) fail(400, 'Invalid fixed-depth proof.');
        program = await compile(store, active.state, signal, 'redeem', [
          fault === 'secret' ? flip(secret) : secret, fault === 'path' ? flip(hex(sibling)) : hex(sibling),
          hex(uncle), fault === 'direction' ? directions ^ 1 : directions,
        ]);
        outputEntry = { address: roles[fault === 'recipient' ? 'attacker' : 'recipient'].address,
          value: principal - (fault === 'amount' ? CARRIER : 0n) };
      } else {
        sequence = fault === 'zero' ? 0n : fault === 'disabled' ? 1n << 63n : BigInt(active.state.delay);
        program = await compile(store, active.state, signal, 'recover');
        outputEntry = { address: wallet.address, value: principal };
      }
    }

    const submit = coin => withFunds(rpc, info, payer, coin ? 0n : principal, async sponsor => {
      if (plan === 'recover') {
        const remaining = coin.blockDaaScore + BigInt(active.state.delay) - info.virtualDaaScore;
        if (!fault && remaining > 0n) fail(409, 'The relative recovery delay has not elapsed.');
        if (fault === 'early' && remaining < 60n) fail(409, 'Use a recently committed UTXO with 60 DAA remaining.');
      }
      const built = await build(rpc, signal, { payer, sponsor, coin, program, sequence,
        signers: program ? [fault === 'signature' ? roles.attacker : wallet] : [],
        outputs: [outputEntry], genesis: plan === 'create' });
      const record = fundingRecord(built, { action: plan, spent: active?.outpoint, feeInput: inputId(sponsor),
        mass: built.mass, inputCount: built.inputCount, outputCount: built.outputCount, computeBudget: 30,
        created: [{ address: outputEntry.address, script: outputEntry.script, bytes: outputEntry.bytes,
          outpoint: built.tx.id + ':0', kas: String(outputEntry.value), state: successor,
          covenantId: successor ? genesisId(built.tx) : null }] });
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
      fail(502, 'Unexpected acceptance. Refresh and reconcile.');
    });
    return active ? withProtected(rpc, info, active, coin => {
      if (!coin) fail(409, 'The current authorization UTXO is unavailable.');
      return submit(coin);
    }) : submit(null);
  };
}

function flip(value) {
  return (value.startsWith('00') ? '01' : '00') + value.slice(2);
}
