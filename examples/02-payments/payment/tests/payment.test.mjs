import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paymentStatus } from './02-payments/payment/suite.mjs';

test('invoice uses exact sompi and only credited output evidence', () => {
  const invoice = { amount: '200000000', expiresAt: 100 };
  assert.equal(paymentStatus(invoice, 99), 'Unpaid');
  assert.equal(paymentStatus(invoice, 100), 'Expired');
  assert.equal(paymentStatus({ ...invoice, receipt: { amount: invoice.amount } }, 101), 'Pending');
  for (const [amount, status] of [['199999999', 'Underpaid'], ['200000000', 'Paid'], ['200000001', 'Overpaid']]) {
    assert.equal(paymentStatus({ ...invoice, receipt: { amount, acceptedAt: 99 } }, 100), status);
  }
});

test('late acceptance uses the block timestamp rather than refresh time', () => {
  const invoice = { amount: '1', expiresAt: 100, receipt: { amount: '1', acceptedAt: 99 } };
  assert.equal(paymentStatus(invoice, 10_000), 'Paid');
  invoice.receipt.acceptedAt = 100;
  assert.equal(paymentStatus(invoice, 10_000), 'Late Payment');
});
