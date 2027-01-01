import { OperationalRole } from './types';

// A requisition is a request from staff to buy something. It goes to the General Manager, then Finance, and is
// finished by an Accountant or a Director. Shared by the Requisitions page and the server so both apply the same rules.

export type RequisitionStage = 'gm' | 'finance' | 'final';
export type RequisitionStatus = 'Awaiting General Manager' | 'Awaiting Finance' | 'Awaiting Accountant or Director' | 'Flagged for clarification' | 'Approved' | 'Disbursed' | 'Acquitted' | 'Rejected' | 'Cancelled';

export const STAGES: { stage: RequisitionStage; status: RequisitionStatus; label: string; roles: OperationalRole[] }[] = [
  { stage: 'gm', status: 'Awaiting General Manager', label: 'General Manager', roles: ['General Manager'] },
  { stage: 'finance', status: 'Awaiting Finance', label: 'Finance or Finance Manager', roles: ['Finance', 'Finance Manager'] },
  { stage: 'final', status: 'Awaiting Accountant or Director', label: 'Accountant or Director', roles: ['Accountant', 'Director'] },
];
export const REQUISITION_PRIORITIES = ['Normal', 'Urgent'] as const;
export const REQUISITION_UNITS = ['each', 'kg', 'litre', 'box', 'pack', 'set', 'hour', 'service'];

export interface RequisitionLine { description: string; quantity: number; unit: string; unitCostUSD: number }
export interface RequisitionStep {
  stage: RequisitionStage;
  // Flagged: an approver asked the requester a question. Clarified: the requester answered it.
  decision: 'Approved' | 'Rejected' | 'Not needed' | 'Flagged' | 'Clarified' | 'Edited';
  byId: string; byName: string; byRole: string;
  note: string;
  at: string;
  signature?: string; // on an approval: the code the QR carries, so the approval can be verified
  voided?: true; // an approval given to an earlier version of the requisition; the requester has since changed it
}

// Money paid out once a requisition is approved, and the account of how it was spent
export const DISBURSEMENT_METHODS = ['Cash', 'Bank Transfer', 'Mobile Pay', 'Cheque'] as const;
export interface Disbursement { amountUSD: number; method: string; reference: string; date: string; note: string; byId: string; byName: string; byRole: string; at: string }
export interface Acquittal { spentUSD: number; returnedUSD: number; receipts: string; note: string; byId: string; byName: string; byRole: string; at: string }
export interface Requisition {
  id: string;
  number: string; // set by the server
  title: string;
  department: string;
  neededBy: string; // yyyy-mm-dd
  priority: (typeof REQUISITION_PRIORITIES)[number];
  justification: string;
  items: RequisitionLine[];
  totalUSD: number; // set by the server
  requestedBy: { id: string; name: string; role: string }; // set by the server
  createdAt: string;
  status: RequisitionStatus;
  flaggedAt?: RequisitionStage; // while flagged: the step that asked, and that gets it back once it is answered
  steps: RequisitionStep[];
  disbursement?: Disbursement;
  acquittal?: Acquittal;
  updatedAt: string;
}

const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const lineTotal = (l: { quantity: number; unitCostUSD: number }) => money(l.quantity * l.unitCostUSD);
export const totalOf = (items: { quantity: number; unitCostUSD: number }[]) => money(items.reduce((s, l) => s + lineTotal(l), 0));

// Treasurer and Finance Manager pay out an approved requisition and account for what was spent
export const CASHIER_ROLES = ['Treasurer', 'Finance Manager'];
// ... and never one they raised or approved themselves
export const approvedBy = (user: { id: string }, r: Pick<Requisition, 'steps'>) => r.steps.some(x => x.decision === 'Approved' && !x.voided && x.byId === user.id);
export const canDisburse = (user: { id: string; role: string }, r: Pick<Requisition, 'status' | 'requestedBy' | 'steps'>) =>
  r.status === 'Approved' && CASHIER_ROLES.includes(user.role) && r.requestedBy.id !== user.id && !approvedBy(user, r);
export const canAcquit = (user: { id: string; role: string }, r: Pick<Requisition, 'status' | 'requestedBy'>) =>
  r.status === 'Disbursed' && CASHIER_ROLES.includes(user.role) && r.requestedBy.id !== user.id;

export const isOpen = (status: RequisitionStatus) => STAGES.some(s => s.status === status) || status === 'Flagged for clarification';
export const stageOf = (status: RequisitionStatus) => STAGES.find(s => s.status === status) || null;

// Where a new requisition starts. A General Manager's own request has no one above to send it to at the first step.
export const firstStatus = (role: string): RequisitionStatus => (role === 'General Manager' ? 'Awaiting Finance' : 'Awaiting General Manager');

