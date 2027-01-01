import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ROLES, canAccess } from './permissions';
import { Requisition, afterApproval, canCancel, canClarify, canDecide, canFlag, decisionAt, isOpen, statusOfStage, canSee, firstStatus, requisitionProblem, totalOf } from './requisitions';

const line = { description: 'Deep fryer', quantity: 2, unit: 'each', unitCostUSD: 150.5 };
const good = { title: 'Fryer', department: 'Restaurant', neededBy: '2027-02-01', priority: 'Normal', justification: 'The old one failed', items: [line] };
const req = (status: Requisition['status'], by = 'u1'): Pick<Requisition, 'status' | 'requestedBy'> => ({ status, requestedBy: { id: by, name: 'X', role: 'Cashier' } });

test('every role can open Requisitions', () => assert.deepEqual(ALL_ROLES.filter(r => !canAccess(r, 'requisitions')), []));

test('approval runs General Manager, then Finance, then Accountant or Director', () => {
  assert.equal(firstStatus('Cashier'), 'Awaiting General Manager');
  assert.equal(afterApproval('Awaiting General Manager'), 'Awaiting Finance');
  assert.equal(afterApproval('Awaiting Finance'), 'Awaiting Accountant or Director');
  assert.equal(afterApproval('Awaiting Accountant or Director'), 'Approved');
});

test('a General Manager\'s own request starts at Finance', () => assert.equal(firstStatus('General Manager'), 'Awaiting Finance'));

test('only the role for the current step may decide, and never on their own request', () => {
  const who = (status: Requisition['status']) => ALL_ROLES.filter(role => canDecide({ id: 'approver', role }, req(status))).sort();
  assert.deepEqual(who('Awaiting General Manager'), ['General Manager']);
  assert.deepEqual(who('Awaiting Finance'), ['Finance']);
  assert.deepEqual(who('Awaiting Accountant or Director'), ['Accountant', 'Director']);
  for (const s of ['Approved', 'Rejected', 'Cancelled'] as const) assert.deepEqual(who(s), []);
  assert.equal(canDecide({ id: 'u1', role: 'Finance' }, req('Awaiting Finance', 'u1')), false);
});

test('a requisition is seen by its author and the approvers, not other staff', () => {
  const r = req('Awaiting Finance');
  assert.equal(canSee({ id: 'u1', role: 'Cashier' }, r), true);
  assert.equal(canSee({ id: 'u2', role: 'Cashier' }, r), false);
  for (const role of ['Admin', 'General Manager', 'Finance', 'Accountant', 'Director'] as const) assert.equal(canSee({ id: 'u2', role }, r), true);
});

test('the author or an Admin can cancel while it is open, nobody once it is decided', () => {
  assert.equal(canCancel({ id: 'u1', role: 'Cashier' }, req('Awaiting Finance')), true);
  assert.equal(canCancel({ id: 'u2', role: 'Admin' }, req('Awaiting Finance')), true);
  assert.equal(canCancel({ id: 'u2', role: 'Finance' }, req('Awaiting Finance')), false);
  assert.equal(canCancel({ id: 'u1', role: 'Cashier' }, req('Approved')), false);
});

test('a requisition needs the details and a value', () => {
  assert.equal(requisitionProblem(good), null);
  assert.ok(requisitionProblem({ ...good, title: ' ' }));
  assert.ok(requisitionProblem({ ...good, department: '' }));
  assert.ok(requisitionProblem({ ...good, neededBy: 'soon' }));
  assert.ok(requisitionProblem({ ...good, priority: 'Whenever' }));
  assert.ok(requisitionProblem({ ...good, justification: '' }));
  assert.ok(requisitionProblem({ ...good, items: [] }));
  assert.ok(requisitionProblem({ ...good, items: [{ ...line, quantity: 0 }] }));
  assert.ok(requisitionProblem({ ...good, items: [{ ...line, unitCostUSD: -1 }] }));
  assert.ok(requisitionProblem({ ...good, items: [{ ...line, unitCostUSD: 0 }] }), 'a free requisition has no value');
});

test('the total is worked out in cents', () => assert.equal(totalOf([{ quantity: 3, unitCostUSD: 0.1 }, { quantity: 1, unitCostUSD: 1.15 }]), 1.45));

test('an approver may flag at their own step; only the author answers; a flagged requisition cannot be approved', () => {
  assert.equal(canFlag({ id: 'g', role: 'General Manager' }, req('Awaiting General Manager')), true);
  assert.equal(canFlag({ id: 'g', role: 'Finance' }, req('Awaiting General Manager')), false);
  assert.equal(canFlag({ id: 'u1', role: 'General Manager' }, req('Awaiting General Manager', 'u1')), false, 'not your own');
  const flagged = req('Flagged for clarification');
  for (const role of ALL_ROLES) assert.equal(canDecide({ id: 'x', role }, flagged), false);
  assert.equal(canClarify({ id: 'u1' }, flagged), true);
  assert.equal(canClarify({ id: 'u2' }, flagged), false);
  assert.equal(canClarify({ id: 'u1' }, req('Awaiting Finance')), false);
  assert.equal(isOpen('Flagged for clarification'), true);
  assert.equal(canCancel({ id: 'u1', role: 'Cashier' }, flagged), true);
});

test('an answered flag goes back to the step that asked', () => {
  assert.equal(statusOfStage('gm'), 'Awaiting General Manager');
  assert.equal(statusOfStage('final'), 'Awaiting Accountant or Director');
});

test('a question or answer is not a decision', () => {
  const steps = [
    { stage: 'gm', decision: 'Flagged', byId: 'g', byName: 'G', byRole: 'General Manager', note: 'why?', at: 'a' },
    { stage: 'gm', decision: 'Clarified', byId: 'u1', byName: 'U', byRole: 'Cashier', note: 'because', at: 'b' },
  ] as Requisition['steps'];
  assert.equal(decisionAt({ steps }, 'gm'), undefined);
  assert.equal(decisionAt({ steps: [...steps, { ...steps[0], decision: 'Approved' }] }, 'gm')?.decision, 'Approved');
});
