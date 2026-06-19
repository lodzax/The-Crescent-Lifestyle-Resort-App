import { GuestBooking, BillingInvoice, RevenueTrendPoint, StaffSchedule } from './types';

// Convert Array of Objects to Excel-compatible CSV string
export function exportToCSV(data: any[], filename: string) {
  if (data.length === 0) return;
  
  const headers = Object.keys(data[0]);
  const rows = data.map(item => {
    return headers.map(header => {
      let val = item[header];
      if (typeof val === 'object') {
        val = JSON.stringify(val).replace(/"/g, '""');
      } else if (typeof val === 'string') {
        val = val.replace(/"/g, '""');
      }
      return `"${val}"`;
    }).join(',');
  });
  
  const csvContent = "data:text/csv;charset=utf-8," 
    + [headers.join(','), ...rows].join('\n');
  
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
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
    id: `NOT-${Math.floor(1000 + Math.random() * 9000)}`,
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
    id: `NOT-${Math.floor(1000 + Math.random() * 9000)}`,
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
