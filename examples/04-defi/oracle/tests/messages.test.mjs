import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { MAX_PRICE, SCALE, priceMessage, verifyReport, verifyReports } from './04-defi/oracle/scripts/messages.mjs';

const sdk = createRequire(import.meta.url)('./sdk/kaspa.js');
const oracle = 'a1'.repeat(32);
const now = 1_800_000_000;
const round = 7;

function fixtures(t) {
  const keys = Array.from({ length: 3 }, () => {
    const pair = sdk.Keypair.random();
    try { return new sdk.PrivateKey(pair.privateKey); } finally { pair.free(); }
  });
  t.after(() => keys.forEach(key => key.free()));
  const reports = keys.map((key, i) => {
    const pub = key.toPublicKey();
    const report = { oracle, publisher: pub.toString(), network: 'devnet', pair: 'KAS/USD',
      scale: SCALE, price: [5_000_000, 5_100_000, 20_000_000][i], observed: now, round };
    pub.free();
    return { ...report, signature: sdk.signMessage({ message: priceMessage(report), privateKey: key }) };
  });
  return { reports, expected: { oracle, keys: reports.map(report => report.publisher), round, now } };
}

test('registered SDK Schnorr reports decode to the median with a 64-byte signature', t => {
  const { reports, expected } = fixtures(t);
  assert.equal(verifyReport(sdk, reports[0], expected), 5_000_000);
  assert.equal(verifyReports(sdk, reports, expected), 5_100_000);
  assert.equal(Buffer.byteLength(priceMessage(reports[0])), 206);
  assert.equal(Buffer.from(reports[0].signature, 'hex').length, 64);
});

test('report mutation, replay outside expected round and duplicated keys are rejected', t => {
  const { reports, expected } = fixtures(t);
  for (const changes of [{ price: 5_000_001 }, { network: 'mainnet' }, { oracle: '00'.repeat(32) },
    { scale: 100 }, { pair: 'KAS/EUR' }, { observed: now + 31 }, { observed: now - 301 },
    { publisher: reports[1].publisher }, { round: round - 1 }, { signature: '00'.repeat(64) }]) {
    assert.throws(() => verifyReport(sdk, { ...reports[0], ...changes }, expected));
  }
  assert.throws(() => verifyReports(sdk, [reports[0], reports[0], reports[2]], expected));
  assert.throws(() => verifyReports(sdk, reports.slice(0, 2), expected));
});

test('canonical format rejects delimiter injection and out-of-range integers', t => {
  const { reports } = fixtures(t);
  for (const price of [0, -1, MAX_PRICE + 1, Number.MAX_SAFE_INTEGER + 1, '100', 1.25]) {
    assert.throws(() => priceMessage({ ...reports[0], price }), RangeError);
  }
  assert.throws(() => priceMessage({ ...reports[0], oracle: oracle + '\nother' }), RangeError);
});
