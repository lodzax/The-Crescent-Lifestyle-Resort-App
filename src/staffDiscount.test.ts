import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atStaffPrice, discountSaved, staffDiscountProblem, staffPrice } from './staffDiscount';
import { POSItem } from './types';
import { canApproveDiscount } from './permissions';
import { ALL_ROLES } from './permissions';
import { cents, lineAmount } from './saleMoney';

const steak = (patch: Partial<POSItem> = {}): POSItem => ({ id: 'M1', name: 'T-Bone (Per kg)', category: 'Butchery Meat', priceUSD: 45, department: 'Butchery', available: true, ...patch });
const menu = (id: string) => id === 'M1' ? steak() : id === 'C1' ? steak({ id: 'C1', department: 'Cafe', category: 'Drinks', priceUSD: 4 }) : undefined;
const sale = (price: number, qty = 1, id = 'M1', staffDiscount: any = { percent: 50, staffId: 'S1', staffName: 'X', savedUSD: 0 }) =>
  ({ items: [{ posItem: steak({ id, priceUSD: price }), quantity: qty }], staffDiscount });

test('the staff price is half, to the cent, and only for Butchery items', () => {
  assert.equal(staffPrice(45), 22.5); assert.equal(staffPrice(26.99), 13.5);
  assert.equal(atStaffPrice(steak(), true).priceUSD, 22.5);
  assert.equal(atStaffPrice(steak(), false).priceUSD, 45, 'no discount without a staff purchase');
  assert.equal(atStaffPrice(steak({ department: 'Cafe' }), true).priceUSD, 45, 'other terminals are untouched');
  const base = steak(); atStaffPrice(base, true); assert.equal(base.priceUSD, 45);
});

test('what a staff purchase saved', () => {
  assert.equal(discountSaved(sale(22.5, 0.35), menu), cents(lineAmount(45, 0.35, 1) - lineAmount(22.5, 0.35, 1)), 'full line less what was charged');
  assert.equal(discountSaved(sale(22.5, 2), menu), 45);
});

test('the server accepts only a true staff price for a known staff member', () => {
  const known = (id: string) => id === 'S1';
  assert.equal(staffDiscountProblem(sale(22.5, 0.35), menu, known), null);
  assert.equal(staffDiscountProblem({ items: sale(45).items, staffDiscount: undefined }, menu, known), null, 'an ordinary sale is not checked here');
  assert.match(staffDiscountProblem(sale(45), menu, known)!, /staff price/, 'full price with the flag');
  assert.match(staffDiscountProblem(sale(10), menu, known)!, /staff price/, 'a deeper discount');
  assert.match(staffDiscountProblem(sale(22.5, 1, 'M1', { percent: 80, staffId: 'S1' }), menu, known)!, /50%/);
  assert.match(staffDiscountProblem(sale(22.5, 1, 'M1', { percent: 50, staffId: 'S9' }), menu, known)!, /staff member/);
  assert.match(staffDiscountProblem(sale(2, 1, 'C1'), menu, known)!, /not a Butchery item/, 'cafe drinks are not discounted');
});

test('only an Admin, General Manager or Director approves a staff discount', () => assert.deepEqual(ALL_ROLES.filter(canApproveDiscount).sort(), ['Admin', 'Director', 'General Manager']));
