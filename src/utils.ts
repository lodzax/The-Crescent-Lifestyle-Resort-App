import { GuestBooking, BillingInvoice, RevenueTrendPoint, StaffSchedule, POSOrder } from './types';
import { daysBetween, revenueEntries } from './revenue';

// Record ids must not collide across computers. getRandomValues also works on plain-HTTP LAN addresses.
export function uid(prefix: string): string {
  const random = Array.from(crypto.getRandomValues(new Uint8Array(4)), b => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${Date.now().toString(36).slice(-6)}${random}`.toUpperCase();
}

// One CSV cell. Text beginning with = + - @ (or a tab/CR) is prefixed with an apostrophe so spreadsheet apps
// show it as text instead of evaluating it as a formula (CSV injection).
export function csvCell(val: unknown): string {
  let text = val === null || val === undefined ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (typeof val === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

// Convert an array of objects to a CSV file and download it (UTF-8 with BOM so Excel reads accents correctly)
export function exportToCSV(data: any[], filename: string) {
  if (data.length === 0) return;

  const headers = Object.keys(data[0]);
  const lines = [headers.map(csvCell).join(','), ...data.map(item => headers.map(h => csvCell(item[h])).join(','))];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Auto Host Notification triggers
export interface GuestNotification {
  id: string;
  guestName: string;
  guestEmail: string;
  triggerEvent: string;
  type: 'Email' | 'SMS';
  subject: string;
  body: string;
  sentTime: string;
  status: 'Sent' | 'Failed';
}

export function triggerGuestNotification(booking: GuestBooking, resortName: string): GuestNotification {
  const isEmail = booking.guestEmail.includes('@');
  return {
    id: uid('NOT'),
    guestName: booking.guestName,
    guestEmail: booking.guestEmail,
    triggerEvent: `Booking Status: ${booking.status}`,
    type: isEmail ? 'Email' : 'SMS',
    subject: `Your Legendary Stay is ${booking.status.toUpperCase()} at ${resortName}`,
    body: `Dear ${booking.guestName},\n\nWe are delighted to inform you that your booking for ${booking.bookingType} (${booking.details}) from ${booking.startDate} to ${booking.endDate} has been successfully ${booking.status.toLowerCase()}.\nOur team is preparing everything to make your stay extraordinary.\n\nWarm regards,\nGuest Experience Team\n${resortName}`,
    sentTime: new Date().toISOString(),
    status: 'Sent'
  };
}

export function triggerInvoiceNotification(invoice: BillingInvoice, resortName: string): GuestNotification {
  return {
    id: uid('NOT'),
    guestName: invoice.guestName,
    guestEmail: invoice.guestEmail,
    triggerEvent: `Invoice Settlement: ${invoice.paymentStatus}`,
    type: 'Email',
    subject: `${resortName} Invoice Settlement Confirmation - ${invoice.invoiceNumber}`,
    body: `Dear ${invoice.guestName},\n\nThank you for choosing ${resortName}.\nThis is a formal validation that your Invoice ${invoice.invoiceNumber} has been finalized as ${invoice.paymentStatus.toUpperCase()} inside our billing network.\n\nTotal Paid: ${invoice.currencySelected} ${invoice.convertedTotal.toFixed(2)} ($${invoice.totalUSD.toLocaleString()} USD equiv).\nPayment formulation: ${invoice.paymentMethod}.\n\nAn official electronic ledger has been designated to your email.\n\nKind Regards,\nAccounts Directorate\n${resortName}`,
    sentTime: new Date().toISOString(),
    status: 'Sent'
  };
}

// Daily totals for the dashboard and analytics charts; see revenue.ts for what is counted.
// Series: Suites = Accommodation bookings. F&B = all POS orders + Meals/Cafe/Restaurant/Boma bookings.
// Events = the other bookings plus paid extra services.
export function computeRevenueTrend(orders: POSOrder[], bookings: GuestBooking[], invoices: BillingInvoice[], today?: string): RevenueTrendPoint[] {
  const byDay: Record<string, { acc: number; pos: number; events: number }> = {};
  for (const entry of revenueEntries(orders, bookings, invoices, today)) {
    (byDay[entry.date] ||= { acc: 0, pos: 0, events: 0 })[entry.segment] += entry.amount;
  }
  const activeDays = Object.keys(byDay).sort();
  if (activeDays.length === 0) return [];

  // Continuous daily series from the first to the latest day with revenue (max one year back)
  const last = activeDays[activeDays.length - 1];
  const yearBack = new Date(Date.parse(`${last}T00:00:00Z`) - 364 * 86400000).toISOString().slice(0, 10);
  const first = activeDays[0] < yearBack ? yearBack : activeDays[0];
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return daysBetween(first, last).map(date => {
    const v = byDay[date] || { acc: 0, pos: 0, events: 0 };
    return { date, accommodationRevUSD: r2(v.acc), posRevUSD: r2(v.pos), eventsRevUSD: r2(v.events), totalRevUSD: r2(v.acc + v.pos + v.events) };
  });
}
