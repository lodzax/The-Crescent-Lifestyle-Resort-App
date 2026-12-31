import { Arrival, POSOrder } from './types';
import { cents, lineAmount, roundQty, saleOf, ticketTotal } from './saleMoney';

// Voids and returns for POS sales, shared by the screens and the server.
// A void cancels a whole sale; a return takes back some of its items. The original sale is always kept.

// Names a terminal had before it was renamed. Records, accounts and screens from before still use them.
export const FORMER_TERMINAL_NAMES: Record<string, string> = { 'Espresso Bar': 'Cafe Bar', 'Dining Room': 'Restaurant', 'The Butchery': 'Butchery', 'Conferences': 'Conferencing' };
export const currentTerminalName = (name: string) => FORMER_TERMINAL_NAMES[name] || name;

export const TERMINALS = ['Restaurant', 'Cafe Bar', 'Butchery', 'Conferencing', 'Suite Room Rate', 'Entrance Gate', 'Pool', 'Boma', 'Mini Island'];

const TERMINAL_OF: Record<string, string> = {
  Restaurant: 'Restaurant', Cafe: 'Cafe Bar', Butchery: 'Butchery', Conferencing: 'Conferencing',
  Entrance: 'Entrance Gate', Pool: 'Pool', Boma: 'Boma', 'Mini Island': 'Mini Island',
};

// The terminal a menu item is sold on
export const terminalForDepartment = (department: string) => TERMINAL_OF[department] || department;

export const isStayPayment = (item: { posItem: { id: string } }) => item.posItem.id.startsWith('ACC-');

// Entrance Gate visitors walk in or drive in; a drive-in sale records the vehicle's registration number
export const ARRIVALS: Arrival[] = ['Walk-in', 'Drive-in'];
export const VEHICLE_REG_MAX = 20;

// Upper case with single spaces, so "b 123  abc" and "B 123 ABC" are the same vehicle
export const normalVehicleReg = (text: string) => text.trim().replace(/\s+/g, ' ').toUpperCase();

export function vehicleRegProblem(text: string): string {
  const reg = normalVehicleReg(text);
  if (!reg) return 'Enter the vehicle registration number.';
  if (reg.length > VEHICLE_REG_MAX || !/^[A-Z0-9][A-Z0-9 -]*$/.test(reg)) {
    return `A vehicle registration number has only letters, digits, spaces and hyphens, up to ${VEHICLE_REG_MAX} characters.`;
  }
  return '';
}

export const terminalOf = (order: POSOrder) =>
  order.terminal ? order.terminal
  : order.items.length > 0 && order.items.every(isStayPayment) ? 'Suite Room Rate' : terminalForDepartment(order.department);

export const returnedQuantity = (order: POSOrder, line: number) =>
  roundQty((order.returns || []).reduce((sum, r) => sum + r.items.filter(i => i.line === line).reduce((s, i) => s + i.quantity, 0), 0));

export const returnableQuantity = (order: POSOrder, line: number) =>
  order.voided || isStayPayment(order.items[line]) ? 0 : roundQty(order.items[line].quantity - returnedQuantity(order, line));

export type SaleState = 'Completed' | 'Voided' | 'Part returned' | 'Returned';

export function saleState(order: POSOrder): SaleState {
  if (order.voided) return 'Voided';
  if (!order.returns?.length) return 'Completed';
  return order.items.every((item, i) => returnedQuantity(order, i) >= item.quantity) ? 'Returned' : 'Part returned';
}

// Amounts of one sale, in US dollars and in the currency it was made in
export function saleAmounts(order: POSOrder) {
  const { currency, rate } = saleOf(order);
  const gross = ticketTotal(order.items, rate);
  const returned = cents((order.returns || []).reduce((s, r) => s + r.amount, 0));
  const returnedUSD = cents((order.returns || []).reduce((s, r) => s + r.amountUSD, 0));
  return {
    currency, gross, returned, returnedUSD,
    net: order.voided ? 0 : cents(gross - returned),
    netUSD: order.voided ? 0 : cents(order.totalPriceUSD - returnedUSD),
  };
}

export const returnValue = (order: POSOrder, items: { line: number; quantity: number }[]) => ({
  amountUSD: cents(items.reduce((s, i) => s + cents(order.items[i.line].posItem.priceUSD * i.quantity), 0)),
  amount: cents(items.reduce((s, i) => s + lineAmount(order.items[i.line].posItem.priceUSD, i.quantity, saleOf(order).rate), 0)),
});

// What is left of each sale. Reports, folios, stock usage and the kitchen work from this,
// so voided and returned items are not counted.
export function netOrders(orders: POSOrder[]): POSOrder[] {
  return orders.flatMap(order => {
    if (order.voided) return [];
    if (!order.returns?.length) return [order];
    const items = order.items
      .map((item, i) => ({ ...item, quantity: item.quantity - returnedQuantity(order, i) }))
      .filter(item => item.quantity > 0);
    return items.length ? [{ ...order, items, totalPriceUSD: saleAmounts(order).netUSD }] : [];
  });
}

export type TransactionType = 'Sale' | 'Room charge' | 'Account charge' | 'Void' | 'Return';

export interface Transaction {
  id: string;
  type: TransactionType;
  timestamp: string;
  order: POSOrder;
  terminal: string;
  by: string; // who rang it up, voided it or took the return
  currency: string;
  amount: number; // in `currency`; negative when it reverses a sale
  amountUSD: number;
  reason: string;
}

// Every movement through the tills, newest first
export function transactionsOf(orders: POSOrder[]): Transaction[] {
  return orders.flatMap(order => {
    const { currency, gross } = saleAmounts(order);
    const base = { order, terminal: terminalOf(order), currency };
    const list: Transaction[] = [{
      ...base, id: order.id, type: order.guestBookingId ? 'Room charge' : order.customerAccountId ? 'Account charge' : 'Sale', timestamp: order.timestamp,
      by: order.soldBy || '', amount: gross, amountUSD: order.totalPriceUSD, reason: '',
    }];
    for (const r of order.returns || []) {
      list.push({ ...base, id: r.id, type: 'Return', timestamp: r.at, by: r.by, amount: -r.amount, amountUSD: -r.amountUSD, reason: r.reason });
    }
    if (order.voided) {
      list.push({ ...base, id: `${order.id}-VOID`, type: 'Void', timestamp: order.voided.at, by: order.voided.by, amount: -gross, amountUSD: -order.totalPriceUSD, reason: order.voided.reason });
    }
    return list;
  }).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

// The calendar day on this computer, for date filters
export const localDay = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
