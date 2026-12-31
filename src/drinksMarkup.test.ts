import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atTerminalPrice, drinksPriceProblem, hasDrinksMarkup, isWeekendDay, terminalPrice } from './drinksMarkup';
import { POSItem } from './types';

const item = (patch: Partial<POSItem> = {}): POSItem => ({ id: 'P', name: 'Latte', category: 'Drinks', priceUSD: 4, department: 'Cafe', available: true, ...patch });
const SAT = '2026-01-03', SUN = '2026-01-04', MON = '2026-01-05', FRI = '2026-01-02';

test('only Saturday and Sunday are weekend days', () => {
  assert.deepEqual([FRI, SAT, SUN, MON].map(isWeekendDay), [false, true, true, false]);
});

test('Cafe Bar drinks cost 25% more on weekends only; nothing else changes', () => {
  assert.equal(atTerminalPrice(item(), true).priceUSD, 5);
  assert.equal(atTerminalPrice(item(), false).priceUSD, 4, 'weekdays');
  assert.equal(terminalPrice(3.35, item(), true), 4.19, 'rounded to the cent');
  assert.equal(atTerminalPrice(item({ category: 'Beverage' }), true).priceUSD, 4, 'other Cafe categories');
  assert.equal(atTerminalPrice(item({ department: 'Restaurant' }), true).priceUSD, 4, 'drinks on other terminals');
  assert.ok(hasDrinksMarkup(item()) && !hasDrinksMarkup(item({ department: 'Butchery' })));
  const base = item(); atTerminalPrice(base, true); assert.equal(base.priceUSD, 4, 'the menu item is not changed');
});

test('the server refuses a Drinks price that breaks the weekend rule', () => {
  const menu = (id: string) => id === 'P' ? item() : undefined;
  const sale = (price: number, saleDay?: string) => ({ items: [{ posItem: item({ priceUSD: price }), quantity: 1 }], saleDay });
  assert.equal(drinksPriceProblem(sale(4, MON), menu), null, 'menu price on a weekday');
  assert.equal(drinksPriceProblem(sale(5, SAT), menu), null, 'marked up on a weekend');
  assert.match(drinksPriceProblem(sale(5, MON), menu)!, /on weekdays/, 'markup on a weekday is refused');
  assert.match(drinksPriceProblem(sale(4, SUN), menu)!, /on weekends/, 'no markup on a weekend is refused too');
  assert.match(drinksPriceProblem(sale(4), menu)!, /sale day/, 'the day is needed');
  assert.equal(drinksPriceProblem({ items: [{ posItem: item({ id: 'X', priceUSD: 9 }), quantity: 1 }], saleDay: MON }, menu), null, 'items not on the menu are not checked');
  const cheat = { items: [{ posItem: item({ category: 'Beverage', priceUSD: 4 }), quantity: 1 }], saleDay: SAT };
  assert.match(drinksPriceProblem(cheat, menu)!, /on weekends/, 'the till cannot relabel a drink to dodge the markup');
});
