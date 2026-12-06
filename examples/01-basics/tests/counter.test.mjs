// docker compose exec -T node-connection node --input-type=module < examples/01-basics/tests/counter.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { counterFee, counterValues } from './counter/counter.mjs';

test('Counter checks actual Silverscript declarations locally', () => {
  function python(input) {
    return JSON.parse(execFileSync('python3', ['-I', 'counter/silverscript.py'], {
      input: JSON.stringify(input), encoding: 'utf8',
    }));
  }
  const artifact = python({ action: 'compile', count: 0 });
  assert.match(artifact.bytecode, /^[0-9a-f]+$/);
  assert.ok(artifact.call);
  const action = { action: 'check', count: 0, covenantId: '11'.repeat(32),
    inputValue: 100_000_000, outputValue: 99_990_000 };
  assert.equal(python({ ...action, nextCount: 1 }).valid, true);
  assert.equal(python({ ...action, nextCount: 2 }).valid, false);
});

test('Counter fee is included before accepting the input value', () => {
  const fee = counterFee(500n, 2n);
  assert.equal(counterValues(100_000_001n, fee, true), null);
  assert.equal(counterValues(fee, fee, false), null);
  assert.deepEqual(counterValues(1_000_000_000n, fee, true), {
    locked: 100_000_000n, change: 1_000_000_000n - 100_000_000n - fee,
  });
  assert.deepEqual(counterValues(100_000_000n, fee, false), {
    locked: 100_000_000n - fee, change: 0n,
  });
});
