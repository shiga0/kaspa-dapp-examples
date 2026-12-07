import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collateralMetrics } from './04-defi/stablecoin/scripts/stablecoin.mjs';

test('150% is inclusive and mint limit floors fractions', () => {
  const exact = collateralMetrics('500000000', 90_000_000, 300);
  assert.equal(exact.maximumMint, 300);
  assert.equal(exact.ratioBps, '15000');
  assert.equal(exact.canMint, true);
  const under = collateralMetrics('499999999', 90_000_000, 300);
  assert.equal(under.maximumMint, 299);
  assert.equal(under.canMint, false);
});

test('125% is a strict-below display boundary and zero debt has no ratio', () => {
  assert.equal(collateralMetrics('600000000', 62_500_000, 300).belowLiquidation, false);
  assert.equal(collateralMetrics('599999999', 62_500_000, 300).belowLiquidation, true);
  assert.equal(collateralMetrics('600000000', 62_500_000, 0).ratioBps, null);
  assert.equal(collateralMetrics('10000000000', 100_000_001, 1).canMint, false);
});
