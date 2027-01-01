import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ROLES, canAccess, canDeleteExpense } from './permissions';
import { expenseChanges, expenseProblem, filterExpenses, summarise, toUSD } from './expenses';
import { Expense } from './types';

const make = (patch: Partial<Expense> = {}): Expense => ({
  id: 'EX-1', expenseNumber: 'EXP-CRES-00001', date: '2026-03-10', category: 'Utilities', department: 'Administration', payee: 'Power Co (Pty) Ltd',
  description: 'Electricity for March', amount: 100, currency: 'USD', exchangeRate: 1, amountUSD: 100, paymentMethod: 'Bank Transfer', reference: 'INV-77',
  status: 'Pending', notes: '', capturedBy: 'Ada Example', timestamp: '2026-03-10T08:00:00.000Z', ...patch,
});

test('only management roles may open the Expenses page', () => {
  const allowed = ALL_ROLES.filter(r => canAccess(r, 'expenses'));
  assert.deepEqual(allowed.sort(), ['Accountant', 'Admin', 'Director', 'Finance', 'Finance Manager', 'General Manager', 'Treasurer']);
  for (const r of ['Receptionist', 'Cashier', 'Chef/Kitchen', 'Butler/Events', 'Butcher/Cafe'] as const) assert.equal(canAccess(r, 'expenses'), false);
});

test('only Admin and General Manager may delete an expense', () => {
  assert.deepEqual(ALL_ROLES.filter(canDeleteExpense).sort(), ['Admin', 'Director', 'General Manager']);
});

test('a valid expense passes and bad ones are explained', () => {
  assert.equal(expenseProblem(make()), null);
  assert.equal(expenseProblem(make({ amount: 0 })), 'Enter an amount above zero.');
  assert.equal(expenseProblem(make({ amount: -5, amountUSD: -5 })), 'Enter an amount above zero.');
  assert.match(expenseProblem(make({ date: '2026-02-30' }))!, /date/);
  assert.match(expenseProblem(make({ category: 'Nope' }))!, /category/);
  assert.match(expenseProblem(make({ department: '' }))!, /department/);
  assert.match(expenseProblem(make({ payee: '  ' }))!, /payee/);
  assert.match(expenseProblem(make({ currency: 'EUR' as any }))!, /currency/);
  assert.equal(expenseProblem(make({ currency: 'EUR' as any, exchangeRate: 1, amountUSD: 100, amount: 100 }), ['USD', 'EUR']), null);
  assert.match(expenseProblem(make({ status: 'Lost' as any }))!, /status/);
  assert.match(expenseProblem(make({ paymentMethod: 'Barter' }))!, /paid/);
  assert.match(expenseProblem(null)!, /Check/);
});

test('the US dollar value must match the amount and rate', () => {
  const zar = make({ currency: 'ZAR', amount: 1820, exchangeRate: 18.2, amountUSD: toUSD(1820, 18.2) });
  assert.equal(zar.amountUSD, 100);
  assert.equal(expenseProblem(zar), null);
  assert.match(expenseProblem({ ...zar, amountUSD: 50 })!, /does not match/);
  assert.match(expenseProblem(make({ exchangeRate: 2, amountUSD: 100 }))!, /rate/); // USD is always 1
});

const sample = [
  make({ id: '1', date: '2026-01-05', category: 'Utilities', department: 'Administration', amountUSD: 100, amount: 100, status: 'Paid' }),
  make({ id: '2', date: '2026-01-20', category: 'Food & Beverage Supplies', department: 'Restaurant', payee: 'Fresh Farms', amountUSD: 250.5, amount: 250.5, status: 'Approved' }),
  make({ id: '3', date: '2026-02-02', category: 'Utilities', department: 'Pool', amountUSD: 49.5, amount: 49.5, status: 'Pending', reference: 'POOL-9' }),
];

test('filters combine: period, category, department, status and search', () => {
  assert.equal(filterExpenses(sample, {}).length, 3);
  assert.deepEqual(filterExpenses(sample, { from: '2026-01-10', to: '2026-01-31' }).map(e => e.id), ['2']);
  assert.deepEqual(filterExpenses(sample, { category: 'Utilities' }).map(e => e.id), ['1', '3']);
  assert.deepEqual(filterExpenses(sample, { category: 'Utilities', department: 'Pool' }).map(e => e.id), ['3']);
  assert.deepEqual(filterExpenses(sample, { status: 'Paid' }).map(e => e.id), ['1']);
  assert.deepEqual(filterExpenses(sample, { status: 'All', category: 'All', department: 'All' }).length, 3);
  assert.deepEqual(filterExpenses(sample, { q: ' fresh ' }).map(e => e.id), ['2']);
  assert.deepEqual(filterExpenses(sample, { q: 'pool-9' }).map(e => e.id), ['3']);
});

test('summary totals by category, department and month', () => {
  const s = summarise(sample);
  assert.equal(s.count, 3);
  assert.equal(s.totalUSD, 400);
  assert.equal(s.paidUSD, 100);
  assert.equal(s.outstandingUSD, 300);
  assert.deepEqual(s.byCategory.map(r => [r.name, r.totalUSD, r.count]), [['Food & Beverage Supplies', 250.5, 1], ['Utilities', 149.5, 2]]);
  assert.deepEqual(s.byDepartment.map(r => r.name), ['Restaurant', 'Administration', 'Pool']);
  assert.deepEqual(s.byMonth.map(r => [r.name, r.totalUSD]), [['2026-01', 350.5], ['2026-02', 49.5]]);
  assert.deepEqual(summarise([]).byMonth, []);
});

test('edits are described for the audit trail', () => {
  const before = make();
  assert.deepEqual(expenseChanges(before, before), []);
  assert.deepEqual(expenseChanges(before, make({ status: 'Paid', amount: 120 })), ['amount 100 → 120', 'status Pending → Paid']);
});
