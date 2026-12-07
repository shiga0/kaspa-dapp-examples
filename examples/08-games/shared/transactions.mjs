import { BUDGET } from '../../03-assets/shared/transactions.mjs';

export function createGameTransactions({ sdk, RequestError, fail, withFunds, inputId, getFaucet, input, output,
  makeTx, witness, broadcast, fundingRecord, computeBudget = 30 }) {
  async function build(rpc, signal, { payer, sponsor, coin, program, signers, outputs, genesis, sequence = 0n }) {
    const inputs = coin ? [{ ...input(coin, witness(program, [])), sequence, computeBudget: computeBudget }, input(sponsor)] : [input(sponsor)];
    const delta = outputs.reduce((sum, item) => sum + item.value, 0n) - (coin?.amount ?? 0n);
    const { estimate } = await rpc.getFeeEstimate();
    const rate = BigInt(Math.max(1, Math.ceil(estimate.priorityBucket.feerate)));
    let fee = 0n;
    for (let attempt = 0; attempt < 8; attempt++) {
      signal.throwIfAborted();
      const change = sponsor.amount - delta - fee;
      if (change <= 0n) fail(409, 'The separate KAS input cannot pay the principal and fee.');
      const outputsFor = changeValue => [...outputs.map(item => output(item.script ?? item.address, item.value, item.covenantId)),
        output(payer.address, changeValue)];
      const tx = makeTx(inputs, outputsFor(change), genesis);
      let keep = false;
      try {
        const mass = sdk.calculateTransactionMass('devnet', tx, 0);
        const required = (mass + BigInt((BUDGET + (coin ? computeBudget : 0)) * 100 + 700)) * rate;
        if (required > fee) {
          fee = required;
          continue;
        }
        // SIGHASH_ALL commits to the transaction and referenced inputs, excluding witnesses.
        const sponsorSignature = sdk.createInputSignature(tx, inputs.length - 1, payer.key, sdk.SighashType.All);
        const signatures = signers.map(actor => sdk.createInputSignature(tx, 0, actor.key, sdk.SighashType.All));
        tx.inputs = inputs.map((item, i) => ({
          ...item,
          signatureScript: i === inputs.length - 1 ? sponsorSignature
            : witness(program, signatures),
        }));
        tx.finalize().free();
        keep = true;
        return { tx, fee: String(fee), mass: String(mass), amount: String(outputs[0]?.value ?? change), change: String(change), inputCount: inputs.length, outputCount: outputs.length + 1 };
      } finally {
        if (!keep) tx.free();
      }
    }
    fail(422, 'Game fee estimation did not converge.');
  }

  async function sweep(rpc, info, signal, store, payer, role) {
    return withFunds(rpc, info, payer, 0n, async sponsor => {
      const spent = inputId(sponsor);
      if (store.sweeps.some(row => row.spent === spent)) fail(409, 'Wait for the previous return.');
      const destination = getFaucet().address;
      const result = await sdk.createTransactions({ entries: [sponsor], outputs: [], changeAddress: destination,
        priorityFee: 0n, networkId: 'devnet' });
      result.summary.free();
      let built;
      try {
        const [pending] = result.transactions;
        if (result.transactions.length !== 1 || pending.feeAmount > 1_000_000n || pending.feeAmount * 2n >= sponsor.amount) {
          fail(422, 'The SDK could not build an economical return.');
        }
        pending.sign([payer.key], true);
        built = { tx: pending.transaction, fee: String(pending.feeAmount), amount: String(pending.aggregateOutputAmount),
          change: String(pending.aggregateOutputAmount) };
      } finally {
        for (const item of result.transactions) item.free();
      }
      return broadcast(rpc, signal, built, store.sweeps, fundingRecord(built, { spent, role }));
    });
  }

  return { build, sweep };
}
