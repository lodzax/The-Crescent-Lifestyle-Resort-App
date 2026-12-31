import { AccountPayment, CustomerAccount, POSOrder } from './types';
import { cents } from './saleMoney';

// Shared by the Customer Accounts page, the till and the server, so all apply the same rules.

export const ACCOUNT_KINDS = ['Individual', 'Company'] as const;
export const ACCOUNT_STATUSES = ['Active', 'On hold', 'Closed'] as const;
export const ACCOUNT_TERMS = ['Month end', '14 days', '30 days', '60 days', 'On demand'];
export const PAYMENT_METHODS = ['Bank Transfer', 'Cash', 'Card', 'Mobile Pay', 'Cheque'];

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

export const nameKey = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

// The first thing wrong with an account, or null when it can be saved
export function accountProblem(a: any): string | null {
  if (!a || typeof a !== 'object') return 'Check the account details.';
  if (!isText(a.name, 120) || !a.name.trim()) return 'Enter the customer or company name.';
  if (!(ACCOUNT_KINDS as readonly string[]).includes(a.kind)) return 'Choose whether this is an individual or a company.';
  if (!isText(a.contactPerson ?? '', 120)) return 'The contact person is too long.';
  if (!isText(a.phone ?? '', 40)) return 'The phone number is too long.';
  if (!isText(a.email ?? '', 120) || (a.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email))) return 'Enter a valid email address, or leave it blank.';
  if (!isText(a.address ?? '', 300)) return 'The address is too long.';
  if (!isText(a.taxNumber ?? '', 60)) return 'The tax number is too long.';
  if (typeof a.creditLimitUSD !== 'number' || !Number.isFinite(a.creditLimitUSD) || a.creditLimitUSD < 0 || a.creditLimitUSD > 1e9) return 'The credit limit must be zero (no limit) or more.';
  if (!isText(a.paymentTerms, 60) || !a.paymentTerms.trim()) return 'Choose the payment terms.';
  if (!(ACCOUNT_STATUSES as readonly string[]).includes(a.status)) return 'Choose a status.';
  if (!isText(a.notes ?? '', 1000)) return 'The notes are too long.';
  return null;
}

export function paymentProblem(p: any, currencies: string[] = ['USD', 'ZAR', 'BWP']): string | null {
  if (!p || typeof p !== 'object') return 'Check the payment details.';
  if (typeof p.accountId !== 'string' || !p.accountId) return 'Choose the account.';
  if (!isDay(p.date)) return 'Enter the date the payment was received.';
  if (typeof p.amount !== 'number' || !Number.isFinite(p.amount) || p.amount <= 0 || p.amount > 1e9) return 'Enter an amount above zero.';
  if (!currencies.includes(p.currency)) return 'Choose a currency.';
  if (typeof p.exchangeRate !== 'number' || !(p.exchangeRate > 0) || !Number.isFinite(p.exchangeRate) || (p.currency === 'USD' && p.exchangeRate !== 1)) return 'The exchange rate is not valid.';
  if (typeof p.amountUSD !== 'number' || !(p.amountUSD > 0) || Math.abs(p.amountUSD - p.amount / p.exchangeRate) > 0.011) return 'The amount in US dollars does not match the amount and rate.';
  if (!PAYMENT_METHODS.includes(p.method)) return 'Choose how it was paid.';
  if (!isText(p.reference ?? '', 60)) return 'The reference is too long.';
  if (!isText(p.notes ?? '', 500)) return 'The notes are too long.';
  return null;
}

// ---- Charges, balances and statements (all in US dollars, the book value) ----

export const isAccountCharge = (o: POSOrder) => !!o.customerAccountId;

// What a charge is worth now: voided sales count nothing, returns take their value off
export const chargeValue = (o: POSOrder): number =>
  o.voided ? 0 : cents(o.totalPriceUSD - (o.returns || []).reduce((s, r) => s + r.amountUSD, 0));

export const chargesOf = (accountId: string, orders: POSOrder[]) => orders.filter(o => o.customerAccountId === accountId);
export const paymentsOf = (accountId: string, payments: AccountPayment[]) => payments.filter(p => p.accountId === accountId);

