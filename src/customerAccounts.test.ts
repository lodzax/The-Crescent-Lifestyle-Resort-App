import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ROLES, canAccess, canDeleteAccountRecords } from './permissions';
import { accountChanges, accountProblem, ageingOf, balanceOf, chargeProblem, chargeValue, outstandingCharges, paymentProblem, statementFor } from './customerAccounts';
import { AccountPayment, CustomerAccount, POSOrder } from './types';

const account = (patch: Partial<CustomerAccount> = {}): CustomerAccount => ({
  id: 'CA-1', accountNumber: 'CA-00001', name: 'Baobab Safaris (Pty) Ltd', kind: 'Company', contactPerson: 'Thandi Example', phone: '+267 555 0100',
  email: 'accounts@baobab.example', address: '1 Example Road', taxNumber: 'TAX-1', creditLimitUSD: 500, paymentTerms: 'Month end', status: 'Active', notes: '',
  createdBy: 'Ada Example', timestamp: '2026-01-02T08:00:00.000Z', ...patch,
});
const order = (id: string, day: string, total: number, patch: Partial<POSOrder> = {}): POSOrder => ({
  id, orderNumber: `ORD-${id}`, department: 'Restaurant', items: [{ posItem: { id: 'P1', name: 'Steak', category: 'Main Course', priceUSD: total, department: 'Restaurant', available: true }, quantity: 1 }],
  status: 'Completed', totalPriceUSD: total, waiterId: 'S1', timestamp: `${day}T10:00:00.000Z`, customerAccountId: 'CA-1', customerAccountName: 'Baobab Safaris (Pty) Ltd', ...patch,
} as POSOrder);
const payment = (id: string, day: string, usd: number): AccountPayment => ({
  id, receiptNumber: `AR-${id}`, accountId: 'CA-1', date: day, amount: usd, currency: 'USD', exchangeRate: 1, amountUSD: usd, method: 'Bank Transfer',
  reference: '', notes: '', receivedBy: 'Ada Example', timestamp: `${day}T12:00:00.000Z`,
});

test('only management and Finance open the Customer Accounts page; only Admin and General Manager delete', () => {
  assert.deepEqual(ALL_ROLES.filter(r => canAccess(r, 'accounts')).sort(), ['Accountant', 'Admin', 'Director', 'Finance', 'Finance Manager', 'General Manager', 'Treasurer']);
  assert.deepEqual(ALL_ROLES.filter(canDeleteAccountRecords).sort(), ['Admin', 'Director', 'General Manager']);
});

test('account details are validated', () => {
  assert.equal(accountProblem(account()), null);
  assert.equal(accountProblem(account({ name: '  ' })), 'Enter the customer or company name.');
  assert.match(accountProblem(account({ email: 'nope' }))!, /valid email/);
  assert.match(accountProblem(account({ creditLimitUSD: -1 }))!, /credit limit/);
  assert.equal(accountProblem(account({ status: 'Frozen' as never })), 'Choose a status.');
});

test('payments are validated', () => {
  const p = payment('1', '2026-03-05', 100);
  assert.equal(paymentProblem(p), null);
  assert.equal(paymentProblem({ ...p, amount: 0 }), 'Enter an amount above zero.');
  assert.match(paymentProblem({ ...p, currency: 'ZAR', exchangeRate: 18, amount: 180, amountUSD: 50 })!, /does not match/);
  assert.equal(paymentProblem({ ...p, currency: 'ZAR', exchangeRate: 18, amount: 180, amountUSD: 10 }), null);
  assert.equal(paymentProblem({ ...p, method: 'Magic beans' }), 'Choose how it was paid.');
});

test('the balance is charges less payments, with voids and returns taking value off', () => {
  const orders = [
    order('A', '2026-03-03', 100),
    order('B', '2026-03-10', 50, { voided: { at: '2026-03-11T09:00:00.000Z', by: 'Ada', reason: 'mistake' } }),
    order('C', '2026-03-12', 80, { returns: [{ id: 'R1', at: '2026-03-13T09:00:00.000Z', by: 'Ada', reason: 'cold', items: [{ line: 0, quantity: 1 }], amountUSD: 30, amount: 30, restocked: false }] }),
  ];
  assert.equal(chargeValue(orders[1]), 0);
  assert.equal(chargeValue(orders[2]), 50);
  assert.equal(balanceOf('CA-1', orders, []), 150);
  assert.equal(balanceOf('CA-1', orders, [payment('1', '2026-03-20', 120)]), 30);
  assert.equal(balanceOf('CA-1', [...orders, order('Z', '2026-03-14', 10, { customerAccountId: 'CA-2' })], []), 150, 'another account is not counted');
  assert.equal(balanceOf('CA-1', orders, [payment('1', '2026-03-20', 200)]), -50, 'an overpayment is a credit');
});

