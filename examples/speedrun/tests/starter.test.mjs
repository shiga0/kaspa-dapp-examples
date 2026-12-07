import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const root = pathToFileURL(process.env.SPEEDRUN_EXERCISE + '/');
const { describeNode } = await import(new URL('hello.mjs', root));
const { sumSpendable, verifyPlan } = await import(new URL('transfer.mjs', root));

test('00 reports RPC and Indexer separately', () => {
  assert.deepEqual(describeNode({ node: { network: 'devnet', version: '2.1.0', synced: true }, indexed: { state: 'verified' } }),
    { network: 'devnet', version: '2.1.0', synced: true, indexer: 'verified' });
  assert.deepEqual(describeNode({ node: { network: 'devnet', version: 'fixture', synced: false }, indexed: { state: 'unavailable' } }),
    { network: 'devnet', version: 'fixture', synced: false, indexer: 'unavailable' });
});

test('01 preserves sompi precision and ignores restricted outputs', () => {
  assert.equal(sumSpendable([{ amount: '9007199254740993', spendable: true }, { amount: '4', spendable: false },
    { amount: '2', spendable: true }]), '9007199254740995');
  assert.equal(sumSpendable([]), '0');
});

test('01 rejects inflated or invalid accounting', () => {
  const plan = { input: '10', payment: '6', fee: '1', change: '3' };
  assert.equal(verifyPlan(plan), true);
  assert.equal(verifyPlan({ ...plan, change: '4' }), false);
  assert.equal(verifyPlan({ ...plan, payment: '-1', change: '10' }), false);
  assert.equal(verifyPlan({ ...plan, payment: '0', change: '9' }), false);
});