export function balanceOf(accountId: string, orders: POSOrder[], payments: AccountPayment[]): number {
  const charged = chargesOf(accountId, orders).reduce((s, o) => s + chargeValue(o), 0);
  const paid = paymentsOf(accountId, payments).reduce((s, p) => s + p.amountUSD, 0);
  return cents(charged - paid);
}

// What a till may do: charge only Active accounts, and never beyond the credit limit (0 = no limit).
export function chargeProblem(account: CustomerAccount | null | undefined, balanceUSD: number, chargeUSD: number): string | null {
  if (!account) return 'That customer account no longer exists.';
  if (account.status !== 'Active') return `${account.name} (${account.accountNumber}) is ${account.status === 'On hold' ? 'on hold' : 'closed'}, so nothing can be charged to it.`;
  if (account.creditLimitUSD > 0 && cents(balanceUSD + chargeUSD) > account.creditLimitUSD) {
    return `This charge would take ${account.name} over the credit limit of USD ${account.creditLimitUSD.toFixed(2)} (owing USD ${balanceUSD.toFixed(2)}).`;
  }
  return null;
}

export type StatementLine =
  | { kind: 'charge'; at: string; ref: string; text: string; amountUSD: number; orderId: string }
  | { kind: 'return'; at: string; ref: string; text: string; amountUSD: number; orderId: string }
  | { kind: 'void'; at: string; ref: string; text: string; amountUSD: number; orderId: string }
  | { kind: 'payment'; at: string; ref: string; text: string; amountUSD: number; paymentId: string };

const dayOf = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

// Every movement on an account, dated. Charges and payments add to or take off the balance (amountUSD carries the sign:
// a charge is positive, a payment, return or void is negative).
export function movements(accountId: string, orders: POSOrder[], payments: AccountPayment[]): (StatementLine & { day: string })[] {
  const list: (StatementLine & { day: string })[] = [];
  for (const o of chargesOf(accountId, orders)) {
    const what = o.items.map(i => `${i.quantity} x ${i.posItem.name}`).join(', ');
    list.push({ kind: 'charge', at: o.timestamp, day: dayOf(o.timestamp), ref: o.orderNumber, text: `${o.department}${o.tableOrRoom ? ` (${o.tableOrRoom})` : ''}: ${what}`, amountUSD: cents(o.totalPriceUSD), orderId: o.id });
    for (const r of o.returns || []) {
      list.push({ kind: 'return', at: r.at, day: dayOf(r.at), ref: o.orderNumber, text: `Return: ${r.reason}`, amountUSD: -cents(r.amountUSD), orderId: o.id });
    }
    if (o.voided) {
      const returned = (o.returns || []).reduce((s, r) => s + r.amountUSD, 0);
      list.push({ kind: 'void', at: o.voided.at, day: dayOf(o.voided.at), ref: o.orderNumber, text: `Voided: ${o.voided.reason}`, amountUSD: -cents(o.totalPriceUSD - returned), orderId: o.id });
    }
  }
  for (const p of paymentsOf(accountId, payments)) {
    list.push({ kind: 'payment', at: p.timestamp, day: p.date, ref: p.receiptNumber, text: `Payment received, ${p.method}${p.reference ? ` (${p.reference})` : ''}${p.currency !== 'USD' ? `, ${p.currency} ${p.amount.toFixed(2)}` : ''}`, amountUSD: -cents(p.amountUSD), paymentId: p.id });
  }
  return list.sort((a, b) => a.day.localeCompare(b.day) || a.at.localeCompare(b.at));
}

export interface DueOrder { order: POSOrder; netUSD: number; paidUSD: number; dueUSD: number }

// The orders still owing on an account. Payments settle the oldest orders first, so the amounts due add up to the balance.
export function outstandingCharges(accountId: string, orders: POSOrder[], payments: AccountPayment[]): DueOrder[] {
  let credit = cents(paymentsOf(accountId, payments).reduce((s, p) => s + p.amountUSD, 0));
  const out: DueOrder[] = [];
  for (const order of [...chargesOf(accountId, orders)].sort((a, b) => a.timestamp.localeCompare(b.timestamp))) {
    const netUSD = chargeValue(order);
    if (netUSD <= 0) continue;
    const paidUSD = Math.min(credit, netUSD);
    credit = cents(credit - paidUSD);
    if (cents(netUSD - paidUSD) > 0) out.push({ order, netUSD, paidUSD: cents(paidUSD), dueUSD: cents(netUSD - paidUSD) });
  }
  return out;
}

