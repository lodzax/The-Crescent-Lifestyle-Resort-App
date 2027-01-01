import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ROLES } from './permissions';
import { canCountStock, countProblem, gram } from './stockCounts';

const doc = (patch: object = {}) => ({ location: 'Kitchen', date: '2026-03-01', items: [{ inventoryId: 'INV1', counted: 4.5 }], notes: '', ...patch });

test('a stock count is validated', () => {
  assert.equal(countProblem(doc()), null);
  assert.match(countProblem(doc({ location: 'Pool' }))!, /where/);
  assert.match(countProblem(doc({ date: 'today' }))!, /date/);
  assert.match(countProblem(doc({ items: [] }))!, /at least one/);
  assert.match(countProblem(doc({ items: [{ inventoryId: 'INV1', counted: -1 }] }))!, /zero or more/);
  assert.match(countProblem(doc({ items: [{ inventoryId: 'INV1', counted: 1.2345 }] }))!, /gram/);
  assert.match(countProblem(doc({ items: [{ inventoryId: 'INV1', counted: 1 }, { inventoryId: 'INV1', counted: 2 }] }))!, /twice/);
  assert.equal(countProblem(doc({ items: [{ inventoryId: 'INV1', counted: 0 }] })), null, 'a count of zero is valid');
});

test('variances are worked out to the gram', () => assert.equal(gram(7.125 - 6.8), 0.325));

test('who may count: kitchen staff the Kitchen, till staff the terminals, never Finance', () => {
  assert.deepEqual(ALL_ROLES.filter(r => canCountStock(r, 'Kitchen')).sort(), ['Admin', 'Chef/Kitchen', 'Director', 'General Manager']);
  assert.ok(!canCountStock('Finance', 'Butchery') && !canCountStock('Finance', 'Cafe Bar'));
  assert.ok(canCountStock('Butcher/Cafe', 'Butchery') && canCountStock('Cashier', 'Cafe Bar') && !canCountStock('Butcher/Cafe', 'Kitchen'));
});
