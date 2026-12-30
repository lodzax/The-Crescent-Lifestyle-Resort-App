import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TERMINALS, currentTerminalName, terminalForDepartment } from './sales';

test('the Espresso Bar is now the Cafe Bar, and the old name still maps to it', () => {
  assert.ok(TERMINALS.includes('Cafe Bar'));
  assert.ok(!TERMINALS.includes('Espresso Bar'));
  assert.equal(terminalForDepartment('Cafe'), 'Cafe Bar');
  assert.equal(currentTerminalName('Espresso Bar'), 'Cafe Bar');
  assert.equal(currentTerminalName('Dining Room'), 'Dining Room');
});