export interface Statement {
  month: string; // yyyy-mm
  openingUSD: number;
  chargesUSD: number; // charges in the month
  creditsUSD: number; // payments, returns and voids in the month, as a positive number
  closingUSD: number;
  lines: (StatementLine & { day: string })[];
}

// The statement for one calendar month: what was owed at the start, what happened, what is owed at the end
export function statementFor(accountId: string, orders: POSOrder[], payments: AccountPayment[], month: string): Statement {
  const all = movements(accountId, orders, payments);
  const start = `${month}-01`;
  const next = new Date(`${month}-01T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const end = next.toISOString().slice(0, 10);
  const openingUSD = cents(all.filter(m => m.day < start).reduce((s, m) => s + m.amountUSD, 0));
  const lines = all.filter(m => m.day >= start && m.day < end);
  const chargesUSD = cents(lines.filter(m => m.amountUSD > 0).reduce((s, m) => s + m.amountUSD, 0));
  const creditsUSD = cents(-lines.filter(m => m.amountUSD < 0).reduce((s, m) => s + m.amountUSD, 0));
  return { month, openingUSD, chargesUSD, creditsUSD, closingUSD: cents(openingUSD + chargesUSD - creditsUSD), lines };
}

export interface Ageing { currentUSD: number; d30USD: number; d60USD: number; d90USD: number; totalUSD: number; oldestDay: string }

// How old what is owed is. Payments, returns and voids settle the oldest charges first, so what remains is the newest.
export function ageingOf(accountId: string, orders: POSOrder[], payments: AccountPayment[], asAt: string): Ageing {
  const all = movements(accountId, orders, payments);
  let credit = cents(-all.filter(m => m.amountUSD < 0).reduce((s, m) => s + m.amountUSD, 0));
  const open: { day: string; amount: number }[] = [];
  for (const m of all.filter(m => m.amountUSD > 0)) {
    const used = Math.min(credit, m.amountUSD);
    credit = cents(credit - used);
    if (cents(m.amountUSD - used) > 0) open.push({ day: m.day, amount: cents(m.amountUSD - used) });
  }
  const out: Ageing = { currentUSD: 0, d30USD: 0, d60USD: 0, d90USD: 0, totalUSD: 0, oldestDay: open[0]?.day || '' };
  const today = new Date(`${asAt}T00:00:00Z`).getTime();
  for (const o of open) {
    const age = Math.floor((today - new Date(`${o.day}T00:00:00Z`).getTime()) / 86_400_000);
    const key = age > 90 ? 'd90USD' : age > 60 ? 'd60USD' : age > 30 ? 'd30USD' : 'currentUSD';
    out[key] = cents(out[key] + o.amount);
    out.totalUSD = cents(out.totalUSD + o.amount);
  }
  return out;
}

// What changed in an edit, for the audit trail
const FIELDS: [keyof CustomerAccount, string][] = [
  ['name', 'name'], ['kind', 'type'], ['contactPerson', 'contact person'], ['phone', 'phone'], ['email', 'email'], ['address', 'address'],
  ['taxNumber', 'tax number'], ['creditLimitUSD', 'credit limit'], ['paymentTerms', 'payment terms'], ['status', 'status'], ['notes', 'notes'],
];
export function accountChanges(before: CustomerAccount, after: CustomerAccount): string[] {
  return FIELDS.filter(([k]) => (before[k] ?? '') !== (after[k] ?? '')).map(([k, label]) =>
    k === 'notes' || k === 'address' ? `${label} changed` : `${label} ${before[k] === '' || before[k] === undefined ? 'blank' : before[k]} → ${after[k] === '' || after[k] === undefined ? 'blank' : after[k]}`);
}

export const filterAccounts = (list: CustomerAccount[], q: string, status: string) => {
  const s = q.trim().toLowerCase();
  return list.filter(a => (status === 'All' || a.status === status) &&
    (!s || [a.accountNumber, a.name, a.contactPerson, a.phone, a.email, a.taxNumber].some(v => (v || '').toLowerCase().includes(s))));
};
