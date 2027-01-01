import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ROLES, canAccess, canEditInventory, canIssueStock } from './permissions';
import { closeProblem, filterIssues, issueFigures, issueProblem, newSellingPrice, summariseIssues, usedQuantity } from './stockIssues';
import { StockIssue } from './types';

const issue = (patch: Partial<StockIssue> = {}): StockIssue => ({
  id: 'ISS-1', issueNumber: 'ISS-CRES-00001', date: '2026-03-10', destination: 'Kitchen', purpose: 'Meal production', collectedBy: 'Tumelo Phiri', notes: '',
  items: [{ inventoryId: 'INV1', name: 'Beef fillet', sku: 'B1', unit: 'kgs', quantity: 10, unitCostUSD: 20, returned: 0, wasted: 0 },
          { inventoryId: 'INV2', name: 'Butter', sku: 'B2', unit: 'kgs', quantity: 2, unitCostUSD: 5, returned: 0, wasted: 0 }],
  totalCostUSD: 210, status: 'Open', issuedBy: 'Neo Dube', timestamp: '2026-03-10T08:00:00.000Z', ...patch,
});
const draft = (patch: any = {}) => ({ date: '2026-03-10', destination: 'Cafe Bar', purpose: 'Beverage production', collectedBy: 'Mpho', notes: '', items: [{ inventoryId: 'INV1', quantity: 2.5 }], ...patch });

test('who may see and issue stock', () => {
  assert.deepEqual(ALL_ROLES.filter(r => canAccess(r, 'issuing')).sort(), ['Accountant', 'Admin', 'Butcher/Cafe', 'Chef/Kitchen', 'Director', 'Finance', 'Finance Manager', 'General Manager', 'Treasurer']);
  assert.deepEqual(ALL_ROLES.filter(canIssueStock).sort(), ['Admin', 'Butcher/Cafe', 'Chef/Kitchen', 'Director', 'General Manager']);
  assert.equal(canEditInventory('Cashier'), false);
  assert.equal(canEditInventory('Chef/Kitchen'), true);
});

test('a new issue is checked', () => {
  assert.equal(issueProblem(draft()), null);
  assert.match(issueProblem(draft({ destination: 'Bar' }))!, /Kitchen or Cafe Bar/);
  assert.match(issueProblem(draft({ collectedBy: ' ' }))!, /collected/);
  assert.match(issueProblem(draft({ items: [] }))!, /at least one/);
  assert.match(issueProblem(draft({ items: [{ inventoryId: 'INV1', quantity: 0 }] }))!, /above zero/);
  assert.match(issueProblem(draft({ items: [{ inventoryId: 'INV1', quantity: 1.25 }] }))!, /one decimal/);
  assert.match(issueProblem(draft({ items: [{ inventoryId: 'A', quantity: 1 }, { inventoryId: 'A', quantity: 1 }] }))!, /already on the issue/);
});

test('closing records returned and wasted stock, the rest is used', () => {
  const i = issue();
  assert.equal(closeProblem(i, [{ returned: 2, wasted: 1 }, { returned: 0, wasted: 0 }], ''), null);
  assert.match(closeProblem(i, [{ returned: 8, wasted: 3 }, { returned: 0, wasted: 0 }], '')!, /cannot be more than/);
  assert.match(closeProblem(i, [{ returned: -1, wasted: 0 }, { returned: 0, wasted: 0 }], '')!, /negative/);
  assert.match(closeProblem(i, [{ returned: 0, wasted: 0 }], '')!, /Check/);
  const closed = issue({ status: 'Closed', items: i.items.map((l, n) => ({ ...l, returned: n === 0 ? 2 : 0, wasted: n === 0 ? 1 : 0 })) });
  assert.equal(usedQuantity(closed.items[0]), 7);
  assert.deepEqual(issueFigures(closed), { issuedUSD: 210, returnedUSD: 40, wastedUSD: 20, usedUSD: 150 });
});

