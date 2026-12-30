import test from 'node:test';
import assert from 'node:assert/strict';
import { filterSuppliers, nameTaken, supplierFigures, supplierProblem, unregistered } from './suppliers';
import { GoodsReceipt, InventoryItem, Supplier } from './types';

const sup = (o: Partial<Supplier> = {}): Supplier => ({ id: 'S1', name: 'Kobe Selections Ltd', category: 'Meat & Poultry', contactPerson: 'Amy Doe', phone: '+267 71 000 111', email: 'orders@kobe.example', address: '', taxNumber: '', paymentTerms: '30 days', notes: '', status: 'Active', createdBy: 'Neo', timestamp: '2026-01-01T00:00:00Z', ...o });
const item = (o: Partial<InventoryItem>) => ({ id: 'I1', name: 'Ribeye', sku: 'R1', department: 'Restaurant', stock: 5, minStockLevel: 10, unit: 'kgs', unitCostUSD: 20, supplier: 'Kobe Selections Ltd', lastUpdated: '', ...o }) as InventoryItem;
const grn = (o: Partial<GoodsReceipt>) => ({ id: 'G1', grnNumber: 'GRN-1', supplier: 'kobe selections  ltd', reference: '', receivedDate: '2026-03-01', notes: '', items: [], totalCostUSD: 100, receivedBy: '', timestamp: '', ...o }) as GoodsReceipt;

test('supplier validation', () => {
  assert.equal(supplierProblem(sup()), null);
  assert.match(supplierProblem(sup({ name: '  ' }))!, /name/);
  assert.match(supplierProblem(sup({ category: 'Nope' }))!, /provides/);
  assert.match(supplierProblem(sup({ email: 'bad' }))!, /email/);
  assert.match(supplierProblem(sup({ phone: 'call me' }))!, /phone/);
  assert.match(supplierProblem(sup({ paymentTerms: 'whenever' }))!, /terms/);
  assert.match(supplierProblem(sup({ status: 'Gone' as any }))!, /status/i);
  assert.equal(supplierProblem(sup({ email: '', phone: '' })), null);
});

test('names are unique ignoring case and spacing, and a former name still counts', () => {
  const list = [sup({ formerNames: ['Old Kobe'] })];
  assert.ok(nameTaken(list, '  KOBE   selections ltd '));
  assert.ok(nameTaken(list, 'old kobe'));
  assert.ok(!nameTaken(list, 'Kobe Selections Ltd', 'S1'), 'its own name is fine when editing');
  assert.ok(!nameTaken(list, 'Another'));
});

test('figures follow the supplier name, including former names', () => {
  const s = sup({ formerNames: ['Old Kobe'] });
  const f = supplierFigures(s, [item({}), item({ id: 'I2', supplier: 'old kobe', stock: 50 }), item({ id: 'I3', supplier: 'Other' })], [grn({}), grn({ id: 'G2', grnNumber: 'GRN-2', supplier: 'Old Kobe', receivedDate: '2026-04-01', totalCostUSD: 50.5 }), grn({ id: 'G3', supplier: 'Other' })]);
  assert.equal(f.items.length, 2);
  assert.equal(f.lowItems, 1);
  assert.equal(f.deliveries.length, 2);
  assert.equal(f.receivedUSD, 150.5);
  assert.equal(f.lastDelivery, '2026-04-01');
});

test('names used on stock and deliveries but not registered are listed once', () => {
  const list = unregistered([sup()], [item({}), item({ id: 'I2', supplier: 'Fresh Farm  Co' }), item({ id: 'I3', supplier: 'fresh farm co' })], [grn({ supplier: 'Fresh Farm Co' }), grn({ id: 'G2', supplier: '' })]);
  assert.deepEqual(list, [{ name: 'Fresh Farm Co', items: 1, deliveries: 1 }].map(r => ({ ...r, name: list[0].name, items: 2 })));
  assert.equal(list.length, 1);
});

test('filters', () => {
  const list = [sup(), sup({ id: 'S2', name: 'Blue Linen', category: 'Linen & Laundry', status: 'Inactive', contactPerson: 'Zed' })];
  assert.equal(filterSuppliers(list, { search: '', status: 'Inactive', category: 'All' }).length, 1);
  assert.equal(filterSuppliers(list, { search: 'zed', status: 'All', category: 'All' })[0].id, 'S2');
  assert.equal(filterSuppliers(list, { search: '', status: 'All', category: 'Meat & Poultry' })[0].id, 'S1');
});
