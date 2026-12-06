import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/ticket.sil', import.meta.url), 'utf8');
const metadata = readFileSync(new URL('../metadata.json', import.meta.url), 'utf8');
const metadataHash = createHash('sha256').update(metadata).digest('hex');
const ROLES = ['organizer', 'alice', 'bob', 'validator'];

export function createTicket({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Ticket' });

  function generate(wallet) {
    if (wallet.ticket) return;
    const roles = {};
    try {
      for (const role of ROLES.slice(1)) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ organizer: wallet, ...roles }).map(([role, payer]) =>
        [role, publicKey(payer)]));
      if (new Set(Object.values(keys)).size !== ROLES.length) throw new Error('Participant keys must be distinct.');
      wallet.ticket = { roles, keys, assets: [], sweeps: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  async function artifact(state, signal) {
    const compiled = await compileAsset(compiler, state, signal);
    const builder = sdk.ScriptBuilder.fromScript(compiled.bytecode);
    const script = builder.createPayToScriptHashScript();
    const address = sdk.addressFromScriptPublicKey(script, 'devnet');
    try {
      return { ...compiled, address: address.toString(), script: { version: script.version, script: script.script } };
    } finally {
      address.free();
      script.free();
      builder.free();
    }
  }

  const second = '41' + Array.from({ length: 64 }, (_, i) => (i + 65).toString(16).padStart(2, '0')).join('') + '01';

  function unlock(current, owner, validator = second) {
    const call = current.call.replace(PLACEHOLDER, owner).replace(second, validator);
    const builder = sdk.ScriptBuilder.fromScript(current.bytecode);
    try {
      return builder.encodePayToScriptHashSignatureScript(call);
    } finally {
      builder.free();
    }
  }

  async function build(rpc, signal, { payer, sponsor, entry, current, outputs, id,
    genesis = false, redeem = false, feeBump = 0n, fixedFee, destination = payer.address }) {
    const inputs = entry ? [input(entry, unlock(current, PLACEHOLDER)), input(sponsor)] : [input(sponsor)];
    const additional = BigInt(outputs.length - Number(Boolean(entry))) * CARRIER;
    const { estimate } = await rpc.getFeeEstimate();
    signal.throwIfAborted();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = fixedFee ?? 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      const change = sponsor.amount - fee - additional;
      if (change <= 0n) throw new RequestError(409, 'A separate KAS input must cover collateral and fees.');
      const tx = makeTx(inputs, [...outputs.map(item => output(item.script, item.value, id)),
        output(destination, change)], genesis);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate + feeBump;
        if (fixedFee === undefined && required > fee) {
          fee = required;
          continue;
        }
        const sponsorSignature = sign(tx, inputs.length - 1, payer.key);
        const signed = inputs.map((item, index) => ({ ...item, signatureScript: index === inputs.length - 1
          ? sponsorSignature : unlock(current, redeem ? PLACEHOLDER : sign(tx, 0, payer.key)) }));
        tx.inputs = signed;
        tx.finalize().free();
        const actualMass = sdk.calculateTransactionMass('devnet', tx, 0);
        keep = true;
        return { tx, signed, current, mass: String(actualMass), fee: String(fee), amount: String(outputs[0]?.value ?? change), change: String(change) };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Unable to calculate a fee within the supported transaction mass.');
  }

  function sign(tx, index, key) {
    return sdk.createInputSignature(tx, index, key, sdk.SighashType.All);
  }

  function seal(built, owner, validator) {
    built.tx.inputs = [{ ...built.signed[0], signatureScript: unlock(built.current, owner, validator) }, built.signed[1]];
    built.tx.finalize().free();
  }

  function genesisProof(genesis) {
    const [transactionId, index] = genesis.feeInput.split(':');
    const tx = makeTx([{ previousOutpoint: { transactionId, index: Number(index) }, sequence: 0n,
      sigOpCount: 0, computeBudget: BUDGET, signatureScript: '' }],
    [output(genesis.script, CARRIER)], true, false);
    try {
      return genesisId(tx) === genesis.covenantId;
    } finally {
      tx.free();
    }
  }

  function contract(store, owner, used = 0, extra = {}) {
    return { owner, used, validator: store.keys.validator, event: store.event, metadata: metadataHash, ...extra };
  }

  async function status(rpc, info, signal, wallet, verify = false) {
    const store = wallet?.ticket;
    const roles = store ? Object.fromEntries(Object.entries({ organizer: wallet, ...store.roles }).map(([role, value]) =>
      [role, { address: value.address, publicKey: store.keys[role] }])) : null;
    const assets = await Promise.all((store?.assets ?? []).map(async ({ history: rows }) => {
      const history = rows.slice();
      const genesis = history[0];
      const latest = history.at(-1);
      latest.confirmation = await acceptance(rpc, signal, latest.txid);
      const live = latest.confirmation.state === 'accepted' && await withProtected(rpc, info, latest, (_, row) => Boolean(row));
      let verified = false;
      if (verify && live) {
        const compiled = await artifact(contract(store, latest.owner, latest.used), signal);
        const origin = await acceptance(rpc, signal, genesis.txid);
        verified = origin.state === 'accepted' && genesisProof(genesis) &&
          compiled.script.version === latest.script.version && compiled.script.script === latest.script.script;
      }
      return { id: genesis.covenantId, live, verified, history };
    }));
    const draft = store?.draft;
    return { source, metadata, metadataHash, event: store?.event, roles, assets, sweeps: store?.sweeps ?? [],
      draft: draft ? { outpoint: draft.record.spent, txid: draft.record.txid,
        owner: Boolean(draft.owner), validator: Boolean(draft.validator) } : null };
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    if (['generate', 'status', 'verify'].includes(action)) return status(rpc, info, signal, wallet, action === 'verify');
    const store = wallet.ticket;
    if (!store) throw new RequestError(409, 'Generate participants first.');
    const roles = { organizer: wallet, ...store.roles };
    if (action === 'create') {
      store.event ??= createHash('sha256').update(JSON.stringify(['Kaspa Devnet Conference', store.keys.organizer,
        store.keys.validator, metadataHash])).digest('hex');
      return { event: store.event };
    }
    if (!store.event) throw new RequestError(409, 'Create the event first.');
    if (action === 'sweep') {
      if (!ROLES.includes(body.role)) throw new RequestError(400, 'Choose a role.');
      const payer = roles[body.role];
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const spent = inputId(sponsor);
        if (store.sweeps.some(row => row.spent === spent)) throw new RequestError(409, 'Wait for the earlier return.');
        const built = await build(rpc, signal, { payer, sponsor, outputs: [], destination: getFaucet().address });
        return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { spent, role: body.role, mass: built.mass }));
      });
    }
    if (action === 'compile' || action === 'issue') {
      const compiled = await artifact(contract(store, store.keys.alice), signal);
      if (action === 'compile') return { bytecode: compiled.bytecode };
      if (store.assets.length >= 3) throw new RequestError(409, 'The session has issued three sample tickets.');
      return withFunds(rpc, info, wallet, CARRIER, async sponsor => {
        const built = await build(rpc, signal, { payer: wallet, sponsor, outputs: [{ ...compiled, value: CARRIER }], genesis: true });
        const record = fundingRecord(built, { action, role: 'alice', owner: store.keys.alice, used: 0, metadataHash,
          kas: String(CARRIER), mass: built.mass, address: compiled.address, script: compiled.script,
          covenantId: genesisId(built.tx), feeInput: inputId(sponsor), organizer: store.keys.organizer });
        const history = [];
        store.assets.push({ history });
        try {
          return await broadcast(rpc, signal, built, history, record);
        } finally {
          if (!history.length) store.assets.pop();
        }
      });
    }
    const chain = store.assets.find(item => item.history[0].covenantId === body.asset);
    const latest = chain?.history.at(-1);
    if (!latest || latest.outpoint !== body.outpoint ||
        (latest.confirmation = await acceptance(rpc, signal, latest.txid)).state !== 'accepted') {
      throw new RequestError(409, 'Select the accepted current ticket output.');
    }
    const fault = action === 'test' ? body.scenario : null;
    const faults = ['owner-only', 'validator-only', 'wrong-validator', 'duplicate', 'metadata', 'event', 'validator', 'id', 'collateral', 'rollback'];
    if (action === 'test' && !faults.includes(fault)) throw new RequestError(400, 'Choose a test scenario.');
    if (latest.used && fault !== 'rollback') throw new RequestError(409, 'This ticket has already been used.');
    if (fault === 'rollback' && !latest.used) throw new RequestError(409, 'Select a Used ticket.');
    const transfer = action === 'transfer';
    const role = transfer ? body.role : latest.role;
    if (!['alice', 'bob'].includes(role)) throw new RequestError(400, 'Choose Alice or Bob.');
    const payer = roles[latest.role];
    const id = fault === 'id' ? 'ab'.repeat(32) : latest.covenantId;
    const nextState = contract(store, store.keys[role], transfer || fault === 'rollback' ? 0 : 1,
      fault === 'event' ? { event: 'ab'.repeat(32) } : fault === 'metadata' ? { metadata: 'ab'.repeat(32) }
        : fault === 'validator' ? { validator: store.keys.organizer } : {});
    const [current, next] = await Promise.all([
      artifact(contract(store, latest.owner, latest.used, { route: transfer ? 'transfer' : 'redeem',
        recipient: store.keys[role] }), signal),
      artifact(nextState, signal),
    ]);
    const outputs = [{ ...next, value: fault === 'collateral' ? CARRIER / 2n : CARRIER }];
    if (fault === 'duplicate') outputs.push(outputs[0]);

    return withProtected(rpc, info, latest, async entry => {
      if (!entry) throw new RequestError(409, 'Ticket is not live.');
      return withFunds(rpc, info, payer, fault === 'duplicate' ? CARRIER : 0n, async sponsor => {
        const make = bump => build(rpc, signal, { payer, sponsor, entry, current, outputs, id,
          redeem: !transfer, feeBump: bump });
        const makeRecord = built => fundingRecord(built, { action: transfer ? 'transfer' : 'redeem', role,
          owner: store.keys[role], used: nextState.used, metadataHash, kas: String(CARRIER), mass: built.mass,
          address: next.address, script: next.script, covenantId: id, spent: latest.outpoint, feeInput: inputId(sponsor) });
        if (transfer) {
          const built = await make(0n);
          return broadcast(rpc, signal, built, chain.history, makeRecord(built));
        }
        if (action === 'race') {
          const first = await make(0n);
          let secondDraft;
          try {
            secondDraft = await make(1n);
            const drafts = [first, secondDraft];
            const results = await Promise.all(drafts.map(async built => {
              seal(built, sign(built.tx, 0, payer.key), sign(built.tx, 0, roles.validator.key));
              const record = makeRecord(built);
              try {
                await withNode(async client => {
                  const result = await client.submitTransaction({ transaction: built.tx, allowOrphan: false });
                  if (result.transactionId !== record.txid) throw new Error('Unexpected transaction ID.');
                });
                return { accepted: true, record };
              } catch (error) {
                return { accepted: false, txid: record.txid, rejected: /Rejected transaction/i.test(String(error)) };
              }
            }));
            const winner = results.find(row => row.accepted);
            if (winner) {
              winner.record.state = 'submitted';
              chain.history.push(winner.record);
            }
            return { results };
          } finally {
            first.tx.free();
            secondDraft?.tx.free();
          }
        }
        if (fault) {
          const built = await make(0n);
          try {
            seal(built, fault === 'validator-only' ? PLACEHOLDER : sign(built.tx, 0, payer.key),
              fault === 'owner-only' ? second : sign(built.tx, 0, fault === 'wrong-validator' ? wallet.key : roles.validator.key));
            signal.throwIfAborted();
            await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
          } catch (error) {
            if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: built.tx.id };
            throw error;
          } finally {
            built.tx.free();
          }
          throw new RequestError(502, 'Unexpected acceptance of a negative ticket test.');
        }
        const isSigning = action === 'signowner' || action === 'signvalidator';
        let draft = store.draft;
        if (!draft || draft.record.spent !== latest.outpoint || draft.record.feeInput !== inputId(sponsor)) {
          if (!isSigning) throw new RequestError(409, 'Sign both approvals for the current output and fee input.');
          const built = await make(0n);
          try {
            draft = store.draft = { record: makeRecord(built), fee: built.fee };
          } finally {
            built.tx.free();
          }
        }
        const built = await build(rpc, signal, { payer, sponsor, entry, current, outputs, id, redeem: true,
          fixedFee: BigInt(draft.fee) });
        if (isSigning) {
          try {
            if (action === 'signowner') draft.owner = sign(built.tx, 0, payer.key);
            else draft.validator = sign(built.tx, 0, roles.validator.key);
            return { owner: Boolean(draft.owner), validator: Boolean(draft.validator), txid: draft.record.txid };
          } finally {
            built.tx.free();
          }
        }
        if (!draft.owner || !draft.validator || built.tx.id !== draft.record.txid) {
          built.tx.free();
          throw new RequestError(409, 'Both signatures must approve the same transaction.');
        }
        seal(built, draft.owner, draft.validator);
        const submitted = await broadcast(rpc, signal, built, chain.history, makeRecord(built));
        store.draft = null;
        return submitted;
      });
    });
  };
}
