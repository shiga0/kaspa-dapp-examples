// docker compose exec -T node-connection node --input-type=module < examples/06-security/vault/tests/vault.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { sponsorChange, remainingDaa } from './06-security/vault/scripts/vault.mjs';

const keys = [1, 2, 3, 4].map(value => value.toString(16).padStart(2, '0').repeat(32));
function script(details) {
  return JSON.parse(execFileSync('python3', ['-I', '06-security/vault/scripts/silverscript.py'], {
    input: JSON.stringify({ keys, delay: 500, ...details }), encoding: 'utf8',
  }));
}

test('compile two distinct states and bind the delay and destination keys', () => {
  const vaulted = script({ action: 'compile', stage: 0 });
  const pending = script({ action: 'compile', stage: 1 });
  assert.match(vaulted.bytecode, /^[0-9a-f]+$/);
  assert.notEqual(vaulted.bytecode, pending.bytecode);
  assert.notEqual(pending.bytecode, script({ action: 'compile', stage: 1, delay: 499 }).bytecode);
  assert.notEqual(pending.bytecode, script({ action: 'compile', stage: 1,
    keys: [...keys.slice(0, 3), '05'.repeat(32)] }).bytecode);
  assert.equal(new Set(Object.values(pending.calls)).size, 3);
});

test('local Script rejects shortened sequence, redirected recovery and reduced amount', () => {
  const early = script({ action: 'check', stage: 1, route: 'finalize', sequence: 499 });
  assert.equal(early.valid, false);
  assert.match(early.detail, /sequence|locktime|lock time/i);
  const redirected = script({ action: 'check', stage: 1, route: 'recover', keyIndex: 2 });
  assert.equal(redirected.valid, false);
  assert.match(redirected.lastStatement, /scriptPubKey/);
  const redirectedWithdrawal = script({ action: 'check', stage: 1, route: 'finalize',
    keyIndex: 3, sequence: 500 });
  assert.equal(redirectedWithdrawal.valid, false);
  assert.match(redirectedWithdrawal.lastStatement, /scriptPubKey/);
  const reduced = script({ action: 'check', stage: 0, route: 'request', amount: 999_999_999 });
  assert.equal(reduced.valid, false);
  assert.match(reduced.lastStatement, /value/);
  const immediate = script({ action: 'check', stage: 0, route: 'recover' });
  assert.equal(immediate.valid, false);
  assert.match(immediate.lastStatement, /stage == 1/);
});

test('relative boundary and separate fee funding', () => {
  assert.equal(remainingDaa(1499n, 1000n, 500n), 1n);
  assert.equal(remainingDaa(1500n, 1000n, 500n), 0n);
  assert.equal(remainingDaa(1501n, 1000n, 500n), 0n);
  assert.equal(sponsorChange(1_000_000_001n, 1_000_000_000n, 10_000n), null);
  assert.equal(sponsorChange(10_000n, 0n, 10_000n), null);
  assert.equal(sponsorChange(1_000_000n, 0n, 10_000n), 990_000n);
});
