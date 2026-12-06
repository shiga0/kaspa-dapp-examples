import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/listing.sil', import.meta.url), 'utf8');
const metadata = readFileSync(new URL('../../nft/assets/metadata.json', import.meta.url), 'utf8');
const metadataHash = createHash('sha256').update(metadata).digest('hex');
const ROLES = ['issuer', 'seller', 'buyer', 'buyer2'];

export function createMarketplace({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet, withNode }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'Marketplace' });

  function generate(wallet) {
    if (wallet.marketplace) return;
    const roles = {};
    try {
      for (const role of ROLES.slice(1)) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ issuer: wallet, ...roles }).map(([role, payer]) =>
        [role, publicKey(payer)]));
      if (new Set(Object.values(keys)).size !== ROLES.length) throw new Error('Participant keys must be distinct.');
      wallet.marketplace = { roles, keys, assets: [], sweeps: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  async function artifact(owner, metadata, price, signal, call = {}) {
    const compiled = await compileAsset(compiler, { owner, metadata, price: Number(price), ...call }, signal);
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

  function unlock(artifact, signature) {
    if (artifact.purchase) return redeem(artifact, artifact.call);
    const index = artifact.call?.indexOf(PLACEHOLDER) ?? -1;
    if (index < 0 || index !== artifact.call.lastIndexOf(PLACEHOLDER)) throw new Error('Unexpected NFT ABI.');
    return redeem(artifact, artifact.call.slice(0, index) + signature + artifact.call.slice(index + PLACEHOLDER.length));
  }

  function redeem(artifact, call) {
    const builder = sdk.ScriptBuilder.fromScript(artifact.bytecode);
    try {
      return builder.encodePayToScriptHashSignatureScript(call);
    } finally {
      builder.free();
    }
  }

  async function build(rpc, signal, { payer, sponsor, entry, current, outputs, id,
    genesis = false, signer = payer.key, feeSigner = payer.key, payment = null, destination = payer.address, tampered }) {
    const inputs = entry ? [input(entry, unlock(current, PLACEHOLDER)), input(sponsor)] : [input(sponsor)];
    const additional = BigInt(outputs.length - Number(Boolean(entry))) * CARRIER + (payment?.value ?? 0n);
    const { estimate } = await rpc.getFeeEstimate();
    signal.throwIfAborted();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      const change = sponsor.amount - fee - additional;
      if (change <= 0n) throw new RequestError(409, 'A separate KAS input must cover collateral and fees.');
      const tx = makeTx(inputs, [...outputs.map(item => output(item.script, item.value, id)),
        ...(payment ? [output(payment.address, payment.value)] : []), output(destination, change)], genesis);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        const signed = inputs.map((item, index) => {
          const protectedInput = Boolean(entry) && index === 0;
          const signature = protectedInput && current.purchase ? PLACEHOLDER
            : sdk.createInputSignature(tx, index, protectedInput ? signer : feeSigner, sdk.SighashType.All);
          return { ...item, signatureScript: protectedInput ? unlock(current, signature) : signature };
        });
        if (tampered) {
          signed[0].signatureScript = unlock(tampered.current, PLACEHOLDER);
          const existing = tx.outputs;
          const replacement = output(tampered.next.script, CARRIER, id);
          try {
            tx.outputs = [replacement, ...existing.slice(1)];
          } finally {
            replacement.free();
            for (const item of existing) item.free();
          }
        }
        tx.inputs = signed;
        tx.finalize().free();
        const actualMass = sdk.calculateTransactionMass('devnet', tx, 0);
        keep = true;
        return { tx, mass: String(actualMass), fee: String(fee), amount: String(outputs[0]?.value ?? change), change: String(change) };
      } finally {
        if (!keep) tx.free();
      }
    }
    throw new RequestError(422, 'Unable to calculate a fee within the supported transaction mass.');
  }

  async function show(rpc, info, signal, wallet, verify) {
    const store = wallet?.marketplace;
    const roles = store ? Object.fromEntries(Object.entries({ issuer: wallet, ...store.roles })
      .map(([role, value]) => [role, { address: value.address, key: store.keys[role] }])) : null;
    const assets = await Promise.all((store?.assets ?? []).map(async ({ history: rows }) => {
      const history = rows.slice();
      const latest = history.at(-1);
      latest.confirmation = await acceptance(rpc, signal, latest.txid);
      const live = latest.confirmation.state === 'accepted' &&
        await withProtected(rpc, info, latest, (_, row) => Boolean(row));
      let verified = false;
      if (verify && live) {
        const compiled = await artifact(latest.owner, metadataHash, latest.price, signal);
        verified = compiled.script.script === latest.script.script && compiled.script.version === latest.script.version;
      }
      return { id: latest.covenantId, history, live, verified };
    }));
    return { roles, source, metadata, metadataHash, assets, sweeps: store?.sweeps ?? [] };
  }

  function price(raw) {
    if (typeof raw !== 'string' || !/^\d{1,4}(\.\d{1,8})?$/.test(raw)) {
      throw new RequestError(400, 'Enter a price in KAS with up to eight decimals.');
    }
    const [whole, fraction = ''] = raw.split('.');
    const amount = BigInt(whole) * CARRIER + BigInt(fraction.padEnd(8, '0'));
    if (amount < CARRIER || amount > 1000n * CARRIER) throw new RequestError(400, 'Price must be 1–1,000 KAS.');
    return amount;
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    if (['status', 'verify', 'generate'].includes(action)) return show(rpc, info, signal, wallet, action === 'verify');
    const store = wallet.marketplace;
    if (!store) throw new RequestError(409, 'Generate participants first.');
    const roles = { issuer: wallet, ...store.roles };
    if (['compile', 'mint'].includes(action)) {
      const compiled = await artifact(store.keys.issuer, metadataHash, 0n, signal);
      if (action === 'compile') return { bytecode: compiled.bytecode };
      if (store.assets.length >= 3) throw new RequestError(409, 'This session has issued the three demonstration assets.');
      return withFunds(rpc, info, wallet, CARRIER, async sponsor => {
        const built = await build(rpc, signal, { payer: wallet, sponsor, outputs: [{ ...compiled, value: CARRIER }], genesis: true });
        const record = fundingRecord(built, { action, stage: 'Owned', role: 'issuer', owner: store.keys.issuer,
          price: '0', metadataHash, kas: String(CARRIER), mass: built.mass, address: compiled.address,
          script: compiled.script, covenantId: genesisId(built.tx), feeInput: inputId(sponsor) });
        const history = [];
        store.assets.push({ history });
        try {
          return await broadcast(rpc, signal, built, history, record);
        } finally {
          if (!history.length) store.assets.pop();
        }
      });
    }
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
    const chain = store.assets.find(({ history }) => history[0].covenantId === body.asset);
    const latest = chain?.history.at(-1);
    if (!latest || latest.outpoint !== body.outpoint ||
        (latest.confirmation = await acceptance(rpc, signal, latest.txid)).state !== 'accepted') {
      throw new RequestError(409, 'Choose an accepted current asset outpoint.');
    }
    if (action === 'race') {
      if (latest.price === '0') throw new RequestError(409, 'Select a live listing for the competing purchase test.');
      const drafts = await Promise.allSettled(['buyer', 'buyer2'].map(role =>
        run({ action: 'prepare', rpc, info, signal, wallet, body: { ...body, role } })));
      try {
        const failure = drafts.find(item => item.status === 'rejected');
        if (failure) throw failure.reason;
        const results = await Promise.all(drafts.map(async ({ value: { built, record } }) => {
          try {
            await withNode(async client => {
              const reply = await client.submitTransaction({ transaction: built.tx, allowOrphan: false });
              if (reply.transactionId !== record.txid) throw new Error('Unexpected transaction ID.');
            });
            return { accepted: true, record };
          } catch (error) {
            return { accepted: false, txid: record.txid, role: record.role, rejected: /Rejected transaction/i.test(String(error)) };
          }
        }));
        const winner = results.find(result => result.accepted);
        if (winner) {
          winner.record.state = 'submitted';
          chain.history.push(winner.record);
        }
        return { results };
      } finally {
        for (const draft of drafts) if (draft.status === 'fulfilled') draft.value.built.tx.free();
      }
    }
    const test = action === 'testbuy' || action === 'testcancel';
    const route = ['testbuy', 'prepare'].includes(action) ? 'buy' : action === 'testcancel' ? 'cancel' : action;
    const buying = route === 'buy';
    const listed = latest.price !== '0';
    if (listed !== ['buy', 'cancel'].includes(route)) throw new RequestError(409, 'This action does not apply to the current listing.');
    const ask = route === 'list' ? price(body.price) : 0n;
    const recipient = buying || route === 'transfer' ? body.role : latest.role;
    if (!ROLES.includes(recipient) || (buying && !['buyer', 'buyer2'].includes(recipient))) {
      throw new RequestError(400, 'Select an eligible recipient.');
    }
    const seller = roles[latest.role];
    const payer = buying ? roles[recipient] : seller;
    const salePrice = BigInt(latest.price);
    const cases = ['underpay', 'redirect', 'omit', 'duplicate', 'metadata', 'collateral', 'no-nft', 'wrong-id', 'wrong-buyer', 'changed-recipient'];
    if (action === 'testbuy' && !cases.includes(body.scenario)) throw new RequestError(400, 'Choose an invalid purchase case.');
    const scenario = action === 'testbuy' ? body.scenario : null;
    const nextHash = scenario === 'metadata' ? createHash('sha256').update(metadata + ' ').digest('hex') : metadataHash;
    const [current, next] = await Promise.all([
      artifact(latest.owner, metadataHash, salePrice, signal,
        { route, recipient: store.keys[recipient], ask: Number(ask) }),
      artifact(store.keys[recipient], nextHash, ask, signal),
    ]);
    current.purchase = buying;
    let tampered;
    if (scenario === 'changed-recipient') {
      const other = store.keys[recipient === 'buyer' ? 'buyer2' : 'buyer'];
      const [alternateCall, alternateOutput] = await Promise.all([
        artifact(latest.owner, metadataHash, salePrice, signal, { route, recipient: other }),
        artifact(other, metadataHash, 0n, signal),
      ]);
      alternateCall.purchase = true;
      tampered = { current: alternateCall, next: alternateOutput };
    }
    const id = scenario === 'wrong-id' ? 'ab'.repeat(32) : latest.covenantId;
    const payment = buying && scenario !== 'omit' ? {
      address: scenario === 'redirect' ? wallet.address : seller.address,
      value: scenario === 'underpay' ? salePrice - 1n : salePrice,
    } : null;
    if (scenario === 'redirect' && payment.address === seller.address) throw new RequestError(409, 'Choose a listing owned by Seller for this test.');
    const outputs = scenario === 'no-nft' ? [] : [{ ...next, value: scenario === 'collateral' ? CARRIER / 2n : CARRIER }];
    if (scenario === 'duplicate') outputs.push(outputs[0]);
    return withProtected(rpc, info, latest, async entry => {
      if (!entry) throw new RequestError(409, 'The selected asset is already spent or unavailable.');
      return withFunds(rpc, info, payer, buying ? salePrice + (scenario === 'duplicate' ? CARRIER : 0n) : 0n, async sponsor => {
        const wrongSigner = action === 'testcancel' || scenario === 'wrong-buyer' ? makeWallet() : null;
        try {
          const built = await build(rpc, signal, { payer, sponsor, entry, current, outputs, id, payment,
            signer: wrongSigner?.key ?? payer.key, feeSigner: scenario === 'wrong-buyer' ? wrongSigner.key : payer.key, tampered });
          if (!test) {
            const stage = { transfer: 'Owned', list: 'Listed', buy: 'Sold', cancel: 'Cancelled' }[route];
            const record = fundingRecord(built, {
              action, stage, role: recipient, owner: store.keys[recipient], price: String(ask), metadataHash,
              kas: String(CARRIER), mass: built.mass, address: next.address, script: next.script, covenantId: id,
              spent: latest.outpoint, feeInput: inputId(sponsor), listing: listed ? latest.outpoint : undefined,
              seller: buying ? seller.address : undefined, paid: buying ? String(salePrice) : undefined,
            });
            if (action === 'prepare') return { built, record };
            return broadcast(rpc, signal, built, chain.history, record);
          }
          const txid = built.tx.id;
          try {
            signal.throwIfAborted();
            await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
          } catch (error) {
            const reason = String(error);
            if (/Rejected transaction/i.test(reason)) return { state: 'node-rejected', txid,
              reason: reason.replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
            throw new RequestError(502, 'Did not observe a node rejection.');
          } finally {
            built.tx.free();
          }
          throw new RequestError(502, 'Unexpected acceptance of a negative Marketplace test.');
        } finally {
          wrongSigner?.key.free();
        }
      });
    });
  };
}