// The next status after an approval
export function afterApproval(status: RequisitionStatus): RequisitionStatus {
  const i = STAGES.findIndex(s => s.status === status);
  return i >= 0 && i < STAGES.length - 1 ? STAGES[i + 1].status : 'Approved';
}

// Whether this person may approve or reject it now: the role of the step it is waiting at, and never their own request
export function canDecide(user: { id: string; role: string }, r: Pick<Requisition, 'status' | 'requestedBy'>): boolean {
  const s = stageOf(r.status);
  return !!s && (s.roles as string[]).includes(user.role) && r.requestedBy.id !== user.id;
}

// Everyone sees their own requests; the people who approve, and the Admin, see all of them
// Asking the requester a question is open to whoever could approve the step it is at
export const canFlag = canDecide;
// Only the person who raised it answers a flag
export const canClarify = (user: { id: string }, r: Pick<Requisition, 'status' | 'requestedBy'>) => r.status === 'Flagged for clarification' && r.requestedBy.id === user.id;
export const statusOfStage = (stage: RequisitionStage): RequisitionStatus => STAGES.find(s => s.stage === stage)!.status;
// The decision a step ended with (approved, rejected or skipped), as opposed to a question asked or answered
export const decisionAt = (r: Pick<Requisition, 'steps'>, stage: RequisitionStage) => r.steps.find(x => !x.voided && x.stage === stage && (x.decision === 'Approved' || x.decision === 'Rejected' || x.decision === 'Not needed'));
export const hasApproval = (r: Pick<Requisition, 'steps'>) => r.steps.some(x => x.decision === 'Approved' && !x.voided);

// The author may change it before the first approver has approved, and while it is flagged (when it may also restart the approvals)
export const canEdit = (user: { id: string }, r: Pick<Requisition, 'status' | 'requestedBy' | 'steps'>) =>
  r.requestedBy.id === user.id && STAGES.some(s => s.status === r.status) && !hasApproval(r);
export const canEditFlagged = (user: { id: string }, r: Pick<Requisition, 'status' | 'requestedBy'>) => canClarify(user, r);

const CONTENT_FIELDS = ['title', 'department', 'neededBy', 'priority', 'justification'] as const;
const itemsKey = (items: RequisitionLine[]) => JSON.stringify(items.map(l => [l.description.trim(), l.quantity, l.unit, l.unitCostUSD]));
// Which details differ between what is on record and what the requester now sends
export function changedFields(before: Pick<Requisition, 'title' | 'department' | 'neededBy' | 'priority' | 'justification' | 'items'>, after: typeof before): string[] {
  const out: string[] = CONTENT_FIELDS.filter(f => String(before[f]).trim() !== String(after[f]).trim());
  if (itemsKey(before.items) !== itemsKey(after.items)) out.push('items');
  return out;
}

// Counts and values for the manager dashboard
export function requisitionSummary(list: Requisition[], user: { id: string; role: string }) {
  const sum = (rs: Requisition[], f: (r: Requisition) => number) => money(rs.reduce((t, r) => t + f(r), 0));
  const by = (...st: RequisitionStatus[]) => list.filter(r => st.includes(r.status));
  const inApproval = by('Awaiting General Manager', 'Awaiting Finance', 'Awaiting Accountant or Director', 'Flagged for clarification');
  const toPay = by('Approved'), toAcquit = by('Disbursed'), closed = by('Acquitted');
  return {
    needsMe: list.filter(r => canDecide(user, r) || canClarify(user, r) || canDisburse(user, r) || canAcquit(user, r)),
    inApproval: { count: inApproval.length, totalUSD: sum(inApproval, r => r.totalUSD) },
    flagged: by('Flagged for clarification').length,
    awaitingDisbursement: { count: toPay.length, totalUSD: sum(toPay, r => r.totalUSD) },
    awaitingAcquittal: { count: toAcquit.length, outstandingUSD: sum(toAcquit, r => r.disbursement?.amountUSD || 0) },
    acquitted: { count: closed.length, spentUSD: sum(closed, r => r.acquittal?.spentUSD || 0), returnedUSD: sum(closed, r => r.acquittal?.returnedUSD || 0) },
    rejected: by('Rejected').length,
  };
}

