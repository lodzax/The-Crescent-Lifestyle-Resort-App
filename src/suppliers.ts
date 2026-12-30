import { GoodsReceipt, InventoryItem, Supplier } from './types';

// Shared by the Suppliers page and the server, so both apply the same rules.
// Stock items and deliveries refer to a supplier by name, so the register matches on the name (ignoring case and spacing),
// and also on any name the supplier had before it was renamed.

export const SUPPLIER_CATEGORIES = ['Food & Beverage', 'Meat & Poultry', 'Fresh Produce', 'Dairy & Eggs', 'Beverages', 'Dry Goods', 'Cleaning & Housekeeping', 'Linen & Laundry', 'Maintenance & Equipment', 'Packaging', 'Services', 'Other'];
export const PAYMENT_TERMS = ['Cash on delivery', '7 days', '14 days', '30 days', '60 days', 'Prepaid'];

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
export const nameKey = (name: string) => (name || '').trim().replace(/\s+/g, ' ').toLowerCase();

export function supplierProblem(s: any): string | null {
  if (!s || typeof s !== 'object') return 'Check the supplier details.';
  if (!isText(s.name, 120) || !s.name.trim()) return 'Enter the supplier name.';
  if (!SUPPLIER_CATEGORIES.includes(s.category)) return 'Choose what the supplier provides.';
  if (!isText(s.contactPerson ?? '', 120)) return 'The contact person is too long.';
  if (!isText(s.phone ?? '', 40) || !/^[0-9+()\-.\s]*$/.test(s.phone ?? '')) return 'Enter a phone number using digits, spaces, + and - only.';
  if (!isText(s.email ?? '', 120) || (s.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email))) return 'Enter a valid email address, or leave it blank.';
  if (!isText(s.address ?? '', 300)) return 'The address is too long.';
  if (!isText(s.taxNumber ?? '', 60)) return 'The tax number is too long.';
  if (!PAYMENT_TERMS.includes(s.paymentTerms)) return 'Choose the payment terms.';
  if (!isText(s.notes ?? '', 1000)) return 'The notes are too long.';
  if (s.status !== 'Active' && s.status !== 'Inactive') return 'Choose a status.';
  return null;
}

export const namesOf = (s: Pick<Supplier, 'name' | 'formerNames'>): string[] => [s.name, ...(s.formerNames || [])].map(nameKey);
export const isSupplier = (s: Supplier, name: string) => namesOf(s).includes(nameKey(name));
export const nameTaken = (suppliers: Supplier[], name: string, exceptId?: string) =>
  suppliers.some(s => s.id !== exceptId && isSupplier(s, name));

export interface SupplierFigures { items: InventoryItem[]; deliveries: GoodsReceipt[]; receivedUSD: number; lastDelivery: string; lowItems: number }

export function supplierFigures(s: Supplier, inventory: InventoryItem[], receipts: GoodsReceipt[]): SupplierFigures {
  const items = inventory.filter(i => isSupplier(s, i.supplier));
  const deliveries = receipts.filter(r => isSupplier(s, r.supplier)).sort((a, b) => b.receivedDate.localeCompare(a.receivedDate) || b.grnNumber.localeCompare(a.grnNumber));
  return {
    items, deliveries,
    receivedUSD: Math.round(deliveries.reduce((t, r) => t + r.totalCostUSD, 0) * 100) / 100,
    lastDelivery: deliveries[0]?.receivedDate || '',
    lowItems: items.filter(i => i.stock <= i.minStockLevel).length,
  };
}

// Menu items added at the till are stocked under this label, which is not a real supplier
const PLACEHOLDERS = [nameKey('POS Menu (auto-registered)')];

// Names used on stock items and deliveries that are not in the register yet
export function unregistered(suppliers: Supplier[], inventory: InventoryItem[], receipts: GoodsReceipt[]): { name: string; items: number; deliveries: number }[] {
  const found = new Map<string, { name: string; items: number; deliveries: number }>();
  const note = (name: string, kind: 'items' | 'deliveries') => {
    const key = nameKey(name);
    if (!key || PLACEHOLDERS.includes(key) || suppliers.some(s => namesOf(s).includes(key))) return;
    const row = found.get(key) || { name: name.trim().replace(/\s+/g, ' '), items: 0, deliveries: 0 };
    row[kind]++;
    found.set(key, row);
  };
  inventory.forEach(i => note(i.supplier, 'items'));
  receipts.forEach(r => note(r.supplier, 'deliveries'));
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export interface SupplierFilter { search: string; status: string; category: string }
export function filterSuppliers(list: Supplier[], f: SupplierFilter): Supplier[] {
  const q = f.search.trim().toLowerCase();
  return list.filter(s =>
    (f.status === 'All' || s.status === f.status) && (f.category === 'All' || s.category === f.category) &&
    (!q || [s.name, s.contactPerson, s.phone, s.email, s.category, s.address].some(v => (v || '').toLowerCase().includes(q))));
}

export function supplierChanges(before: Supplier, after: Supplier): string[] {
  const fields: [keyof Supplier, string][] = [['name', 'name'], ['category', 'category'], ['contactPerson', 'contact'], ['phone', 'phone'], ['email', 'email'], ['address', 'address'], ['taxNumber', 'tax number'], ['paymentTerms', 'payment terms'], ['status', 'status'], ['notes', 'notes']];
  return fields.filter(([k]) => (before[k] ?? '') !== (after[k] ?? '')).map(([k, label]) => k === 'notes' || k === 'address' ? `${label} changed` : `${label}: ${before[k] || '-'} → ${after[k] || '-'}`);
}
