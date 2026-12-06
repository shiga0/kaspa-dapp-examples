// docker compose exec -T node-connection node --input-type=module < examples/06-security/multisig/tests/multisig.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { netAmount, signatureCall } from './06-security/multisig/scripts/multisig.mjs';

const publicKeys = [
  '79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
  'c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5',
  'f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9',
];
function sdk(parameters) {
  return JSON.parse(execFileSync('python3', ['-I', '06-security/multisig/scripts/silverscript.py'], {
    input: JSON.stringify({ publicKeys, ...parameters }), encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'],
  }));
}
const first = '41' + '00'.repeat(64) + '01';
const second = '41' + '11'.repeat(64) + '01';

test('compile with three distinct keys and encode all three ordered pairs', () => {
  const result = sdk({ action: 'compile' });
  assert.match(result.bytecode, /^[0-9a-f]+$/);
  assert.equal(new Set(['0,1', '0,2', '1,2'].map(pair => result.calls[pair])).size, 3);
  for (const pair of ['0,1', '0,2', '1,2']) {
    assert.equal(signatureCall(result.calls[pair], first, second), result.calls[pair]);
    assert.equal(signatureCall(result.calls[pair], second, first), second + first + result.calls[pair].slice(264));
    assert.throws(() => signatureCall(result.calls[pair], '00', second));
  }
  assert.throws(() => sdk({ action: 'compile', publicKeys: [publicKeys[0], publicKeys[0], publicKeys[2]] }));
});

test('local script rejects duplicate, reversed and out-of-range signer slots', () => {
  for (const [first, second] of [[0, 0], [1, 0], [-1, 1], [0, 3]]) {
    const result = sdk({ action: 'check', first, second });
    assert.equal(result.valid, false);
    assert.match(result.detail, /verification failed/i);
  }
  assert.equal(sdk({ action: 'check', first: 0, second: 1 }).valid, false);
});

test('full spend rejects insufficient fee and computes net amount', () => {
  assert.equal(netAmount(50n, 50n), null);
  assert.equal(netAmount(49n, 50n), null);
  assert.equal(netAmount(1_000_000_000n, 10_000n), 999_990_000n);
});
