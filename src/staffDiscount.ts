import { POSItem, POSOrder } from './types';
import { cents, lineAmount } from './saleMoney';

// Staff buy from the Butchery at half price. The till prices the ticket at the staff rate when the cashier ticks
// "Staff purchase" and names the staff member; the menu keeps its full price.
export const STAFF_DISCOUNT_PERCENT = 50;

export const eligibleForStaffDiscount = (item: Pick<POSItem, 'department'>) => item.department === 'Butchery';

export const staffPrice = (priceUSD: number) => cents(priceUSD * (1 - STAFF_DISCOUNT_PERCENT / 100));

export const atStaffPrice = <T extends POSItem>(item: T, staffPurchase: boolean): T =>
  staffPurchase && eligibleForStaffDiscount(item) ? { ...item, priceUSD: staffPrice(item.priceUSD) } : item;

// What the discount took off a sale, from the menu's full prices
export const discountSaved = (order: Pick<POSOrder, 'items'>, menu: (id: string) => POSItem | undefined): number =>
  cents(order.items.reduce((s, i) => { const m = menu(i.posItem.id); return m && eligibleForStaffDiscount(m) ? s + lineAmount(m.priceUSD, i.quantity, 1) - lineAmount(i.posItem.priceUSD, i.quantity, 1) : s; }, 0));

// The server's check of a staff purchase: Butchery items only, at exactly the staff price from the menu it holds,
// for a staff member who exists
export function staffDiscountProblem(order: Pick<POSOrder, 'items' | 'staffDiscount'>, menu: (id: string) => POSItem | undefined, staffKnown: (id: string) => boolean): string | null {
  const d = order.staffDiscount;
  if (!d) return null;
  if (d.percent !== STAFF_DISCOUNT_PERCENT) return `The staff discount is ${STAFF_DISCOUNT_PERCENT}%.`;
  if (typeof d.staffId !== 'string' || !staffKnown(d.staffId)) return 'Choose the staff member who is buying.';
  if (order.items.length === 0) return 'The staff purchase has nothing on it.';
  for (const line of order.items) {
    const m = menu(line.posItem.id);
    if (!m || !eligibleForStaffDiscount(m)) return `${line.posItem.name} is not a Butchery item, so the staff discount does not apply to it.`;
    const expected = staffPrice(m.priceUSD);
    if (Math.abs(line.posItem.priceUSD - expected) > 0.005) return `${m.name} is $${expected.toFixed(2)} at the staff price (${STAFF_DISCOUNT_PERCENT}% off $${m.priceUSD.toFixed(2)}), not $${line.posItem.priceUSD.toFixed(2)}. Refresh and ring it up again.`;
  }
  return null;
}
