// Feed the browser's public journal over stdin from inside the Devnet app.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const journal = JSON.parse(readFileSync(0, 'utf8'));
const endpoint = process.env.KASPA_REST_URL;
const network = await fetch(new URL('/info/network', endpoint)).then(response => response.json());
assert.equal(network.networkName, 'kaspa-devnet');
const publicRows = Object.entries(journal.transactions).filter(([, row]) => row.publicTransaction);
assert(publicRows.length > 0);
for (const [label, { txid, publicTransaction }] of publicRows) {
  assert.match(txid, /^[0-9a-f]{64}$/);
  const response = await fetch(new URL('/transactions/' + txid, endpoint));
  assert.equal(response.status, 200);
  const indexed = await response.json();
  assert.equal(indexed.is_accepted, true);
  assert.equal(indexed.payload ?? '', publicTransaction.payload);
  assert.deepEqual(indexed.inputs.map(input => input.signature_script ?? ''),
    publicTransaction.inputs.map(input => input.signatureScript));
  // The SDK's encoding starts with the 16-bit script version.
  assert.deepEqual(indexed.outputs.map(output => output.script_public_key),
    publicTransaction.outputs.map(output => output.scriptPublicKey.slice(4)));
  console.log(label, 'indexed payload, witnesses and output scripts match');
}
