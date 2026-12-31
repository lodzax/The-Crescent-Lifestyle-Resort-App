import { AccountPayment, BillingInvoice, GoodsReceipt, GuestBooking, POSOrder } from './types';
import { cents } from './saleMoney';
import { billedBeforeTracking } from './folio';
import { isStayPayment, localDay } from './sales';

// Revenue is money earned; cash flow is money actually received and paid out. Both are in US dollars.

export const SERVICES = ['Accommodation', 'Conferencing', 'Meals', 'Weddings', 'Parties', 'Photo Shoot', 'Pool', 'Boma', 'Mini Island', 'Cafe', 'Restaurant', 'Butchery', 'Entrance', 'Extra Services'];
const FB_BOOKING_TYPES = ['Meals', 'Cafe', 'Restaurant', 'Boma'];

export interface RevenueEntry {
  date: string; // yyyy-mm-dd
  service: string;
  segment: 'acc' | 'pos' | 'events';
  source: 'POS' | 'Booking' | 'Extra';
  amount: number;
}

const nextDay = (day: string, by = 1) => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);

export function daysBetween(start: string, end: string): string[] {
  const out: string[] = [];
  if (isNaN(Date.parse(`${start}T00:00:00Z`)) || isNaN(Date.parse(`${end}T00:00:00Z`))) return out;
  for (let day = start; day <= end; day = nextDay(day)) out.push(day);
  return out;
}

// Pass netOrders() so voided and returned items are left out.
//  - POS sales count on the day they were rung. Suite payments rung through the POS are skipped
//    because the booking total already covers them.
//  - Non-cancelled bookings are recognised evenly across their service dates, up to today.
//  - Fully paid invoice "Extra Service" lines count on the invoice date.
export function revenueEntries(orders: POSOrder[], bookings: GuestBooking[], invoices: BillingInvoice[], today = localDay(new Date().toISOString())): RevenueEntry[] {
  const out: RevenueEntry[] = [];
  const add = (entry: RevenueEntry) => { if (entry.date <= today) out.push(entry); };

  for (const o of orders) {
    if (o.items.length > 0 && o.items.every(isStayPayment)) continue;
    add({ date: localDay(o.timestamp), service: o.department, segment: 'pos', source: 'POS', amount: o.totalPriceUSD });
  }

  for (const b of bookings) {
    if (b.status === 'Cancelled') continue;
    const isStay = b.bookingType === 'Accommodation';
    // A stay is charged per night (checkout day excluded); other services span start..end inclusive
    const lastDay = isStay && b.endDate > b.startDate ? nextDay(b.endDate, -1) : b.endDate;
    const days = daysBetween(b.startDate, lastDay >= b.startDate ? lastDay : b.startDate);
    if (days.length === 0) continue;
    // Split in whole cents (leftover cents go to the first days) so the days add up exactly
    const totalCents = Math.round(b.totalPriceUSD * 100);
    const baseCents = Math.floor(totalCents / days.length);
    const extraCents = totalCents - baseCents * days.length;
    const segment = isStay ? 'acc' : FB_BOOKING_TYPES.includes(b.bookingType) ? 'pos' : 'events';
    days.forEach((date, i) => add({ date, service: b.bookingType, segment, source: 'Booking', amount: (baseCents + (i < extraCents ? 1 : 0)) / 100 }));
  }

  for (const inv of invoices) {
    if (inv.paymentStatus !== 'Fully Paid') continue;
    const amount = inv.items.filter(i => i.source === 'Extra Service').reduce((s, i) => s + i.amountUSD, 0);
    if (amount > 0) add({ date: localDay(inv.timestamp), service: 'Extra Services', segment: 'events', source: 'Extra', amount });
  }
  return out;
}

export interface CashEntry {
  date: string;
  direction: 'in' | 'out';
  category: 'Till sales' | 'Folio payments' | 'Invoice settlements' | 'Account payments' | 'Till refunds' | 'Stock received';
  method: string;
  amount: number;
}

// Pass the sales as recorded (not netted): a refund is money going out on the day it is given back.
export function cashEntries(orders: POSOrder[], bookings: GuestBooking[], invoices: BillingInvoice[], receipts: GoodsReceipt[], accountPayments: AccountPayment[] = []): CashEntry[] {
  const out: CashEntry[] = [];
  const add = (date: string, direction: CashEntry['direction'], category: CashEntry['category'], method: string, amount: number) => {
    if (cents(amount) > 0) out.push({ date, direction, category, method, amount: cents(amount) });
  };

  for (const o of orders) {
    if (o.guestBookingId || o.customerAccountId) continue; // charged to a room or a customer account: the money arrives when it is settled
    const method = o.paymentMethod || 'Not recorded';
    add(localDay(o.timestamp), 'in', 'Till sales', method, o.totalPriceUSD);
    let returned = 0;
    for (const r of o.returns || []) {
      returned += r.amountUSD;
      add(localDay(r.at), 'out', 'Till refunds', method, r.amountUSD);
    }
    if (o.voided) add(localDay(o.voided.at), 'out', 'Till refunds', method, o.totalPriceUSD - returned);
  }

  for (const b of bookings) {
    for (const p of b.payments || []) add(localDay(p.at), 'in', 'Folio payments', p.method, p.amount);
  }

  for (const inv of invoices) {
    // Invoices closed by a till or folio payment bring in no money of their own
    const earlierRecord = billedBeforeTracking(inv);
    if (inv.paymentStatus !== 'Fully Paid' || (inv.collectedUSD === undefined && !earlierRecord)) continue;
    // Older records: whatever was already paid against the booking is counted above
    const amount = inv.collectedUSD ?? inv.totalUSD - (bookings.find(b => b.id === inv.guestBookingId)?.payoutAmount || 0);
    add(localDay(inv.paidAt || inv.timestamp), 'in', 'Invoice settlements', inv.paymentMethod, amount);
  }

  for (const p of accountPayments) add(p.date, 'in', 'Account payments', p.method, p.amountUSD);

  for (const g of receipts) add(g.receivedDate, 'out', 'Stock received', 'Not recorded', g.totalCostUSD);
  return out;
}
