import { Expense, ExpenseStatus } from './types';
import { cents } from './saleMoney';

// Shared by the Expenses page and the server, so both apply the same rules.

export const EXPENSE_CATEGORIES = [
  'Food & Beverage Supplies', 'Utilities', 'Salaries & Wages', 'Maintenance & Repairs', 'Fuel & Transport', 'Cleaning & Housekeeping',
  'Marketing & Advertising', 'Licences & Insurance', 'Professional Fees', 'Equipment & Supplies', 'Entertainment & Events', 'Other',
];
export const EXPENSE_DEPARTMENTS = [
  'Restaurant', 'Cafe', 'Butchery', 'Conferencing', 'Entrance', 'Pool', 'Boma', 'Mini Island', 'Accommodation', 'Administration', 'Grounds & Maintenance', 'Security',
];
export const EXPENSE_PAYMENT_METHODS = ['Cash', 'Card', 'Bank Transfer', 'Mobile Pay', 'Cheque'];
export const EXPENSE_STATUSES: ExpenseStatus[] = ['Pending', 'Approved', 'Paid'];

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

// The first thing wrong with an expense, or null when it can be saved
export function expenseProblem(e: any, currencies: string[] = ['USD', 'ZAR', 'BWP']): string | null {
  if (!e || typeof e !== 'object') return 'Check the expense details.';
  if (!isDay(e.date)) return 'Enter the date of the expense.';
  if (!EXPENSE_CATEGORIES.includes(e.category)) return 'Choose a category.';
  if (!EXPENSE_DEPARTMENTS.includes(e.department)) return 'Choose a department.';
  if (!isText(e.payee, 120) || !e.payee.trim()) return 'Enter the supplier or payee.';
  if (!isText(e.description, 300) || !e.description.trim()) return 'Enter a description.';
  if (typeof e.amount !== 'number' || !Number.isFinite(e.amount) || e.amount <= 0 || e.amount > 1e9) return 'Enter an amount above zero.';
  if (!currencies.includes(e.currency)) return 'Choose a currency.';
  if (typeof e.exchangeRate !== 'number' || !(e.exchangeRate > 0) || !Number.isFinite(e.exchangeRate) || (e.currency === 'USD' && e.exchangeRate !== 1)) return 'The exchange rate is not valid.';
  if (typeof e.amountUSD !== 'number' || !(e.amountUSD > 0) || Math.abs(e.amountUSD - e.amount / e.exchangeRate) > 0.011) return 'The amount in US dollars does not match the amount and rate.';
  if (!EXPENSE_PAYMENT_METHODS.includes(e.paymentMethod)) return 'Choose how it was paid.';
  if (!isText(e.reference, 60)) return 'The reference is too long.';
  if (!isText(e.notes ?? '', 1000)) return 'The notes are too long.';
  if (!EXPENSE_STATUSES.includes(e.status)) return 'Choose a status.';
  return null;
}

export const toUSD = (amount: number, rate: number) => cents(amount / rate);

export interface ExpenseFilter {
  from?: string; to?: string; category?: string; department?: string; status?: string; q?: string;
}

export function filterExpenses(list: Expense[], f: ExpenseFilter): Expense[] {
  const q = (f.q || '').trim().toLowerCase();
  return list.filter(e =>
    (!f.from || e.date >= f.from) && (!f.to || e.date <= f.to) &&
    (!f.category || f.category === 'All' || e.category === f.category) &&
    (!f.department || f.department === 'All' || e.department === f.department) &&
    (!f.status || f.status === 'All' || e.status === f.status) &&
    (!q || [e.expenseNumber, e.payee, e.description, e.reference, e.category, e.department, e.notes, e.capturedBy].some(v => (v || '').toLowerCase().includes(q))));
}

export interface Slice { name: string; totalUSD: number; count: number }

const group = (list: Expense[], key: (e: Expense) => string): Slice[] => {
  const m = new Map<string, Slice>();
  for (const e of list) {
    const s = m.get(key(e)) || { name: key(e), totalUSD: 0, count: 0 };
    s.totalUSD = cents(s.totalUSD + e.amountUSD);
    s.count++;
    m.set(key(e), s);
  }
  return [...m.values()];
};

// Totals for tracking company-wide spend, all in US dollars (the book value)
export function summarise(list: Expense[]) {
  const byAmount = (a: Slice, b: Slice) => b.totalUSD - a.totalUSD || a.name.localeCompare(b.name);
  const totalUSD = cents(list.reduce((s, e) => s + e.amountUSD, 0));
  const ofStatus = (...s: ExpenseStatus[]) => cents(list.filter(e => s.includes(e.status)).reduce((t, e) => t + e.amountUSD, 0));
  return {
    count: list.length,
    totalUSD,
    paidUSD: ofStatus('Paid'),
    outstandingUSD: ofStatus('Pending', 'Approved'), // not yet paid out
    byCategory: group(list, e => e.category).sort(byAmount),
    byDepartment: group(list, e => e.department).sort(byAmount),
    byMonth: group(list, e => e.date.slice(0, 7)).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export const monthLabel = (ym: string) => new Date(`${ym}-15T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

// What changed in an edit, for the audit trail
const FIELDS: [keyof Expense, string][] = [
  ['date', 'date'], ['category', 'category'], ['department', 'department'], ['payee', 'payee'], ['description', 'description'], ['amount', 'amount'],
  ['currency', 'currency'], ['paymentMethod', 'payment method'], ['reference', 'reference'], ['status', 'status'], ['notes', 'notes'],
];
export function expenseChanges(before: Expense, after: Expense): string[] {
  return FIELDS.filter(([k]) => (before[k] ?? '') !== (after[k] ?? '')).map(([k, label]) =>
    k === 'notes' || k === 'description' ? `${label} changed` : `${label} ${before[k] || 'blank'} → ${after[k] || 'blank'}`);
}
