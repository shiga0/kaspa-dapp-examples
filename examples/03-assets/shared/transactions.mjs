import { spawn } from 'node:child_process';

export const CARRIER = 100_000_000n;
export const BUDGET = 30;
export const PLACEHOLDER = '41' + Array.from({ length: 64 }, (_, i) => (i + 1).toString(16).padStart(2, '0')).join('') + '01';

export function compileAsset(compiler, input, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-I', compiler], { stdio: ['pipe', 'pipe', 'ignore'], signal });
    let data = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { data += chunk; });
    child.stdin.on('error', reject);
    child.on('error', reject);
    child.on('close', code => {
      try {
        if (code !== 0) throw new Error('Silverscript compilation failed.');
        resolve(JSON.parse(data));
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

export function createAssetTransactions({ sdk, RequestError, withUtxos, label }) {
  function publicKey(wallet) {
    const key = wallet.key.toPublicKey();
    const xOnly = key.toXOnlyPublicKey();
    try {
      return xOnly.toString();
    } finally {
      xOnly.free();
      key.free();
    }
  }

  function input(entry, signatureScript = PLACEHOLDER) {
    const outpoint = entry.outpoint;
    try {
      return { previousOutpoint: { transactionId: outpoint.transactionId, index: outpoint.index },
        sequence: 0n, sigOpCount: 0, computeBudget: BUDGET, signatureScript, utxo: entry };
    } finally {
      outpoint.free();
    }
  }

  function output(destination, value, covenantId, authorizingInput = 0) {
    const script = typeof destination === 'string' ? sdk.payToAddressScript(destination)
      : new sdk.ScriptPublicKey(destination.version, destination.script);
    try {
      return new sdk.TransactionOutput(value, script, covenantId
        ? new sdk.CovenantBinding(authorizingInput, new sdk.Hash(covenantId)) : undefined);
    } finally {
      script.free();
    }
  }

  function makeTx(inputs, outputs, genesis, measure = true, lockTime = 0n) {
    let tx;
    try {
      tx = new sdk.Transaction({ version: 1, inputs, outputs, lockTime, gas: 0n,
        payload: '', subnetworkId: '00'.repeat(20), storageMass: 0n });
      if (genesis) {
        const group = new sdk.GenesisCovenantGroup(genesis.input ?? 0, [genesis.output ?? 0]);
        try {
          tx.populateGenesisCovenants([group]);
        } finally {
          group.free();
        }
      }
      if (measure && !sdk.updateTransactionMass('devnet', tx, 0)) throw new RequestError(422, `${label} transaction exceeds supported mass.`);
      return tx;
    } catch (error) {
      tx?.free();
      throw error;
    } finally {
      for (const item of outputs) item.free();
    }
  }

  async function withFunds(rpc, info, payer, minimum, action) {
    return withUtxos(rpc, info, payer.address, (entries, rows) => {
      const suitable = entries.filter((entry, i) => rows[i].spendable && entry.amount > minimum)
        .sort((a, b) => a.amount > b.amount ? -1 : a.amount < b.amount ? 1 : 0);
      if (!suitable.length) throw new RequestError(409, 'Fund the wallet with a separate spendable UTXO.');
      return action(suitable[0]);
    });
  }

  async function withProtected(rpc, info, state, action) {
    return withUtxos(rpc, info, state.address, (entries, rows) => {
      const index = rows.findIndex(row => row.outpoint === state.outpoint && row.amount === state.kas &&
        row.covenantId === state.covenantId && !row.coinbase);
      if (index < 0) return action(null, null);
      const script = entries[index].scriptPublicKey;
      try {
        return script.version === state.script.version && script.script === state.script.script
          ? action(entries[index], rows[index]) : action(null, null);
      } finally {
        script.free();
      }
    });
  }

  async function broadcast(rpc, signal, built, records, record) {
    try {
      signal.throwIfAborted();
      records.push(record);
      try {
        const response = await rpc.submitTransaction({ transaction: built.tx, allowOrphan: false });
        if (response.transactionId !== record.txid) throw new Error('Unexpected transaction ID.');
      } catch (error) {
        if (/Rejected transaction/i.test(String(error))) {
          records.pop();
          throw new RequestError(422, `Devnet rejected the ${label} transaction.`);
        }
        throw new RequestError(502, 'Submission outcome is unknown. Refresh the transaction history.');
      }
      record.state = 'submitted';
      return record;
    } finally {
      built.tx.free();
    }
  }

  function fundingRecord(built, options) {
    const txid = built.tx.id;
    return { txid, outpoint: txid + ':0', amount: built.amount, fee: built.fee,
      change: built.change, state: 'submission-unknown', ...options };
  }

  function genesisId(tx, index = 0) {
    const outputs = tx.outputs;
    try {
      const binding = outputs[index].covenant;
      const hash = binding.covenantId;
      try {
        return hash.toString();
      } finally {
        hash.free();
        binding.free();
      }
    } finally {
      for (const item of outputs) item.free();
    }
  }

  return { publicKey, input, output, makeTx, withFunds, withProtected, broadcast, fundingRecord, genesisId };
}
