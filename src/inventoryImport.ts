import * as XLSX from 'xlsx';
import { InventoryDepartment, InventoryItem } from './types';
import { uid } from './utils';

// Spreadsheet import of inventory. Rows are matched to existing items by SKU: a match is updated (blank cells
// keep the current value, Stock replaces the quantity on hand), anything else becomes a new item.

export const DEPARTMENTS: InventoryDepartment[] = ['Restaurant', 'Cafe', 'Butchery', 'Conferencing', 'Boma', 'Mini Island', 'General Housekeeping'];
export const IMPORT_HEADERS = ['SKU', 'Name', 'Department', 'Stock', 'Min Stock Level', 'Unit', 'Unit Cost (USD)', 'Supplier'] as const;
export const MAX_ROWS = 2000;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;

// A problem with the file that the person can fix; other errors mean it is not a readable spreadsheet
export class ImportError extends Error {}

export interface ImportPlan {
  added: InventoryItem[];
  updated: InventoryItem[];
  unchanged: number;
  errors: string[]; // rows that will be skipped
}

const normalise = (h: unknown) => String(h ?? '').toLowerCase().replace(/[^a-z]/g, '');

// posLinked: ids of items sold on a POS terminal. Their name and department are managed from the menu.
export function planInventoryImport(file: ArrayBuffer, inventory: InventoryItem[], posLinked: Set<string>): ImportPlan {
  const book = XLSX.read(file, { type: 'array' });
  const sheet = book.Sheets[book.SheetNames[0]];
  const rows: unknown[][] = sheet ? XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false }) : [];
  const header = (rows[0] || []).map(normalise);
  const column = Object.fromEntries(IMPORT_HEADERS.map(h => [h, header.indexOf(normalise(h))])) as Record<(typeof IMPORT_HEADERS)[number], number>;
  if (column.SKU < 0) throw new ImportError('The first row must contain the column headings, including "SKU". Download the template to see the layout.');
  if (rows.length - 1 > MAX_ROWS) throw new ImportError(`The file has more than ${MAX_ROWS} rows. Split it into smaller files.`);

  const bySku = new Map(inventory.map(i => [i.sku.trim().toUpperCase(), i]));
  const seen = new Set<string>();
  const plan: ImportPlan = { added: [], updated: [], unchanged: 0, errors: [] };
  const now = new Date().toISOString();

  rows.slice(1).forEach((row, index) => {
    const line = index + 2;
    const text = (h: (typeof IMPORT_HEADERS)[number]) => (column[h] < 0 ? '' : String(row[column[h]] ?? '').trim().slice(0, 120));
    if (row.every(v => String(v ?? '').trim() === '')) return;
    const fail = (why: string) => { plan.errors.push(`Row ${line}: ${why}`); };

    const sku = text('SKU').toUpperCase();
    if (!sku) return fail('SKU is missing.');
    if (seen.has(sku)) return fail(`SKU ${sku} appears more than once.`);
    seen.add(sku);

    const numbers: Partial<Record<'stock' | 'minStockLevel' | 'unitCostUSD', number>> = {};
    for (const [heading, key] of [['Stock', 'stock'], ['Min Stock Level', 'minStockLevel'], ['Unit Cost (USD)', 'unitCostUSD']] as const) {
      const raw = text(heading);
      if (!raw) continue;
      const value = Number(raw.replace(/,/g, ''));
      if (!Number.isFinite(value) || value < 0) return fail(`${heading} "${raw}" is not a number of zero or more.`);
      numbers[key] = value;
    }

    const deptText = text('Department');
    const department = DEPARTMENTS.find(d => d.toLowerCase() === deptText.toLowerCase());
    if (deptText && !department) return fail(`Unknown department "${deptText}". Use one of: ${DEPARTMENTS.join(', ')}.`);

    const existing = bySku.get(sku);
    if (existing) {
      const linked = posLinked.has(existing.id);
      const next: InventoryItem = {
        ...existing,
        ...numbers,
        name: (!linked && text('Name')) || existing.name,
        department: (!linked && department) || existing.department,
        unit: text('Unit') || existing.unit,
        supplier: text('Supplier') || existing.supplier,
      };
      if (JSON.stringify(next) === JSON.stringify(existing)) plan.unchanged++;
      else plan.updated.push({ ...next, lastUpdated: now });
      return;
    }

    const name = text('Name');
    if (!name) return fail(`Name is required for the new SKU ${sku}.`);
    if (!department) return fail(`Department is required for the new SKU ${sku}.`);
    plan.added.push({
      id: uid('INV'), sku, name, department,
      stock: numbers.stock ?? 0,
      minStockLevel: numbers.minStockLevel ?? 0,
      unit: text('Unit') || 'units',
      unitCostUSD: numbers.unitCostUSD ?? 0,
      supplier: text('Supplier') || 'General Approved Wholesaler',
      lastUpdated: now,
    });
  });
  return plan;
}

// The template is the current stock list, so a stock count can be typed straight into it and imported back
export function buildInventoryTemplate(inventory: InventoryItem[]): XLSX.WorkBook {
  const rows = inventory.map(i => [i.sku, i.name, i.department, i.stock, i.minStockLevel, i.unit, i.unitCostUSD, i.supplier]);
  const sheet = XLSX.utils.aoa_to_sheet([[...IMPORT_HEADERS], ...rows]);
  sheet['!cols'] = [14, 34, 20, 8, 16, 8, 16, 30].map(wch => ({ wch }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Inventory');
  return book;
}
