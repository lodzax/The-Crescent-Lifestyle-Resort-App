import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ROLES, canAccess } from './permissions';
import { Requisition, acquittalProblem, afterApproval, canAcquit, canDisburse, canEdit, changedFields, disbursementProblem, hasApproval, requisitionSummary, canCancel, canClarify, canDecide, canFlag, decisionAt, isOpen, statusOfStage, canSee, firstStatus, requisitionProblem, totalOf } from './requisitions';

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
  assert.deepEqual(who('Awaiting Finance'), ['Finance', 'Finance Manager']);
  assert.deepEqual(who('Awaiting Accountant or Director'), ['Accountant', 'Director']);
  for (const s of ['Approved', 'Rejected', 'Cancelled'] as const) assert.deepEqual(who(s), []);
  assert.equal(canDecide({ id: 'u1', role: 'Finance' }, req('Awaiting Finance', 'u1')), false);
});

test('a requisition is seen by its author and the approvers, not other staff', () => {
  const r = req('Awaiting Finance');
  assert.equal(canSee({ id: 'u1', role: 'Cashier' }, r), true);
  assert.equal(canSee({ id: 'u2', role: 'Cashier' }, r), false);
  for (const role of ['Admin', 'General Manager', 'Finance', 'Accountant', 'Director', 'Treasurer', 'Finance Manager'] as const) assert.equal(canSee({ id: 'u2', role }, r), true);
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

const step = (decision: string, stage = 'gm', extra = {}) => ({ stage, decision, byId: 'a', byName: 'A', byRole: 'General Manager', note: '', at: 't', ...extra }) as Requisition['steps'][number];
const full = (status: Requisition['status'], steps: Requisition['steps'] = [], by = 'u1') => ({ status, steps, requestedBy: { id: by, name: 'X', role: 'Cashier' } });

test('the author edits until the first approver approves, and a voided approval does not count', () => {
  assert.equal(canEdit({ id: 'u1' }, full('Awaiting General Manager')), true);
  assert.equal(canEdit({ id: 'u2' }, full('Awaiting General Manager')), false, 'only the author');
  assert.equal(canEdit({ id: 'u1' }, full('Awaiting Finance', [step('Approved')])), false, 'once approved it is locked');
  assert.equal(canEdit({ id: 'u1' }, full('Awaiting Finance', [step('Not needed')])), true, 'a General Manager\'s own request has not been approved yet');
  assert.equal(canEdit({ id: 'u1' }, full('Awaiting General Manager', [step('Approved', 'gm', { voided: true })])), true);
  assert.equal(hasApproval({ steps: [step('Approved', 'gm', { voided: true })] }), false);
  assert.equal(canEdit({ id: 'u1' }, full('Flagged for clarification')), false, 'a flagged one is changed by answering it');
  assert.equal(canEdit({ id: 'u1' }, full('Approved')), false);
});

test('changes to the details are found', () => {
  const a = { title: 'T', department: 'D', neededBy: '2027-01-01', priority: 'Normal' as const, justification: 'J', items: [{ description: 'x', quantity: 1, unit: 'each', unitCostUSD: 5 }] };
  assert.deepEqual(changedFields(a, { ...a }), []);
  assert.deepEqual(changedFields(a, { ...a, title: ' T ' }), [], 'spaces do not count');
  assert.deepEqual(changedFields(a, { ...a, title: 'U', priority: 'Urgent' }).sort(), ['priority', 'title']);
  assert.deepEqual(changedFields(a, { ...a, items: [{ ...a.items[0], quantity: 2 }] }), ['items']);
});

test('only the Treasurer or Finance Manager pay out and acquit, never for their own request', () => {
  const roles = ['Admin', 'General Manager', 'Director', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager', 'Cashier'];
  assert.deepEqual(roles.filter(role => canDisburse({ id: 'z', role }, full('Approved'))).sort(), ['Finance Manager', 'Treasurer']);
  assert.deepEqual(roles.filter(role => canAcquit({ id: 'z', role }, full('Disbursed'))).sort(), ['Finance Manager', 'Treasurer']);
  assert.equal(canDisburse({ id: 'u1', role: 'Treasurer' }, full('Approved', [], 'u1')), false);
  assert.equal(canDisburse({ id: 'a', role: 'Finance Manager' }, full('Approved', [step('Approved', 'finance')])), false, 'not one they approved');
  assert.equal(canDisburse({ id: 'a', role: 'Finance Manager' }, full('Approved', [step('Approved', 'finance', { voided: true })])), true, 'a voided approval does not count');
  assert.equal(canDisburse({ id: 'z', role: 'Treasurer' }, full('Awaiting Finance')), false, 'not before it is approved');
  assert.equal(canAcquit({ id: 'z', role: 'Treasurer' }, full('Approved')), false, 'not before it is paid out');
});

test('a disbursement is a real payment of no more than was approved', () => {
  const ok = { amountUSD: 100, method: 'Bank Transfer', reference: 'TRF1', date: '2027-01-05', note: '' };
  assert.equal(disbursementProblem(ok, 100), null);
  assert.equal(disbursementProblem({ ...ok, amountUSD: 60 }, 100), null, 'part of it is fine');
  assert.ok(disbursementProblem({ ...ok, amountUSD: 100.01 }, 100), 'not more than approved');
  assert.ok(disbursementProblem({ ...ok, amountUSD: 0 }, 100));
  assert.ok(disbursementProblem({ ...ok, method: 'Barter' }, 100));
  assert.ok(disbursementProblem({ ...ok, date: 'yesterday' }, 100));
  assert.ok(disbursementProblem({ ...ok, reference: '' }, 100), 'a transfer needs its reference');
  assert.equal(disbursementProblem({ ...ok, method: 'Cash', reference: '' }, 100), null);
});

test('an acquittal accounts for every dollar that was paid out', () => {
  const ok = { spentUSD: 90, returnedUSD: 10, receipts: 'Receipt 12', note: '' };
  assert.equal(acquittalProblem(ok, 100), null);
  assert.ok(acquittalProblem({ ...ok, returnedUSD: 5 }, 100), 'must add up');
  assert.ok(acquittalProblem({ ...ok, spentUSD: 95, returnedUSD: 10 }, 100), 'no more than was paid');
  assert.ok(acquittalProblem({ ...ok, receipts: '' }, 100), 'spending needs receipts');
  assert.equal(acquittalProblem({ spentUSD: 0, returnedUSD: 100, receipts: '', note: '' }, 100), null, 'all returned needs none');
  assert.ok(acquittalProblem({ ...ok, spentUSD: -10, returnedUSD: 110 }, 100));
  assert.equal(acquittalProblem({ spentUSD: 33.33, returnedUSD: 66.67, receipts: 'r', note: '' }, 100), null, 'cents add up');
});

test('the dashboard summary counts each stage and what is waiting for this person', () => {
  const mk = (id: string, status: Requisition['status'], totalUSD: number, extra = {}) => ({ id, status, totalUSD, requestedBy: { id: 'u1', name: 'X', role: 'Cashier' }, steps: [], ...extra }) as unknown as Requisition;
  const list = [
    mk('1', 'Awaiting General Manager', 100), mk('2', 'Awaiting Finance', 50), mk('3', 'Flagged for clarification', 25),
    mk('4', 'Approved', 200), mk('5', 'Disbursed', 80, { disbursement: { amountUSD: 70 } }),
    mk('6', 'Acquitted', 40, { acquittal: { spentUSD: 35, returnedUSD: 5 } }), mk('7', 'Rejected', 9),
  ];
  const gm = requisitionSummary(list, { id: 'g', role: 'General Manager' });
  assert.deepEqual(gm.needsMe.map(r => r.id), ['1']);
  assert.deepEqual(gm.inApproval, { count: 3, totalUSD: 175 });
  assert.equal(gm.flagged, 1);
  assert.deepEqual(gm.awaitingDisbursement, { count: 1, totalUSD: 200 });
  assert.deepEqual(gm.awaitingAcquittal, { count: 1, outstandingUSD: 70 });
  assert.deepEqual(gm.acquitted, { count: 1, spentUSD: 35, returnedUSD: 5 });
  assert.equal(gm.rejected, 1);
  assert.deepEqual(requisitionSummary(list, { id: 't', role: 'Treasurer' }).needsMe.map(r => r.id), ['4', '5']);
  assert.deepEqual(requisitionSummary(list, { id: 'u1', role: 'Cashier' }).needsMe.map(r => r.id), ['3']);
});
