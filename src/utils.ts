import { GuestBooking, BillingInvoice, RevenueTrendPoint, StaffSchedule, POSOrder } from './types';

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

// Simulated PDF generator - displays a highly polished overlay of the PDF report that can be printed trigger and downloaded
export interface SimulatedPDF {
  title: string;
  subtitle: string;
  preparedFor: string;
  preparedBy: string;
  date: string;
  sections: {
    heading: string;
    columns: string[];
    rows: string[][];
  }[];
  summaryItems: { label: string; value: string }[];
}

export function generateReportPDF(invoice: BillingInvoice, resortName: string): SimulatedPDF {
  return {
    title: `OFFICIAL INVOICE: ${invoice.invoiceNumber}`,
    subtitle: `${resortName} - Integrated Guest Checkout`,
    preparedFor: `${invoice.guestName} (${invoice.guestEmail})`,
    preparedBy: `System Billing & Accounts Team`,
    date: new Date(invoice.timestamp).toLocaleString(),
    sections: [
      {
        heading: "Itemized Billings across Resort Services",
        columns: ["Service Description", "Unit Source", "Amount (USD)", "Ex. Currency Charged"],
        rows: invoice.items.map(it => [
          it.description,
          it.source,
          `$${it.amountUSD.toLocaleString()}`,
          `$${it.amountUSD.toLocaleString()}`
        ])
      }
    ],
    summaryItems: [
      { label: "Subtotal", value: `$${invoice.subtotalUSD.toLocaleString()}` },
      { label: "Tax (16%)", value: `$${invoice.taxUSD.toLocaleString()}` },
      { label: "Loyalty Discount", value: `-$${invoice.discountUSD.toLocaleString()}` },
      { label: "Total Amount Due (USD)", value: `$${invoice.totalUSD.toLocaleString()}` },
      { label: `Settled in ${invoice.currencySelected} (Converted)`, value: `${invoice.currencySelected} ${invoice.convertedTotal.toFixed(2)}` },
      { label: "Settlement Protocol", value: `${invoice.paymentMethod} - Ref: SETTLED_OK` }
    ]
  };
}

