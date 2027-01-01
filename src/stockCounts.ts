import { InventoryDepartment, InventoryItem, OperationalRole, StockCount, StockCountLocation } from './types';
import { canAccess } from './permissions';

// Where a daily count is taken, and which stock items belong to it
export const COUNT_LOCATIONS: Record<StockCountLocation, { department: InventoryDepartment; label: string }> = {
  Kitchen: { department: 'Restaurant', label: 'Kitchen' },
  'Cafe Bar': { department: 'Cafe', label: 'Cafe Bar' },
  Butchery: { department: 'Butchery', label: 'Butchery' },
};
export const isCountLocation = (v: unknown): v is StockCountLocation => typeof v === 'string' && v in COUNT_LOCATIONS;

// Kitchen staff count the Kitchen; whoever runs a till counts that terminal's stock. Finance only reads the counts.
export const canCountStock = (role: OperationalRole, location: StockCountLocation): boolean =>
  role !== 'Finance' && role !== 'Accountant' && role !== 'Treasurer' && role !== 'Finance Manager' && canAccess(role, location === 'Kitchen' ? 'kitchen' : 'pos');

export const stockFor = (location: StockCountLocation, inventory: InventoryItem[]) =>
  inventory.filter(i => i.department === COUNT_LOCATIONS[location].department).sort((a, b) => a.name.localeCompare(b.name));

export const gram = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
const isDay = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

// What the screen sends: the location, the day, the items counted (blank ones left out) and whether stock is set to the count
export function countProblem(doc: any): string | null {
  if (!doc || typeof doc !== 'object') return 'Check the stock count.';
  if (!isCountLocation(doc.location)) return 'Choose where the count was taken.';
  if (!isDay(doc.date)) return 'Enter the date of the count.';
  if (!Array.isArray(doc.items) || doc.items.length === 0) return 'Enter the counted quantity of at least one item.';
  if (doc.items.length > 500) return 'Too many items in one count.';
  const seen = new Set<string>();
  for (const l of doc.items) {
    if (!l || typeof l.inventoryId !== 'string' || !l.inventoryId) return 'An item on the count is not valid.';
    if (seen.has(l.inventoryId)) return 'An item appears twice on the count.';
    seen.add(l.inventoryId);
    if (typeof l.counted !== 'number' || !Number.isFinite(l.counted) || l.counted < 0 || l.counted > 1e7) return 'Counted quantities must be zero or more.';
    if (Math.abs(l.counted * 1000 - Math.round(l.counted * 1000)) > 1e-6) return 'Counted quantities are to the gram (3 decimals) at most.';
  }
  if (doc.notes !== undefined && (typeof doc.notes !== 'string' || doc.notes.length > 500)) return 'The notes are too long.';
  return null;
}

export const countedToday = (counts: StockCount[], location: StockCountLocation, day: string) =>
  counts.filter(c => c.location === location && c.date === day).sort((a, b) => b.timestamp.localeCompare(a.timestamp));

export const varianceValueUSD = (count: Pick<StockCount, 'items'>) =>
  Math.round(count.items.reduce((s, l) => s + l.variance * l.unitCostUSD, 0) * 100) / 100;
