import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loanValuation } from './04-defi/lending/scripts/lending.mjs';

test('valuation converts sompi, price scale and demo cents without floating point rounding', () => {
  const value = loanValuation('10000000000', 300, 5000000);
  assert.equal(value.collateralValueScaled, '50000000000000000');
  assert.equal(value.collateralRatioBps, '16666');
  assert.equal(value.ltvBps, '6000');
  assert.equal(value.eligible, true);
  assert.equal(loanValuation('10000000000', 300, 3500000).eligible, false);
});

test('certification accepts equality and rejects a one-sompi deficit and out-of-range price', () => {
  assert.equal(loanValuation('1000000000', 100, 12500000).eligible, true);
  assert.equal(loanValuation('999999999', 100, 12500000).eligible, false);
  assert.equal(loanValuation('10000000000', 1000, 100000000).eligible, true);
  assert.equal(loanValuation('1000000000', 100, 100000001).eligible, false);
  assert.equal(loanValuation('1000000000', 100, 0).ltvBps, null);
});
