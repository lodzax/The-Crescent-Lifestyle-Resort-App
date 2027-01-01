import { OperationalRole } from './types';

// A requisition is a request from staff to buy something. It goes to the General Manager, then Finance, and is
// finished by an Accountant or a Director. Shared by the Requisitions page and the server so both apply the same rules.

export type RequisitionStage = 'gm' | 'finance' | 'final';
export type RequisitionStatus = 'Awaiting General Manager' | 'Awaiting Finance' | 'Awaiting Accountant or Director' | 'Flagged for clarification' | 'Approved' | 'Rejected' | 'Cancelled';

export const STAGES: { stage: RequisitionStage; status: RequisitionStatus; label: string; roles: OperationalRole[] }[] = [
  { stage: 'gm', status: 'Awaiting General Manager', label: 'General Manager', roles: ['General Manager'] },
  { stage: 'finance', status: 'Awaiting Finance', label: 'Finance', roles: ['Finance'] },
  { stage: 'final', status: 'Awaiting Accountant or Director', label: 'Accountant or Director', roles: ['Accountant', 'Director'] },
];
export const REQUISITION_PRIORITIES = ['Normal', 'Urgent'] as const;
export const REQUISITION_UNITS = ['each', 'kg', 'litre', 'box', 'pack', 'set', 'hour', 'service'];

export interface RequisitionLine { description: string; quantity: number; unit: string; unitCostUSD: number }
export interface RequisitionStep {
  stage: RequisitionStage;
  // Flagged: an approver asked the requester a question. Clarified: the requester answered it.
  decision: 'Approved' | 'Rejected' | 'Not needed' | 'Flagged' | 'Clarified';
  byId: string; byName: string; byRole: string;
  note: string;
  at: string;
  signature?: string; // on an approval: the code the QR carries, so the approval can be verified
}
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
  updatedAt: string;
}

const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const lineTotal = (l: { quantity: number; unitCostUSD: number }) => money(l.quantity * l.unitCostUSD);
export const totalOf = (items: { quantity: number; unitCostUSD: number }[]) => money(items.reduce((s, l) => s + lineTotal(l), 0));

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
export const decisionAt = (r: Pick<Requisition, 'steps'>, stage: RequisitionStage) => r.steps.find(x => x.stage === stage && (x.decision === 'Approved' || x.decision === 'Rejected' || x.decision === 'Not needed'));

export const canSeeAll = (role: string) => role === 'Admin' || STAGES.some(s => (s.roles as string[]).includes(role));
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
