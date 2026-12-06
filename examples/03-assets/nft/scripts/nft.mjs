import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDGET, CARRIER, PLACEHOLDER, compileAsset, createAssetTransactions } from '../../shared/transactions.mjs';

const compiler = fileURLToPath(new URL('compile.py', import.meta.url));
const source = readFileSync(new URL('../contracts/singleton.sil', import.meta.url), 'utf8');
const metadata = readFileSync(new URL('../assets/metadata.json', import.meta.url), 'utf8');
const metadataHash = createHash('sha256').update(metadata).digest('hex');
const ROLES = ['issuer', 'alice', 'bob'];

export function createNft({ sdk, RequestError, withUtxos, inputId, acceptance, makeWallet, getFaucet }) {
  const { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId } =
    createAssetTransactions({ sdk, RequestError, withUtxos, label: 'NFT' });

  function generate(wallet) {
    if (wallet.nft) return;
    const roles = {};
    try {
      for (const role of ROLES.slice(1)) roles[role] = makeWallet();
      const keys = Object.fromEntries(Object.entries({ issuer: wallet, ...roles }).map(([role, payer]) =>
        [role, publicKey(payer)]));
      if (new Set(Object.values(keys)).size !== ROLES.length) throw new Error('Participant keys must be distinct.');
      wallet.nft = { roles, keys, assets: [], sweeps: [] };
    } catch (error) {
      for (const role of Object.values(roles)) role.key.free();
      throw error;
    }
  }

  async function artifact(owner, metadata, recipient, signal) {
    const compiled = await compileAsset(compiler, { owner, metadata, recipient }, signal);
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
    const index = artifact.call?.indexOf(PLACEHOLDER) ?? -1;
    if (index < 0 || index !== artifact.call.lastIndexOf(PLACEHOLDER)) throw new Error('Unexpected NFT ABI.');
    const builder = sdk.ScriptBuilder.fromScript(artifact.bytecode);
    try {
      return builder.encodePayToScriptHashSignatureScript(
        artifact.call.slice(0, index) + signature + artifact.call.slice(index + PLACEHOLDER.length),
      );
    } finally {
      builder.free();
    }
  }

  async function build(rpc, signal, { payer, sponsor, entry, current, outputs, id,
    genesis = false, wrongKey, corrupt = false, destination = payer.address }) {
    const inputs = entry ? [input(entry, unlock(current, PLACEHOLDER)), input(sponsor)] : [input(sponsor)];
    const additional = BigInt(outputs.length - Number(Boolean(entry))) * CARRIER;
    const { estimate } = await rpc.getFeeEstimate();
    signal.throwIfAborted();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      const change = sponsor.amount - fee - additional;
      if (change <= 0n) throw new RequestError(409, 'A separate KAS input must cover collateral and fees.');
      const tx = makeTx(inputs, [...outputs.map(item => output(item.script, item.value, id)),
        output(destination, change)], genesis);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt(inputs.length * BUDGET * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        tx.inputs = inputs.map((item, index) => {
          const protectedInput = Boolean(entry) && index === 0;
          const signature = protectedInput && corrupt ? PLACEHOLDER
            : sdk.createInputSignature(tx, index, protectedInput && wrongKey ? wrongKey : payer.key, sdk.SighashType.All);
          return { ...item, signatureScript: protectedInput ? unlock(current, signature) : signature };
        });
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

  async function showAsset(rpc, info, signal, chain, verify) {
    const history = chain.history.slice();
    const genesis = history[0];
    const latest = history.at(-1);
    if (verify && genesis !== latest) genesis.confirmation = await acceptance(rpc, signal, genesis.txid);
    latest.confirmation = await acceptance(rpc, signal, latest.txid);
    const live = latest.confirmation.state === 'accepted'
      ? await withProtected(rpc, info, latest, (_, row) => Boolean(row)) : false;
    let templateMatches = null;
    if (verify && live) {
      const compiled = await artifact(latest.owner, latest.metadataHash, undefined, signal);
      templateMatches = compiled.script.version === latest.script.version && compiled.script.script === latest.script.script;
    }
    return { id: genesis.covenantId, genesis: genesis.outpoint, history, live,
      verification: verify ? { genesis: genesis.confirmation?.state === 'accepted' && genesisProof(genesis),
        current: live && templateMatches, lineage: history.every((row, index) => row.covenantId === genesis.covenantId &&
          row.metadataHash === genesis.metadataHash && (index === 0 || row.spent === history[index - 1].outpoint)) } : null };
  }

  async function status(rpc, info, signal, wallet, verify = false) {
    const store = wallet?.nft;
    const roles = store ? Object.fromEntries(await Promise.all(Object.entries({ issuer: wallet, ...store.roles })
      .map(async ([role, payer]) => [role, { address: payer.address, publicKey: store.keys[role],
        kas: await withUtxos(rpc, info, payer.address, (_, rows) =>
          String(rows.reduce((total, row) => total + BigInt(row.amount), 0n))) }]))) : null;
    const assets = [];
    for (const chain of store?.assets ?? []) assets.push(await showAsset(rpc, info, signal, chain, verify));
    const lastSweep = store?.sweeps.at(-1);
    if (lastSweep) lastSweep.confirmation = await acceptance(rpc, signal, lastSweep.txid);
    return { source, metadata, metadataHash, roles, assets, sweeps: store?.sweeps ?? [] };
  }

  return async function run({ action, rpc, info, signal, wallet, body }) {
    if (action === 'generate') generate(wallet);
    if (['status', 'generate', 'verify'].includes(action)) return status(rpc, info, signal, wallet, action === 'verify');
    const store = wallet.nft;
    if (!store) throw new RequestError(409, 'Generate participants first.');
    const roles = { issuer: wallet, ...store.roles };
    if (action === 'compile') {
      const compiled = await artifact(store.keys.issuer, metadataHash, undefined, signal);
      return { bytecode: compiled.bytecode, metadataHash };
    }
    if (action === 'mint') {
      if (store.assets.length >= 2) throw new RequestError(409, 'This session has issued both sample assets.');
      if (store.assets.length && (await acceptance(rpc, signal, store.assets[0].history[0].txid)).state !== 'accepted') {
        throw new RequestError(409, 'Wait for the first genesis to be accepted.');
      }
      const compiled = await artifact(store.keys.issuer, metadataHash, undefined, signal);
      return withFunds(rpc, info, wallet, CARRIER, async sponsor => {
        const built = await build(rpc, signal, { payer: wallet, sponsor, outputs: [{ ...compiled, value: CARRIER }], genesis: true });
        const record = fundingRecord(built, { action, role: 'issuer', owner: store.keys.issuer, metadataHash,
          kas: String(CARRIER), mass: built.mass, address: compiled.address, script: compiled.script,
          covenantId: genesisId(built.tx), feeInput: inputId(sponsor) });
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
      const destination = getFaucet().address;
      return withFunds(rpc, info, payer, 0n, async sponsor => {
        const spent = inputId(sponsor);
        if (store.sweeps.some(row => row.spent === spent)) throw new RequestError(409, 'Wait for the earlier return.');
        const built = await build(rpc, signal, { payer, sponsor, outputs: [], destination });
        return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { spent, address: destination,
          role: body.role, mass: built.mass }));
      });
    }
    const chain = store.assets.find(item => item.history[0].covenantId === body.asset);
    const latest = chain?.history.at(-1);
    if (!latest || latest.outpoint !== body.outpoint ||
        (latest.confirmation = await acceptance(rpc, signal, latest.txid)).state !== 'accepted') {
      throw new RequestError(409, 'Select the accepted current NFT output.');
    }
    const testing = action !== 'transfer';
    const recipient = testing ? latest.role : body.recipient;
    if (!ROLES.includes(recipient)) throw new RequestError(400, 'Select a registered recipient.');
    const payer = roles[latest.role];
    const changedHash = action === 'testmetadata' ? createHash('sha256').update(metadata + ' ').digest('hex') : latest.metadataHash;
    const [current, next] = await Promise.all([
      artifact(latest.owner, latest.metadataHash, store.keys[recipient], signal),
      artifact(store.keys[recipient], changedHash, undefined, signal),
    ]);
    const outputs = [{ ...next, value: action === 'testvalue' ? CARRIER / 2n : CARRIER }];
    if (action === 'testduplicate') outputs.push(outputs[0]);
    const id = action === 'testid' ? 'ab'.repeat(32) : latest.covenantId;
    return withProtected(rpc, info, latest, async entry => {
      if (!entry) throw new RequestError(409, 'The current NFT output is no longer available.');
      return withFunds(rpc, info, payer, action === 'testduplicate' ? CARRIER : 0n, async sponsor => {
        const wrongSigner = action === 'testowner' ? makeWallet() : null;
        try {
          const built = await build(rpc, signal, { payer, sponsor, entry, current, outputs, id,
            wrongKey: wrongSigner?.key, corrupt: action === 'testsignature' });
          if (!testing) {
            return broadcast(rpc, signal, built, chain.history, fundingRecord(built, { action, role: recipient,
              owner: store.keys[recipient], metadataHash: latest.metadataHash, kas: String(CARRIER), address: next.address,
              script: next.script, covenantId: id, mass: built.mass, spent: latest.outpoint, feeInput: inputId(sponsor) }));
          }
          try {
            signal.throwIfAborted();
            await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
          } catch (error) {
            if (/Rejected transaction/i.test(String(error))) return { state: 'node-rejected', txid: built.tx.id,
              reason: String(error).replace(/^.*?Rejected transaction [0-9a-f]{64}:\s*/i, '') };
            throw new RequestError(502, 'Did not observe a node rejection.');
          } finally {
            built.tx.free();
          }
          throw new RequestError(502, 'Unexpected acceptance of a negative NFT test.');
        } finally {
          wrongSigner?.key.free();
        }
      });
    });
  };
}
