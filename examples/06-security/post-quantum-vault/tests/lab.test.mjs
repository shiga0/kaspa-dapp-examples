import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runLab } from './06-security/post-quantum-vault/scripts/lab.mjs';

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

for (const [algorithm, publicKeyBytes, signatureBytes] of [
  ['ml-dsa-44', 1312, 2420],
  ['slh-dsa-sha2-128s', 32, 7856],
]) {
  test(algorithm + ' signs public messages and rejects modified authentication', async () => {
    const wallet = {};
    const action = (operation, body) => runLab(wallet, operation, body, RequestError);
    const message = 'Kaspa Devnet 公開メッセージ';
    const key = await action('generate', { algorithm });
    assert.deepEqual(Object.keys(key), ['algorithm', 'publicKeyBytes', 'signatureBytes', 'keyFingerprint', 'keygenMs', 'signed']);
    assert.equal(key.publicKeyBytes, publicKeyBytes);
    assert.match(key.keyFingerprint, /^[0-9a-f]{64}$/);
    const signed = await action('sign', { message });
    assert.deepEqual(Object.keys(signed.signed), ['hash', 'signatureBytes', 'signMs']);
    assert.equal(signed.signed.signatureBytes, signatureBytes);
    const accepted = await action('verify', { message });
    assert.equal(accepted.valid, true);
    assert.equal(accepted.hash, signed.signed.hash);
    assert.equal((await action('verify', { message: message + '!' })).valid, false);
    const rejected = await action('test', { message });
    assert.deepEqual(Object.keys(rejected), ['altered-message', 'damaged-signature', 'missing-signature', 'different-public-key', 'different-context']);
    assert.ok(Object.values(rejected).every(item => !item.valid));
    await action('generate', { algorithm });
    await assert.rejects(action('verify', { message }), { status: 409 });
    console.log(JSON.stringify({ algorithm, publicKeyBytes, signatureBytes,
      keygenMs: key.keygenMs, signMs: signed.signed.signMs, verifyMs: accepted.ms }));
  });
}

test('input validation and isolated sessions', async () => {
  const wallet = {};
  const action = (name, body) => runLab(wallet, name, body, RequestError);
  assert.equal(await action('status'), null);
  await assert.rejects(action('sign', { message: 'public' }), { status: 409 });
  await assert.rejects(action('generate', { algorithm: 'ml-kem-512' }), { status: 400 });
  await action('generate', { algorithm: 'ml-dsa-44' });
  await assert.rejects(action('sign', { message: 'あ'.repeat(683) }), { status: 400 });
  assert.equal(await runLab({}, 'status'), null);
});
