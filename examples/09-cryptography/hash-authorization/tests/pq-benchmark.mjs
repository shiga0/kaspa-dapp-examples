import assert from 'node:assert/strict';
import { runLab } from './06-security/post-quantum-vault/scripts/lab.mjs';

function summary(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const rounded = n => Number(n.toFixed(3));
  return { min: rounded(sorted[0]), median: rounded(sorted[3]), max: rounded(sorted.at(-1)) };
}

for (const algorithm of ['ml-dsa-44', 'slh-dsa-sha2-128s']) {
  const wallet = {};
  const call = (action, body) => runLab(wallet, action, body, Error);
  const message = 'Phase 31 public measurement';
  const samples = { generate: [], sign: [], verify: [] };
  let sizes;
  for (let i = 0; i < 7; i++) {
    const key = await call('generate', { algorithm });
    const signed = await call('sign', { message });
    const verified = await call('verify', { message });
    assert.equal(verified.valid, true);
    assert(Object.values(await call('test', { message })).every(result => !result.valid));
    samples.generate.push(key.keygenMs);
    samples.sign.push(signed.signed.signMs);
    samples.verify.push(verified.ms);
    sizes = { publicKeyBytes: key.publicKeyBytes, signatureBytes: signed.signed.signatureBytes };
  }
  console.log(JSON.stringify({ algorithm, n: 7, ...sizes,
    timingsMs: Object.fromEntries(Object.entries(samples).map(([name, values]) => [name, summary(values)])),
    node: process.version, openssl: process.versions.openssl, arch: process.arch }));
}