test('a till may charge only an active account within its credit limit', () => {
  assert.equal(chargeProblem(account(), 100, 400), null);
  assert.match(chargeProblem(account(), 100, 401)!, /over the credit limit of USD 500.00 \(owing USD 100.00\)/);
  assert.equal(chargeProblem(account({ creditLimitUSD: 0 }), 99999, 99999), null, 'zero means no limit');
  assert.match(chargeProblem(account({ status: 'On hold' }), 0, 1)!, /on hold/);
  assert.match(chargeProblem(account({ status: 'Closed' }), 0, 1)!, /closed/);
  assert.match(chargeProblem(null, 0, 1)!, /no longer exists/);
});

test('a monthly statement opens with what was owed, lists the month and closes with what is owed', () => {
  const orders = [order('A', '2026-02-25', 100), order('B', '2026-03-03', 60), order('C', '2026-03-20', 40)];
  const pays = [payment('1', '2026-03-10', 100), payment('2', '2026-04-02', 50)];
  const march = statementFor('CA-1', orders, pays, '2026-03');
  assert.equal(march.openingUSD, 100);
  assert.equal(march.chargesUSD, 100);
  assert.equal(march.creditsUSD, 100);
  assert.equal(march.closingUSD, 100);
  assert.deepEqual(march.lines.map(l => l.ref), ['ORD-B', 'AR-1', 'ORD-C']);
  const feb = statementFor('CA-1', orders, pays, '2026-02');
  assert.deepEqual([feb.openingUSD, feb.chargesUSD, feb.closingUSD], [0, 100, 100]);
  const april = statementFor('CA-1', orders, pays, '2026-04');
  assert.deepEqual([april.openingUSD, april.creditsUSD, april.closingUSD], [100, 50, 50]);
});

test('ageing settles the oldest charges first', () => {
  const orders = [order('A', '2026-01-05', 100), order('B', '2026-02-20', 100), order('C', '2026-03-10', 100)];
  const age = ageingOf('CA-1', orders, [payment('1', '2026-03-12', 150)], '2026-03-15');
  // 150 paid: January's 100 and half of February's. Left: 50 of February (23 days old) and March's 100 (5 days old)
  assert.equal(age.totalUSD, 150);
  assert.equal(age.currentUSD, 150);
  assert.equal(age.d30USD + age.d60USD + age.d90USD, 0);
  const later = ageingOf('CA-1', orders, [payment('1', '2026-03-12', 150)], '2026-04-15');
  assert.equal(later.d30USD, 150, 'what is left of February (54 days old) and March (36 days) is 31-60 days old');
  assert.equal(later.d60USD, 0);
  assert.equal(later.currentUSD, 0);
  assert.equal(later.d30USD + later.d60USD + later.d90USD + later.currentUSD, 150);
});

test('edits are described for the audit trail', () => {
  const after = account({ creditLimitUSD: 1000, status: 'On hold', notes: 'x' });
  assert.deepEqual(accountChanges(account(), after), ['credit limit 500 → 1000', 'status Active → On hold', 'notes changed']);
});

test('orders due: payments settle the oldest orders first and the amounts due add up to the balance', () => {
  const orders = [order('A', '2026-03-01', 100), order('B', '2026-03-05', 60), order('C', '2026-03-09', 40, { voided: { at: '2026-03-10T08:00:00.000Z', by: 'Ada', reason: 'Wrong' } } as Partial<POSOrder>)];
  const due = outstandingCharges('CA-1', orders, [payment('P1', '2026-03-12', 130)]);
  assert.deepEqual(due.map(d => [d.order.id, d.paidUSD, d.dueUSD]), [['B', 30, 30]], 'A is cleared, B is part paid, the voided C is not owed');
  assert.equal(due.reduce((s, d) => s + d.dueUSD, 0), balanceOf('CA-1', orders, [payment('P1', '2026-03-12', 130)]));
  assert.deepEqual(outstandingCharges('CA-1', orders, [payment('P1', '2026-03-12', 160)]), [], 'nothing due once paid in full');
});
