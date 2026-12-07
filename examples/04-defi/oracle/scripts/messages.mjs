export const SCALE = 100_000_000;
export const MAX_PRICE = 1_000_000_000_000;
export const MAX_ROUND = 2_147_483_647;
export const MAX_OBSERVED = 4_102_444_800;
export const PUBLISHERS = ['a', 'b', 'c'];
const HASH = /^[0-9a-f]{64}$/;
const KEY = /^(02|03)[0-9a-f]{64}$/;

export function priceMessage({ oracle, publisher, price, round, observed }) {
  if (typeof oracle !== 'string' || !HASH.test(oracle) || typeof publisher !== 'string' || !KEY.test(publisher) ||
      !Number.isSafeInteger(price) || price < 1 || price > MAX_PRICE ||
      !Number.isSafeInteger(round) || round < 1 || round > MAX_ROUND ||
      !Number.isSafeInteger(observed) || observed < 1 || observed > MAX_OBSERVED) {
    throw new RangeError('Invalid price message fields.');
  }
  return ['kaspa-dapp-examples/price/v1', 'devnet', oracle, 'KAS', 'USD', SCALE,
    price, round, observed, publisher].join('\n');
}

export function verifyReport(sdk, report, { oracle, keys, round, now }) {
  if (!report || typeof report !== 'object') throw new Error('Provide a signed publisher report.');
  const { publisher, price, observed, signature } = report;
  if (!keys.includes(publisher) || report.oracle !== oracle || report.round !== round ||
      report.network !== 'devnet' || report.pair !== 'KAS/USD' || report.scale !== SCALE ||
      typeof signature !== 'string' || !/^[0-9a-f]{128}$/.test(signature) ||
      observed < now - 300 || observed > now + 30 ||
      !sdk.verifyMessage({ publicKey: publisher, signature, message: priceMessage(report) })) {
    throw new Error('Invalid, stale or mismatched publisher report.');
  }
  return price;
}

export function verifyReports(sdk, reports, expected) {
  if (!Array.isArray(reports) || reports.length !== 3) throw new Error('Three signed reports are required.');
  const prices = reports.map(report => verifyReport(sdk, report, expected));
  if (new Set(reports.map(report => report.publisher)).size !== 3) throw new Error('Duplicate publisher.');
  return prices.sort((a, b) => a - b)[1];
}
