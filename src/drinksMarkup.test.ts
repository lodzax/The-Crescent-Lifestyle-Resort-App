import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atTerminalPrice, hasDrinksMarkup, terminalPrice } from './drinksMarkup';
import { POSItem } from './types';

const item = (patch: Partial<POSItem>): POSItem => ({ id: 'P', name: 'Latte', category: 'Drinks', priceUSD: 4, department: 'Cafe', available: true, ...patch });

test('Cafe Bar drinks are sold 25% above the menu price; nothing else changes', () => {
  assert.equal(atTerminalPrice(item({})).priceUSD, 5);
  assert.equal(terminalPrice(3.35, item({})), 4.19, 'rounded to the cent');
  assert.equal(atTerminalPrice(item({ category: 'Beverage' })).priceUSD, 4, 'other Cafe categories');
  assert.equal(atTerminalPrice(item({ department: 'Restaurant' })).priceUSD, 4, 'drinks on other terminals');
  assert.ok(hasDrinksMarkup(item({})) && !hasDrinksMarkup(item({ department: 'Butchery' })));
  const base = item({}); atTerminalPrice(base); assert.equal(base.priceUSD, 4, 'the menu item is not changed');
});