// What the Treasurer or Finance Manager enters
export function disbursementProblem(doc: any, approvedUSD: number): string | null {
  if (!doc || typeof doc !== 'object') return 'Check the disbursement.';
  if (typeof doc.amountUSD !== 'number' || !Number.isFinite(doc.amountUSD) || doc.amountUSD <= 0) return 'Enter the amount paid out.';
  if (money(doc.amountUSD) !== doc.amountUSD) return 'The amount can have at most two decimal places.';
  if (doc.amountUSD > approvedUSD + 0.004) return `The amount cannot be more than the approved USD ${approvedUSD.toFixed(2)}.`;
  if (!(DISBURSEMENT_METHODS as readonly string[]).includes(doc.method)) return 'Choose how it was paid.';
  if (!isDay(doc.date)) return 'Enter the date it was paid.';
  const ref = typeof doc.reference === 'string' ? doc.reference.trim() : '';
  if (ref.length > 60) return 'The reference is too long.';
  if (doc.method !== 'Cash' && !ref) return 'Enter the reference (transfer number, cheque number or mobile payment code).';
  if (typeof doc.note === 'string' && doc.note.length > 500) return 'The note is too long.';
  return null;
}

// What is entered to account for a disbursement: what was spent and what came back must add up to what was paid out
export function acquittalProblem(doc: any, disbursedUSD: number): string | null {
  if (!doc || typeof doc !== 'object') return 'Check the acquittal.';
  for (const k of ['spentUSD', 'returnedUSD'] as const) {
    if (typeof doc[k] !== 'number' || !Number.isFinite(doc[k]) || doc[k] < 0) return k === 'spentUSD' ? 'Enter the amount spent (0 if none).' : 'Enter the amount returned (0 if none).';
    if (money(doc[k]) !== doc[k]) return 'Amounts can have at most two decimal places.';
  }
  if (Math.abs(money(doc.spentUSD + doc.returnedUSD) - disbursedUSD) > 0.004) return `Spent plus returned must equal the USD ${disbursedUSD.toFixed(2)} that was paid out. It is USD ${money(doc.spentUSD + doc.returnedUSD).toFixed(2)}.`;
  const receipts = typeof doc.receipts === 'string' ? doc.receipts.trim() : '';
  if (doc.spentUSD > 0 && !receipts) return 'List the receipts or invoices that support what was spent.';
  if (receipts.length > 500 || (typeof doc.note === 'string' && doc.note.length > 500)) return 'The receipts list or note is too long.';
  return null;
}


export const canSeeAll = (role: string) => role === 'Admin' || CASHIER_ROLES.includes(role) || STAGES.some(s => (s.roles as string[]).includes(role));
export const canSee = (user: { id: string; role: string }, r: Pick<Requisition, 'requestedBy'>) => canSeeAll(user.role) || r.requestedBy.id === user.id;
export const canCancel = (user: { id: string; role: string }, r: Pick<Requisition, 'status' | 'requestedBy'>) =>
  isOpen(r.status) && (r.requestedBy.id === user.id || user.role === 'Admin');

const isDay = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

// What the screen sends: a title, the department, the day it is needed, and at least one costed line
export function requisitionProblem(doc: any): string | null {
  if (!doc || typeof doc !== 'object') return 'Check the requisition.';
  const title = typeof doc.title === 'string' ? doc.title.trim() : '';
  if (!title || title.length > 120) return 'Enter a short title for the requisition.';
  if (typeof doc.department !== 'string' || !doc.department.trim() || doc.department.length > 60) return 'Choose the department the requisition is for.';
  if (!isDay(doc.neededBy)) return 'Enter the date it is needed by.';
  if (!(REQUISITION_PRIORITIES as readonly string[]).includes(doc.priority)) return 'Choose the priority.';
  if (typeof doc.justification !== 'string' || !doc.justification.trim()) return 'Say why it is needed.';
  if (doc.justification.length > 1000) return 'The reason is too long.';
  if (!Array.isArray(doc.items) || doc.items.length === 0) return 'Add at least one item.';
  if (doc.items.length > 50) return 'Too many items in one requisition.';
  for (const l of doc.items) {
    if (!l || typeof l.description !== 'string' || !l.description.trim() || l.description.length > 200) return 'Describe every item.';
    if (typeof l.quantity !== 'number' || !Number.isFinite(l.quantity) || l.quantity <= 0 || l.quantity > 1_000_000) return `Enter the quantity of ${l.description.trim() || 'each item'}.`;
    if (typeof l.unit !== 'string' || !l.unit.trim() || l.unit.length > 20) return 'Choose a unit for every item.';
    if (typeof l.unitCostUSD !== 'number' || !Number.isFinite(l.unitCostUSD) || l.unitCostUSD < 0 || l.unitCostUSD > 10_000_000) return `Enter the estimated cost of ${l.description.trim()}.`;
  }
  if (totalOf(doc.items) <= 0) return 'The requisition has no value. Enter the estimated cost of the items.';
  return null;
}