export function generateRevenueReportPDF(trends: RevenueTrendPoint[], totalRev: number, resortName: string): SimulatedPDF {
  return {
    title: `DAILY REVENUE TREND DESIGN ANALYSIS REPORT`,
    subtitle: `${resortName} - Executive Board Report`,
    preparedFor: `The Board of Directors`,
    preparedBy: `The Crescent Finance Committee`,
    date: new Date().toLocaleDateString(),
    sections: [
      {
        heading: "Daily Fiscal Tracking Trends Breakdown",
        columns: ["Operational Date", "Accommodation Payout (USD)", "Food & Cafe POS (USD)", "Weddings & Social Events (USD)", "Aggregate Income (USD)"],
        rows: trends.map(t => [
          t.date,
          `$${t.accommodationRevUSD.toLocaleString()}`,
          `$${t.posRevUSD.toLocaleString()}`,
          `$${t.eventsRevUSD.toLocaleString()}`,
          `$${t.totalRevUSD.toLocaleString()}`
        ])
      }
    ],
    summaryItems: [
      { label: "Period Duration", value: `7 Active Calendar Days` },
      { label: "Cumulative Accommodation Income", value: `$${trends.reduce((sum, t) => sum + t.accommodationRevUSD, 0).toLocaleString()}` },
      { label: "Cumulative Retail & Cafe POS", value: `$${trends.reduce((sum, t) => sum + t.posRevUSD, 0).toLocaleString()}` },
      { label: "Cumulative Venue Hire & Socials", value: `$${trends.reduce((sum, t) => sum + t.eventsRevUSD, 0).toLocaleString()}` },
      { label: "AGGREGATE FISCAL TURNOVER", value: `$${totalRev.toLocaleString()}` }
    ]
  };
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

// ---------------------------------------------------------------------------
// Real daily revenue trend, derived from recorded POS orders, bookings and invoices.
//  - POS orders count on the day they were rung (suite payments rung through the POS are
//    skipped because the booking total already covers them).
//  - Non-cancelled bookings are recognised evenly across their service dates, and only for
//    days up to today (revenue not yet earned is left out).
//  - Fully paid invoice "Extra Service" lines count on the invoice date.
// Series: Suites = Accommodation bookings. F&B = all POS orders + Meals/Cafe/Restaurant/Boma
// bookings. Events = Conferencing/Weddings/Parties/Photo Shoot/Pool/Mini Island bookings + extras.
// ---------------------------------------------------------------------------
const FB_BOOKING_TYPES = ['Meals', 'Cafe', 'Restaurant', 'Boma'];

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function daysBetween(start: string, end: string): string[] {
  const out: string[] = [];
  const s = new Date(`${start}T00:00:00Z`);
  const e = new Date(`${end}T00:00:00Z`);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return out;
  for (let d = s; d <= e; d = new Date(d.getTime() + 86400000)) out.push(isoDay(d));
  return out;
}

export function computeRevenueTrend(
  orders: POSOrder[],
  bookings: GuestBooking[],
  invoices: BillingInvoice[],
  today: string = isoDay(new Date())
): RevenueTrendPoint[] {
  const byDay: Record<string, { acc: number; pos: number; events: number }> = {};
  const bucket = (day: string) => (byDay[day] = byDay[day] || { acc: 0, pos: 0, events: 0 });

  orders.forEach(o => {
    if (o.items.length > 0 && o.items.every(i => i.posItem.id.startsWith('ACC-'))) return;
    const day = o.timestamp.slice(0, 10);
    if (day > today) return;
    bucket(day).pos += o.totalPriceUSD;
  });

  bookings.forEach(b => {
    if (b.status === 'Cancelled') return;
    const isStay = b.bookingType === 'Accommodation';
    // A stay is charged per night (checkout day excluded); other services span start..end inclusive
    const lastDay = isStay && b.endDate > b.startDate
      ? isoDay(new Date(new Date(`${b.endDate}T00:00:00Z`).getTime() - 86400000))
      : b.endDate;
    const days = daysBetween(b.startDate, lastDay >= b.startDate ? lastDay : b.startDate);
    if (days.length === 0) return;
    // Split in whole cents (leftover cents go to the first days) so the days add up exactly
    const totalCents = Math.round(b.totalPriceUSD * 100);
    const baseCents = Math.floor(totalCents / days.length);
    const extraCents = totalCents - baseCents * days.length;
    const key = isStay ? 'acc' : FB_BOOKING_TYPES.includes(b.bookingType) ? 'pos' : 'events';
    days.forEach((day, idx) => {
      if (day > today) return;
      bucket(day)[key] += (baseCents + (idx < extraCents ? 1 : 0)) / 100;
    });
  });

  invoices.forEach(inv => {
    if (inv.paymentStatus !== 'Fully Paid') return;
    const day = inv.timestamp.slice(0, 10);
    if (day > today) return;
    const extras = inv.items.filter(it => it.source === 'Extra Service').reduce((s, it) => s + it.amountUSD, 0);
    if (extras > 0) bucket(day).events += extras;
  });

  const activeDays = Object.keys(byDay).sort();
  if (activeDays.length === 0) return [];

  // Continuous daily series from the first to the latest day with revenue (max one year back)
  const last = activeDays[activeDays.length - 1];
  const yearBack = isoDay(new Date(new Date(`${last}T00:00:00Z`).getTime() - 364 * 86400000));
  const first = activeDays[0] < yearBack ? yearBack : activeDays[0];
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return daysBetween(first, last).map(date => {
    const v = byDay[date] || { acc: 0, pos: 0, events: 0 };
    return {
      date,
      accommodationRevUSD: r2(v.acc),
      posRevUSD: r2(v.pos),
      eventsRevUSD: r2(v.events),
      totalRevUSD: r2(v.acc + v.pos + v.events)
    };
  });
}
