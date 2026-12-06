// docker compose exec -T node-connection node --input-type=module < examples/05-governance/voting/tests/voting.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { voting } from './05-governance/voting/scripts/voting.mjs';
import { counterFee, counterValues } from './counter/counter.mjs';

function python(input) {
  return JSON.parse(execFileSync('python3', ['-I', '05-governance/voting/scripts/silverscript.py'], {
    encoding: 'utf8', input: JSON.stringify(input),
  }));
}

const genesis = { yes: 0, no: 0 };
const max = 2 ** 31 - 1;
const covenantId = '11'.repeat(32);
function validates(before, after, choice, options) {
  return python({ action: 'check', before, after, choice, covenantId,
    inputValue: 100_000_000, outputValue: 99_999_000, ...options }).valid;
}

test('Silverscript compiles both choices and validates the requested sequence', () => {
  const yes = python({ action: 'compile', before: genesis, choice: 1 });
  const no = python({ action: 'compile', before: genesis, choice: 0 });
  assert.match(yes.bytecode, /^[0-9a-f]+$/);
  assert.equal(yes.bytecode, no.bytecode);
  assert.notEqual(yes.call, no.call);
  assert.notEqual(yes.bytecode, python({ action: 'compile', before: { yes: 1, no: 0 } }).bytecode);
  assert.ok(validates(genesis, { yes: 1, no: 0 }, 1));
  assert.ok(validates({ yes: 1, no: 0 }, { yes: 1, no: 1 }, 0));
  assert.ok(validates({ yes: 1, no: 1 }, { yes: 2, no: 1 }, 1));
});

test('Silverscript rejects invalid choices, tallies, IDs, and integer overflow', () => {
  const before = { yes: 1, no: 1 };
  for (const [after, choice] of [
    [{ yes: 3, no: 1 }, 1], [{ yes: 2, no: 2 }, 1], [{ yes: 0, no: 1 }, 1],
    [{ yes: 1, no: 1 }, 1], [{ yes: 1, no: 2 }, 1], [{ yes: 2, no: 1 }, 2],
    [{ yes: 1, no: 2 }, -1],
  ]) assert.equal(validates(before, after, choice), false, JSON.stringify({ after, choice }));
  assert.equal(validates(genesis, { yes: 1, no: 0 }, 1, { outputCovenantId: '22'.repeat(32) }), false);
  assert.equal(validates({ yes: max, no: 0 }, { yes: max + 1, no: 0 }, 1), false);
  assert.equal(validates({ yes: 0, no: max }, { yes: 0, no: max + 1 }, 0), false);
  assert.ok(validates({ yes: max, no: 0 }, { yes: max, no: 1 }, 0));
  assert.equal(voting.next(genesis, 'maybe'), null);
  assert.equal(voting.next({ yes: max, no: 0 }, 'yes'), null);
});

test('state creation and voting reject an input that cannot cover the fee', () => {
  const fee = counterFee(1_000n, 1n);
  assert.equal(counterValues(100_000_001n, fee, true), null);
  assert.equal(counterValues(fee, fee, false), null);
});
