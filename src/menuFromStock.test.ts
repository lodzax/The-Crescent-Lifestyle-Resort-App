import test from 'node:test';
import assert from 'node:assert/strict';
import { menuAfterMove, menuItemFor, unpricedStock } from './menuFromStock';
import { InventoryItem } from './types';

const item = (o: Partial<InventoryItem> = {}) => ({ id: 'INV9', name: 'Flat White', sku: 'CAFE-FW', department: 'Cafe', stock: 10, minStockLevel: 2, unit: 'units', unitCostUSD: 1, supplier: 'x', sellingPriceUSD: 4.5, lastUpdated: '', ...o }) as InventoryItem;

test('a priced Restaurant, Cafe or Butchery stock item gets a linked menu entry on its own terminal', () => {
  const cafe = menuItemFor(item(), [])!;
  assert.deepEqual([cafe.id, cafe.department, cafe.category, cafe.priceUSD, cafe.stockId, cafe.available], ['POS-INV9', 'Cafe', 'Beverage', 4.5, 'INV9', true]);
  assert.equal(menuItemFor(item({ department: 'Butchery' }), [])!.category, 'Butchery Meat');
  assert.equal(menuItemFor(item({ department: 'Restaurant' }), [])!.department, 'Restaurant');
});

test('no menu entry without a price, for other departments, or when one already sells from it', () => {
  assert.equal(menuItemFor(item({ sellingPriceUSD: undefined }), []), null);
  assert.equal(menuItemFor(item({ sellingPriceUSD: 0 }), []), null);
  assert.equal(menuItemFor(item({ department: 'Pool' }), []), null);
  assert.equal(menuItemFor(item({ department: 'General Housekeeping' }), []), null);
  assert.equal(menuItemFor(item(), [{ id: 'POS1', stockId: 'INV9' }]), null);
  assert.equal(menuItemFor(item({ id: 'X' }), [{ id: 'X' }].map(m => ({ id: m.id })).map(m => ({ id: 'ignored', stockId: undefined }))) !== null, true);
  assert.equal(menuItemFor(item({ id: 'INV-POS3' }), [{ id: 'POS3' }]), null, 'a menu item with no stockId links by INV-<id>');
});

const stock = (id: string, department: string, sellingPriceUSD?: number) => ({ id, name: id, department, sellingPriceUSD }) as any;
const entry = (id: string, stockId: string, department: string) => ({ id, stockId, department }) as any;

test('stock with no price and no menu entry is listed for its terminal', () => {
  const inventory = [stock('A', 'Cafe'), stock('B', 'Cafe', 2), stock('C', 'Cafe'), stock('D', 'Butchery'), stock('E', 'General Housekeeping')];
  assert.deepEqual(unpricedStock('Cafe', inventory, [entry('M', 'C', 'Cafe')]).map(i => i.id), ['A']);
  assert.deepEqual(unpricedStock('Butchery', inventory, []).map(i => i.id), ['D']);
  assert.deepEqual(unpricedStock('Entrance', inventory, []), []);
});

test('moving stock to another department moves its menu entry', () => {
  const menu = [entry('M', 'A', 'Restaurant'), entry('N', 'A', 'Boma'), entry('O', 'B', 'Restaurant')];
  assert.deepEqual(menuAfterMove(menu, stock('A', 'Restaurant'), stock('A', 'Cafe')).map(m => m.department), ['Cafe', 'Boma', 'Restaurant']);
  assert.equal(menuAfterMove(menu, stock('A', 'Restaurant'), stock('A', 'General Housekeeping')), menu);
});