test('filters and summaries by destination', () => {
  const closed = issue({ id: '2', destination: 'Cafe Bar', status: 'Closed', date: '2026-02-01', items: [{ inventoryId: 'INV3', name: 'Coffee beans', sku: 'C1', unit: 'kgs', quantity: 4, unitCostUSD: 10, returned: 1, wasted: 0.5 }] });
  const all = [issue(), closed];
  assert.deepEqual(filterIssues(all, { destination: 'Cafe Bar' }).map(i => i.id), ['2']);
  assert.deepEqual(filterIssues(all, { status: 'Open' }).map(i => i.id), ['ISS-1']);
  assert.deepEqual(filterIssues(all, { from: '2026-03-01' }).map(i => i.id), ['ISS-1']);
  assert.deepEqual(filterIssues(all, { q: 'coffee' }).map(i => i.id), ['2']);
  const s = summariseIssues(all);
  assert.equal(s.open, 1);
  const cafe = s.byDestination.find(d => d.destination === 'Cafe Bar')!;
  assert.deepEqual([cafe.issuedUSD, cafe.usedUSD, cafe.wastedUSD], [40, 25, 5]);
});

test('selling price changes round to the cent and never go below zero', () => {
  assert.equal(newSellingPrice(10, { mode: 'set', value: 12.345 }), 12.35);
  assert.equal(newSellingPrice(10, { mode: 'increase', value: 10 }), 11);
  assert.equal(newSellingPrice(9.99, { mode: 'decrease', value: 15 }), 8.49);
  assert.equal(newSellingPrice(10, { mode: 'decrease', value: 100 }), 0);
});

import { REPORT_TYPES, stockIssuingReport, stockUsageReport, ReportData } from './reports';

test('stock issuing reports total issued, used and wasted, and ignore open issues for usage', () => {
  const closed = issue({ id: 'C', issueNumber: 'ISS-CRES-00002', status: 'Closed', items: [
    { inventoryId: 'INV1', name: 'Beef fillet', sku: 'B1', unit: 'kgs', quantity: 10, unitCostUSD: 20, returned: 2, wasted: 1 }] });
  const open = issue({ id: 'O', date: '2026-03-12' });
  const cafe = issue({ id: 'K', destination: 'Cafe Bar', date: '2026-02-01', status: 'Closed', items: [
    { inventoryId: 'INV3', name: 'Coffee beans', sku: 'C1', unit: 'kgs', quantity: 4, unitCostUSD: 10, returned: 0, wasted: 0.5 }] });
  const data = { stockIssues: [closed, open, cafe], orders: [], bookings: [], invoices: [], inventory: [], goodsReceived: [], sessions: [], quotations: [], staff: [] } as ReportData;
  const all = { from: '', to: '' };

  const r = stockIssuingReport(data, all, 'All');
  const kpis = r.blocks.find(b => b.type === 'kpis') as any;
  assert.deepEqual(kpis.items.map((k: any) => k.value), ['3', '$450.00', '$175.00', '$25.00']); // issued 200 + 210 + 40; used 140 + 35; wasted 20 + 5
  const issues = r.blocks.find(b => b.type === 'table' && b.title === 'Issues') as any;
  assert.equal(issues.rows.length, 3);
  assert.deepEqual(issues.total.slice(-2), [450, 25]);

  const kitchen = stockIssuingReport(data, all, 'Kitchen');
  assert.equal((kitchen.blocks.find(b => b.type === 'kpis') as any).items[0].value, '2');
  assert.match(kitchen.title, /Kitchen/);
  assert.equal(stockIssuingReport(data, { from: '2026-03-11', to: '' }, 'All').blocks.find(b => b.type === 'kpis') !== undefined, true);

  const u = stockUsageReport(data, all, 'All');
  const items = u.blocks.find(b => b.type === 'table' && b.title === 'By item') as any;
  assert.equal(items.rows.length, 2, 'open issue is not counted');
  assert.deepEqual(items.rows[0].slice(0, 1), ['Beef fillet']); // largest wastage first
  assert.deepEqual(items.total.slice(-2), [140 + 35, 25]);
  assert.ok(REPORT_TYPES.some(t => t.id === 'issuing') && REPORT_TYPES.some(t => t.id === 'usage'));
  // with no data nothing breaks
  assert.ok(stockUsageReport({ ...data, stockIssues: undefined } as ReportData, all, 'All').blocks.length > 0);
});
