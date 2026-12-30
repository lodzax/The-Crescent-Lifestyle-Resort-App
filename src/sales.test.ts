import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TERMINALS, currentTerminalName, terminalForDepartment } from './sales';

test('the Espresso Bar is now the Cafe Bar, and the old name still maps to it', () => {
  assert.ok(TERMINALS.includes('Cafe Bar'));
  assert.ok(!TERMINALS.includes('Espresso Bar'));
  assert.equal(terminalForDepartment('Cafe'), 'Cafe Bar');
  assert.equal(currentTerminalName('Espresso Bar'), 'Cafe Bar');
  assert.equal(currentTerminalName('Dining Room'), 'Restaurant');
});

test('terminals are named after the inventory departments, and the old names still map', () => {
  for (const name of ['Restaurant', 'Butchery', 'Conferencing']) assert.ok(TERMINALS.includes(name), name);
  for (const old of ['Dining Room', 'The Butchery', 'Conferences']) assert.ok(!TERMINALS.includes(old), old);
  assert.deepEqual(['Restaurant', 'Butchery', 'Conferencing', 'Cafe'].map(terminalForDepartment), ['Restaurant', 'Butchery', 'Conferencing', 'Cafe Bar']);
  assert.deepEqual(['Dining Room', 'The Butchery', 'Conferences', 'Entrance Gate', 'Pool'].map(currentTerminalName), ['Restaurant', 'Butchery', 'Conferencing', 'Entrance Gate', 'Pool']);
});
