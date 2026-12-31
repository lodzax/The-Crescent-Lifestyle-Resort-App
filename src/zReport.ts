import { CurrencyType, POSOrder, PosSession, ZReport } from './types';
import { cents, saleOf } from './saleMoney';
import { returnValue, saleAmounts } from './sales';
import { vatIncluded } from './vat';

// Everything that went through a terminal's session, worked out once when it is closed.

export type CashAmounts = Record<string, number>; // per till currency

const methodOf = (o: POSOrder) => o.guestBookingId ? 'Room account' : o.customerAccountId ? 'Customer account' : o.paymentMethod || (o.totalPriceUSD > 0 ? 'Not recorded' : 'No charge');
const isCash = (o: POSOrder) => !o.guestBookingId && !o.customerAccountId && o.paymentMethod === 'Cash';

export function buildZReport(
  session: PosSession,
  orders: POSOrder[],
  close: { zNumber: string; closedAt: string; closedBy: string; notes: string; counted: CashAmounts; rates: CashAmounts },
): ZReport {
  const rung = orders.filter(o => o.sessionId === session.id).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  // Money handed back during this session, whichever session sold the goods
  const refunds = orders.flatMap(order => {
    const list: { order: POSOrder; type: 'Void' | 'Return'; at: string; by: string; amount: number; amountUSD: number; items: { line: number; quantity: number }[] }[] = [];
    for (const r of order.returns || []) {
      if (r.refundSessionId === session.id) list.push({ order, type: 'Return', at: r.at, by: r.by, amount: r.amount, amountUSD: r.amountUSD, items: r.items });
    }
    if (order.voided?.refundSessionId === session.id) {
      const items = order.items.map((i, line) => ({ line, quantity: i.quantity }));
      list.push({ order, type: 'Void', at: order.voided.at, by: order.voided.by, amount: saleAmounts(order).gross, amountUSD: order.totalPriceUSD, items });
    }
    return list;
  }).sort((a, b) => a.at.localeCompare(b.at));

  const total = <T>(list: T[], pick: (x: T) => number) => cents(list.reduce((s, x) => s + pick(x), 0));

  // Every currency the drawer was opened or counted in (the counts are asked for each till currency at closing)
  const drawer = [...new Set([...Object.keys(session.openingFloat), ...Object.keys(close.counted)])];
  const cash = drawer.map(currency => {
    const openingFloat = session.openingFloat[currency] || 0;
    const sales = total(rung.filter(o => isCash(o) && saleOf(o).currency === currency), o => saleAmounts(o).gross);
    const refunded = total(refunds.filter(r => isCash(r.order) && saleOf(r.order).currency === currency), r => r.amount);
    const expected = cents(openingFloat + sales - refunded);
    const counted = close.counted[currency] || 0;
    return { currency: currency as CurrencyType, rate: close.rates[currency] || 0, openingFloat, sales, refunds: refunded, expected, counted, difference: cents(counted - expected) };
  });

  const payments: ZReport['payments'] = [];
  for (const o of rung) {
    const method = methodOf(o);
    const currency = saleOf(o).currency;
    let row = payments.find(p => p.method === method && p.currency === currency);
    if (!row) payments.push(row = { method, currency, count: 0, amount: 0, amountUSD: 0 });
    row.count += 1;
    row.amount = cents(row.amount + saleAmounts(o).gross);
    row.amountUSD = cents(row.amountUSD + o.totalPriceUSD);
  }

  const items: ZReport['items'] = [];
  const addItem = (name: string, quantity: number, amountUSD: number) => {
    let row = items.find(i => i.name === name);
    if (!row) items.push(row = { name, quantity: 0, amountUSD: 0 });
    row.quantity += quantity;
    row.amountUSD = cents(row.amountUSD + amountUSD);
  };
  for (const o of rung) for (const i of o.items) addItem(i.posItem.name, i.quantity, i.posItem.priceUSD * i.quantity);
  for (const r of refunds) {
    for (const i of r.items) addItem(r.order.items[i.line].posItem.name, -i.quantity, -returnValue(r.order, [i]).amountUSD);
  }

  const voids = refunds.filter(r => r.type === 'Void');
  const returns = refunds.filter(r => r.type === 'Return');
  const grossUSD = total(rung, o => o.totalPriceUSD);
  const voidsUSD = total(voids, r => r.amountUSD);
  const returnsUSD = total(returns, r => r.amountUSD);

  return {
    zNumber: close.zNumber, closedAt: close.closedAt, closedBy: close.closedBy, notes: close.notes,
    cash, payments, items: items.filter(i => i.quantity !== 0 || i.amountUSD !== 0).sort((a, b) => a.name.localeCompare(b.name)),
    totals: {
      receipts: rung.length, grossUSD, voidCount: voids.length, voidsUSD, returnCount: returns.length, returnsUSD,
      netUSD: cents(grossUSD - voidsUSD - returnsUSD),
      vatUSD: cents(rung.reduce((s, o) => s + vatIncluded(o.totalPriceUSD, o.vatRate || 0), 0) - refunds.reduce((s, r) => s + vatIncluded(r.amountUSD, r.order.vatRate || 0), 0)),
    },
    transactions: [
      ...rung.map(o => ({ at: o.timestamp, receipt: o.orderNumber, type: 'Sale', method: methodOf(o), currency: saleOf(o).currency, amount: saleAmounts(o).gross, by: o.soldBy || '' })),
      ...refunds.map(r => ({ at: r.at, receipt: r.order.orderNumber, type: r.type, method: methodOf(r.order), currency: saleOf(r.order).currency, amount: -r.amount, by: r.by })),
    ].sort((a, b) => a.at.localeCompare(b.at)),
  };
}

export type CashResult = 'Balanced' | 'Short' | 'Over' | 'Short and over';

export function cashResult(report: ZReport): CashResult {
  const short = report.cash.some(c => c.difference < 0);
  const over = report.cash.some(c => c.difference > 0);
  return short && over ? 'Short and over' : short ? 'Short' : over ? 'Over' : 'Balanced';
}

// A cash column added up in US dollars at the rates in force when the session closed
export const cashInUSD = (report: ZReport, column: 'expected' | 'counted' | 'difference') =>
  cents(report.cash.reduce((s, c) => s + (c.rate > 0 ? c[column] / c.rate : 0), 0));
