import { BillingInvoice, GuestBooking, POSOrder } from './types';
import { cents } from './saleMoney';

// A guest's folio is the room rate plus the POS sales charged to the room. Money can be taken
// at the till, on the Guest Ledger or in Billing; this is the one place that adds it up.
//   booking.payoutAmount  paid toward the room rate
//   booking.chargesPaid   paid toward room charges

type Line = BillingInvoice['items'][number];
const isRoomLine = (i: Line) => i.source === 'Booking';
const isChargeLine = (i: Line) => i.source.startsWith('POS ');
const linesTotal = (invoice: BillingInvoice, pick: (i: Line) => boolean) => cents(invoice.items.filter(pick).reduce((s, i) => s + i.amountUSD, 0));

// Invoices paid in Billing before version 1.5.0 never updated the booking, so their lines are counted here.
// (Billing marked the guest as notified; invoices closed by a ledger or till payment were left unmarked.)
export const billedBeforeTracking = (inv: BillingInvoice) =>
  inv.paymentStatus === 'Fully Paid' && inv.collectedUSD === undefined && !inv.settledByBooking && inv.notifiedStatus === 'Sent Automatically';

const earlierBilled = (booking: GuestBooking, invoices: BillingInvoice[], pick: (i: Line) => boolean) =>
  invoices.filter(i => i.guestBookingId === booking.id && billedBeforeTracking(i)).reduce((s, i) => s + linesTotal(i, pick), 0);

export const roomPaid = (booking: GuestBooking, invoices: BillingInvoice[]) =>
  cents((booking.payoutAmount || 0) + earlierBilled(booking, invoices, isRoomLine));

// Pass netOrders() so voided and returned items are not charged
export function folioOf(booking: GuestBooking, orders: POSOrder[], invoices: BillingInvoice[]) {
  const charges = cents(orders.filter(o => o.guestBookingId === booking.id).reduce((s, o) => s + o.totalPriceUSD, 0));
  const room = roomPaid(booking, invoices);
  const chargesPaid = cents((booking.chargesPaid || 0) + earlierBilled(booking, invoices, isChargeLine));
  const roomDue = Math.max(0, cents(booking.totalPriceUSD - room));
  const chargesDue = Math.max(0, cents(charges - chargesPaid));
  return {
    charges,
    total: cents(booking.totalPriceUSD + charges),
    roomPaid: room,
    paid: cents(room + chargesPaid),
    roomDue,
    chargesDue,
    balance: cents(roomDue + chargesDue),
  };
}

// Money already received toward an invoice before it is settled: the room rate paid at the till or ledger
export function paidEarlier(invoice: BillingInvoice, bookings: GuestBooking[], invoices: BillingInvoice[]): number {
  if (invoice.paymentStatus === 'Fully Paid') {
    return invoice.collectedUSD === undefined ? 0 : Math.max(0, cents(invoice.totalUSD - invoice.collectedUSD));
  }
  const booking = bookings.find(b => b.id === invoice.guestBookingId);
  if (!booking) return 0;
  return Math.max(0, Math.min(linesTotal(invoice, isRoomLine), roomPaid(booking, invoices), invoice.totalUSD));
}

export const roomStatus = (paid: number, rate: number): GuestBooking['paidStatus'] =>
  paid >= rate - 0.005 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid';

// The booking after one of its invoices is settled in Billing, so the ledger does not ask for it again
export function bookingAfterInvoice(booking: GuestBooking, invoice: BillingInvoice, invoices: BillingInvoice[]): GuestBooking {
  const room = roomPaid(booking, invoices);
  const toRoom = Math.max(0, Math.min(cents(linesTotal(invoice, isRoomLine) - room), cents(booking.totalPriceUSD - room)));
  const toCharges = Math.max(0, linesTotal(invoice, isChargeLine));
  return {
    ...booking,
    payoutAmount: cents((booking.payoutAmount || 0) + toRoom),
    chargesPaid: cents((booking.chargesPaid || 0) + toCharges),
    paidStatus: roomStatus(room + toRoom, booking.totalPriceUSD),
  };
}

// Whether a ledger or till payment has covered everything on an unpaid invoice.
// Extra services are not part of the folio, so those invoices are settled in Billing.
export const coveredByFolio = (invoice: BillingInvoice, folio: ReturnType<typeof folioOf>) =>
  invoice.items.every(i => isRoomLine(i) || isChargeLine(i)) &&
  linesTotal(invoice, isRoomLine) <= folio.roomPaid + 0.005 &&
  (!invoice.items.some(isChargeLine) || folio.chargesDue === 0);
