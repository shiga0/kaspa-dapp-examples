// docker compose exec -T node-connection node --input-type=module < examples/06-security/timelock/tests/timelock.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { canUnlock, recoveryValue } from './06-security/timelock/scripts/timelock.mjs';

const publicKey = '79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
function script(parameters) {
  return JSON.parse(execFileSync('python3', ['-I', '06-security/timelock/scripts/silverscript.py'], {
    input: JSON.stringify({ publicKey, unlockDaa: 1000, ...parameters }), encoding: 'utf8',
  }));
}

test('Silverscript commits to the owner pubkey and absolute DAA', () => {
  const { bytecode } = script({ action: 'compile' });
  assert.match(bytecode, /^[0-9a-f]+$/);
  assert.notEqual(bytecode, script({ action: 'compile', unlockDaa: 1001 }).bytecode);
  assert.notEqual(bytecode, script({ action: 'compile',
    publicKey: 'c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5',
  }).bytecode);
});

test('local script rejects short locktime, timestamp domain, final sequence, and invalid signatures', () => {
  for (const [lockTime, sequence, reason] of [
    [0, '0', /locktime requirement not satisfied/i],
    [999, '0', /locktime requirement not satisfied/i],
    [500_000_000_000, '0', /lock|verify|range/i],
    [1000, String((1n << 64n) - 1n), /finalized/i],
    [1000, '0', /signature|verif/i],
  ]) {
    const result = script({ action: 'check', lockTime, sequence });
    assert.equal(result.valid, false);
    assert.match(result.detail, reason);
  }
});

test('strict consensus DAA boundary and insufficient fee handling', () => {
  assert.equal(canUnlock(999n, 1000n), false);
  assert.equal(canUnlock(1000n, 1000n), false);
  assert.equal(canUnlock(1001n, 1000n), true);
  assert.equal(recoveryValue(1000n, 1000n), null);
  assert.equal(recoveryValue(999n, 1000n), null);
  assert.equal(recoveryValue(100_000_000n, 1_000n), 99_999_000n);
});
