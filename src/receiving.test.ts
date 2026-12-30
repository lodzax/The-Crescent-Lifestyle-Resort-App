import test from 'node:test';
import assert from 'node:assert/strict';
import { lineTotal, totalText, unitCostFor, unitCostText } from './receiving';

test('a line total is quantity x unit cost to the cent', () => {
  assert.equal(lineTotal(10, 2.5), 25);
  assert.equal(lineTotal(3, 33.3333), 100);
  assert.equal(lineTotal(0.1, 0.1), 0.01);
});

test('entering the total works out a unit cost that gives the same total back', () => {
  for (const [q, t] of [[3, 100], [7, 45.5], [12.5, 99.99], [0.3, 10], [48, 1234.56]]) {
    assert.equal(lineTotal(q, unitCostFor(q, t)), t, `${q} for ${t}`);
  }
  assert.equal(unitCostFor(0, 10), 0);
});

test('text helpers for the form leave a field blank until there is enough to work out', () => {
  assert.equal(totalText('4', '2.5'), '10');
  assert.equal(totalText('', '2.5'), '');
  assert.equal(totalText('4', ''), '');
  assert.equal(unitCostText('4', '10'), '2.5');
  assert.equal(unitCostText('3', '100'), '33.3333');
  assert.equal(unitCostText('0', '100'), '');
  assert.equal(unitCostText('4', ''), '');
});
