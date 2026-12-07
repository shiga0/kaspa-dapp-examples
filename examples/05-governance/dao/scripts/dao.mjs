import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../../03-assets/shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/proposal.sil', import.meta.url), 'utf8');
const members = ['alice', 'bob', 'carol', 'dave'];
const roles = [...members, 'recipient', 'executor'];
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const statusOf = state => state.yes >= 3 ? 'Approved' : state.no >= 2 ? 'Rejected' : 'Active';

export function createDao({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'DAO' });

  function generate(wallet) {
    if (wallet.dao) return;
    const participants = {};
    try {
      for (const role of roles) participants[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ founder: wallet, ...participants }).map(([role, item]) => [role, publicKey(item)]));
      if (new Set(Object.values(keys)).size !== roles.length + 1) throw new Error('DAO requires distinct keys.');
      wallet.dao = { participants, keys, id: hash(['kaspa-devnet-dao-v1', keys.founder, ...members.map(role => keys[role])]),
        proposals: [], sweeps: [] };
    } catch (error) {
      for (const item of Object.values(participants)) item.key.free();
      throw error;
    }
  }

  async function artifact(store, proposal, state, signal, witness) {
    const result = await compileAsset(compiler, { members: members.map(role => store.keys[role]),
      commitment: proposal.id, mask: state.mask, yes: state.yes, no: state.no, ...witness }, signal);
    const builder = sdk.ScriptBuilder.fromScript(result.bytecode);
    const script = builder.createPayToScriptHashScript();
    const address = sdk.addressFromScriptPublicKey(script, 'devnet');
    try {
      const call = result.call && builder.encodePayToScriptHashSignatureScript(result.call);
      return { ...result, call, address: address.toString(), script: { version: script.version, script: script.script } };
    } finally {
      address.free();
      script.free();
      builder.free();
    }
  }

  function proposalData(wallet, store, body) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (!title || title.length > 120 || !description || description.length > 2000) {
      throw new RequestError(400, 'Enter a title and description within the field limits.');
    }
    const proposal = { daoId: store.id, proposer: wallet.address, title, descriptionHash: hash(description),
      type: 'Treasury Payment', recipient: store.participants.recipient.address, payment: '200000000',
      nonce: store.proposals.length, quorum: 3, threshold: 3 };
    return { ...proposal, id: hash(proposal), history: [] };
  }

  async function current(rpc, info, signal, proposal) {
    const latest = proposal.history.at(-1);
    if (!latest) return null;
    if (latest.confirmation?.state !== 'accepted') latest.confirmation = await acceptance(rpc, signal, latest.txid);
    if (latest.confirmation.state !== 'accepted') return null;
    return withProtected(rpc, info, latest, entry => entry ? latest : null);
  }

  async function build(rpc, { payer, signer, sponsor, prior, call, next, value, id, sweep, fault }) {
    const inputs = prior ? [input(prior, call), input(sponsor)] : [input(sponsor)];
    const { estimate } = await rpc.getFeeEstimate();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      const change = sponsor.amount + (prior?.amount ?? 0n) - value - fee;
      if (change <= 0n) throw new RequestError(409, 'The funding input cannot cover the fee.');
      const outputs = next ? [output(next.script, value, id), output(payer.address, change)] : [output(sweep, change)];
      const tx = makeTx(inputs, outputs, Boolean(next && !prior));
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        const signed = sdk.createInputSignature(tx, inputs.length - 1, payer.key, sdk.SighashType.All);
        const paid = { ...inputs.at(-1), signatureScript: signed };
        if (prior) {
          if (!call.includes(PLACEHOLDER)) throw new Error('Unexpected vote ABI.');
          const signature = sdk.createInputSignature(tx, 0, signer.key, sdk.SighashType.All);
          const witness = fault === 'signature' ? PLACEHOLDER : signature;
          tx.inputs = [{ ...inputs[0], signatureScript: call.replace(PLACEHOLDER, witness) }, paid];
        } else {
          tx.inputs = [paid];
        }
        tx.finalize().free();
        keep = true;
        return { tx, fee: String(fee), mass: String(mass), change: String(change), amount: String(next ? value : change) };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Fee estimation did not converge.');
  }

  function record(built, sponsor, proposal, state, next, action, spent, covenantId, extras = {}) {
    return fundingRecord(built, { ...state, status: statusOf(state), address: next.address, script: next.script,
      kas: built.amount, spent, covenantId, proposalId: proposal.id, daoId: proposal.daoId,
      action, feeInput: inputId(sponsor), mass: built.mass, ...extras });
  }

  async function prepare(rpc, info, signal, wallet, proposal, last, body, fault) {
    const store = wallet.dao;
    const member = members.indexOf(body.member);
    if (member < 0 || ![0, 1].includes(body.choice)) throw new RequestError(400, 'Choose a registered member and YES or NO.');
    if (!fault && (last.status !== 'Active' || (last.mask & (1 << member)))) {
      throw new RequestError(409, 'The proposal is closed or this member has already voted.');
    }
    const state = { mask: last.mask | (1 << member), yes: last.yes + body.choice, no: last.no + 1 - body.choice };
    if (fault === 'inflate') state.yes++;
    if (fault === 'rollback') state.mask = 0;
    const changed = fault === 'commitment' ? { ...proposal, id: hash([proposal.id, 'changed']) } : proposal;
    const [prev, next] = await Promise.all([artifact(store, proposal, last, signal, { member, choice: body.choice }),
      artifact(store, changed, state, signal)]);
    const signer = store.participants[fault === 'outsider' ? 'executor' : body.member];
    const payer = store.participants[body.sponsor ?? 'founder'] ?? wallet;
    const value = BigInt(last.kas) - (fault === 'principal' ? 1n : 0n);
    return withProtected(rpc, info, last, prior => {
      if (!prior) throw new RequestError(409, 'Refresh the live proposal.');
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const built = await build(rpc, { payer, signer, sponsor, prior, call: prev.call, next, value, id: last.covenantId, fault });
        const row = record(built, sponsor, proposal, state, next, 'vote', last.outpoint, last.covenantId,
          { member: body.member, choice: body.choice });
        return { built, row };
      });
    });
  }

  async function submit(client, built, row) {
    try {
      const result = await client.submitTransaction({ transaction: built.tx, allowOrphan: false });
      if (result.transactionId !== row.txid) throw new Error('Unexpected TXID.');
      return { state: 'submitted', txid: row.txid };
    } catch (error) {
      if (!/Rejected transaction/i.test(String(error))) throw error;
      return { state: 'node-rejected', txid: row.txid };
    }
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    const store = wallet?.dao;
    if (['generate', 'status', 'verify'].includes(action)) {
      const proposals = await Promise.all((store?.proposals ?? []).map(async proposal => ({
        ...proposal, current: await current(rpc, info, signal, proposal),
      })));
      return { id: store?.id, keys: store?.keys, source, proposals, sweeps: store?.sweeps ?? [],
        roles: store && Object.fromEntries(Object.entries({ founder: wallet, ...store.participants }).map(([role, item]) => [role, item.address])) };
    }
    if (!store) throw new RequestError(409, 'Generate participants first.');
    if (store.raceUnknown) {
      const results = await Promise.all(store.raceUnknown.rows.map(row => acceptance(rpc, signal, row.txid)));
      const index = results.findIndex(result => result.state === 'accepted');
      if (index < 0) throw new RequestError(409, 'Race outcome is unknown. Check candidate TXIDs.');
      const row = store.raceUnknown.rows[index];
      row.confirmation = results[index];
      store.raceUnknown.proposal.history.push(row);
      delete store.raceUnknown;
    }
    if (action === 'sweep') {
      if (store.proposals.some(proposal => proposal.history.at(-1)?.confirmation?.state !== 'accepted')) {
        throw new RequestError(409, 'Refresh pending proposals before returning funds.');
      }
      const payer = body.role === 'founder' ? wallet : store.participants[body.role];
      if (!payer) throw new RequestError(400, 'Choose a role.');
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const spent = inputId(sponsor);
        if (store.sweeps.some(item => item.spent === spent)) throw new RequestError(409, 'Wait for the previous sweep.');
        const built = await build(rpc, { payer, sponsor, value: 0n, sweep: getFaucet().address });
        return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { spent, role: body.role, mass: built.mass }));
      });
    }
    if (action === 'create' || action === 'compile') {
      const proposal = proposalData(wallet, store, body);
      const state = { mask: 0, yes: 0, no: 0 };
      const next = await artifact(store, proposal, state, signal);
      if (action === 'compile') return next;
      if (store.proposals.some(item => item.history.at(-1)?.confirmation?.state !== 'accepted')) {
        throw new RequestError(409, 'Refresh pending proposals first.');
      }
      return withFunds(rpc, info, wallet, CARRIER, async sponsor => {
        const built = await build(rpc, { payer: wallet, sponsor, next, value: CARRIER });
        const row = record(built, sponsor, proposal, state, next, 'create', null, genesisId(built.tx));
        store.proposals.push(proposal);
        try {
          return await broadcast(rpc, signal, built, proposal.history, row);
        } finally {
          if (!proposal.history.length) store.proposals.pop();
        }
      });
    }
    const proposal = store.proposals.find(item => item.id === body.proposalId);
    const last = proposal && await current(rpc, info, signal, proposal);
    if (!last || last.outpoint !== body.outpoint) throw new RequestError(409, 'Refresh and select the accepted proposal outpoint.');
    if (action === 'race') {
      if (!Array.isArray(body.votes) || body.votes.length !== 2) throw new RequestError(400, 'Provide two votes.');
      const drafts = await Promise.allSettled(body.votes.map((vote, index) =>
        prepare(rpc, info, signal, wallet, proposal, last, { ...vote, sponsor: index ? 'executor' : 'founder' })));
      try {
        const failed = drafts.find(item => item.status === 'rejected');
        if (failed) throw failed.reason;
        const rows = drafts.map(item => item.value.row);
        store.raceUnknown = { proposal, rows };
        const results = await Promise.allSettled(drafts.map(({ value: { built, row } }) =>
          withNode(client => submit(client, built, row))));
        const outcomes = results.map((result, index) => result.status === 'fulfilled'
          ? result.value : { state: 'submission-unknown', txid: rows[index].txid });
        const win = outcomes.findIndex(item => item.state === 'submitted');
        // Keep ambiguous candidates blocked until an accepted successor is observed.
        if (win >= 0 && outcomes.every(item => item.state !== 'submission-unknown')) {
          rows[win].state = 'submitted';
          proposal.history.push(rows[win]);
          delete store.raceUnknown;
        } else if (outcomes.every(item => item.state === 'node-rejected')) {
          delete store.raceUnknown;
        }
        return { outcomes, row: win >= 0 ? rows[win] : null };
      } finally {
        for (const draft of drafts) if (draft.status === 'fulfilled') draft.value.built.tx.free();
      }
    }
    const fault = action === 'test' ? body.scenario : null;
    if (action === 'test' && !['outsider', 'signature', 'inflate', 'rollback', 'commitment', 'principal', 'duplicate', 'closed'].includes(fault)) {
      throw new RequestError(400, 'Choose a supported invalid vote.');
    }
    if (fault === 'duplicate' && !(last.mask & (1 << members.indexOf(body.member)))) {
      throw new RequestError(409, 'Choose a member who already voted.');
    }
    if (fault === 'closed' && last.status === 'Active') throw new RequestError(409, 'Choose a closed proposal.');
    const { built, row } = await prepare(rpc, info, signal, wallet, proposal, last, body, fault);
    if (!fault) return broadcast(rpc, signal, built, proposal.history, row);
    try {
      const result = await submit(rpc, built, row);
      if (result.state === 'node-rejected') return result;
      proposal.history.push(row);
      throw new RequestError(502, 'The node submitted a test transaction expected to be rejected.');
    } finally {
      built.tx.free();
    }
  };
}
