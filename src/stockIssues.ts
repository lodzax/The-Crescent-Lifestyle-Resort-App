import { InventoryItem, IssueDestination, IssuePurpose, StockIssue } from './types';
import { cents } from './saleMoney';

// Shared by the Stock Issuing page and the server, so both apply the same rules.

export const ISSUE_DESTINATIONS: IssueDestination[] = ['Kitchen', 'Cafe Bar'];
export const ISSUE_PURPOSES: IssuePurpose[] = ['Meal production', 'Beverage production', 'Other'];
export const defaultPurpose = (d: IssueDestination): IssuePurpose => d === 'Kitchen' ? 'Meal production' : 'Beverage production';

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
// Stock is counted to one decimal place
export const isStep = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n * 10 - Math.round(n * 10)) < 1e-6;
export const tenths = (n: number) => Math.round(n * 10) / 10;

// The first thing wrong with a new issue, or null
export function issueProblem(d: any): string | null {
  if (!d || typeof d !== 'object') return 'Check the issue details.';
  if (!isDay(d.date)) return 'Enter the date of the issue.';
  if (!ISSUE_DESTINATIONS.includes(d.destination)) return 'Choose Kitchen or Cafe Bar.';
  if (!ISSUE_PURPOSES.includes(d.purpose)) return 'Choose what the stock is for.';
  if (!isText(d.collectedBy, 120) || !d.collectedBy.trim()) return 'Enter who collected the stock.';
  if (!isText(d.notes ?? '', 300)) return 'The notes are too long.';
  if (!Array.isArray(d.items) || d.items.length === 0) return 'Add at least one item.';
  if (d.items.length > 100) return 'Too many items in one issue.';
  const seen = new Set<string>();
  for (const [n, l] of d.items.entries()) {
    if (!l || typeof l.inventoryId !== 'string') return `Line ${n + 1}: choose an item.`;
    if (seen.has(l.inventoryId)) return `Line ${n + 1}: this item is already on the issue. Add the quantities together.`;
    seen.add(l.inventoryId);
    if (!isStep(l.quantity) || l.quantity <= 0 || l.quantity > 1e7) return `Line ${n + 1}: enter a quantity above zero, with at most one decimal place.`;
  }
  return null;
}

// What closing an issue records for each line
export function closeProblem(issue: Pick<StockIssue, 'items'>, lines: { returned: number; wasted: number }[], notes: unknown): string | null {
  if (!isText(notes ?? '', 300)) return 'The notes are too long.';
  if (!Array.isArray(lines) || lines.length !== issue.items.length) return 'Check the quantities.';
  for (const [n, l] of lines.entries()) {
    const max = issue.items[n].quantity;
    if (!isStep(l?.returned) || !isStep(l?.wasted) || l.returned < 0 || l.wasted < 0) return `${issue.items[n].name}: quantities need at most one decimal place and cannot be negative.`;
    if (tenths(l.returned + l.wasted) > max) return `${issue.items[n].name}: returned and wasted cannot be more than the ${max} ${issue.items[n].unit} issued.`;
  }
  return null;
}

export const usedQuantity = (l: StockIssue['items'][number]) => tenths(l.quantity - l.returned - l.wasted);

export function issueFigures(issue: StockIssue) {
  const sum = (f: (l: StockIssue['items'][number]) => number) => cents(issue.items.reduce((s, l) => s + f(l) * l.unitCostUSD, 0));
  return {
    issuedUSD: sum(l => l.quantity),
    returnedUSD: sum(l => l.returned),
    wastedUSD: sum(l => l.wasted),
    usedUSD: sum(l => usedQuantity(l)),
  };
}

export interface IssueFilter { from?: string; to?: string; destination?: string; status?: string; q?: string }

export function filterIssues(list: StockIssue[], f: IssueFilter): StockIssue[] {
  const q = (f.q || '').trim().toLowerCase();
  return list.filter(i =>
    (!f.from || i.date >= f.from) && (!f.to || i.date <= f.to) &&
    (!f.destination || f.destination === 'All' || i.destination === f.destination) &&
    (!f.status || f.status === 'All' || i.status === f.status) &&
    (!q || [i.issueNumber, i.collectedBy, i.issuedBy, i.notes, i.purpose, ...i.items.flatMap(l => [l.name, l.sku])].some(v => (v || '').toLowerCase().includes(q))));
}

// Totals per destination for a set of issues
export function summariseIssues(list: StockIssue[]) {
  const byDestination = ISSUE_DESTINATIONS.map(destination => {
    const own = list.filter(i => i.destination === destination);
    const closed = own.filter(i => i.status === 'Closed');
    const f = closed.map(issueFigures);
    return {
      destination,
      count: own.length,
      open: own.filter(i => i.status === 'Open').length,
      issuedUSD: cents(own.reduce((s, i) => s + issueFigures(i).issuedUSD, 0)),
      usedUSD: cents(f.reduce((s, x) => s + x.usedUSD, 0)),
      wastedUSD: cents(f.reduce((s, x) => s + x.wastedUSD, 0)),
    };
  });
  return {
    open: list.filter(i => i.status === 'Open').length,
    byDestination,
    issuedUSD: cents(byDestination.reduce((s, d) => s + d.issuedUSD, 0)),
    usedUSD: cents(byDestination.reduce((s, d) => s + d.usedUSD, 0)),
    wastedUSD: cents(byDestination.reduce((s, d) => s + d.wastedUSD, 0)),
  };
}

// Issued across all issues for each item, for the Inventory view
export function issuedHistoryOf(issues: StockIssue[], item: Pick<InventoryItem, 'id'>) {
  return issues.filter(i => i.items.some(l => l.inventoryId === item.id)).map(i => ({ issue: i, line: i.items.find(l => l.inventoryId === item.id)! }));
}

// A selling price change as a percentage or a fixed price, rounded to the cent and never below zero
export type PriceChange = { mode: 'set'; value: number } | { mode: 'increase' | 'decrease'; value: number };
export function newSellingPrice(current: number, change: PriceChange): number {
  const price = change.mode === 'set' ? change.value : current * (1 + (change.mode === 'increase' ? 1 : -1) * change.value / 100);
  return Math.max(0, cents(price));
}
