import { jsPDF } from 'jspdf';
import { invoiceVatRate } from './vat';
import * as XLSX from 'xlsx';
import { CompanySettings, companyLines } from './company';
import { BillingInvoice } from './types';
import { currencyRates } from './data';
import { invoiceAmounts, invoiceCurrency } from './invoiceMoney';
import { LOGO_ASPECT, LOGO_BW } from './logo';

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

const LOGO_WIDTH = 55; // mm

// One A4 tax invoice per invoice
// earlierFor: US dollars already paid toward an invoice before it was settled
export function buildInvoicePdf(invoices: BillingInvoice[], company: CompanySettings, earlierFor: (invoice: BillingInvoice) => number = () => 0): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const left = 15;
  const right = 195;
  const bottom = 280;

  invoices.forEach((inv, n) => {
    if (n > 0) doc.addPage();
    const { currency, rate } = invoiceCurrency(inv, currencyRates(company));
    const amounts = invoiceAmounts(inv, rate);
    let y = 18;
    const line = (text: string, x: number, opts: { size?: number; bold?: boolean; align?: 'left' | 'right' } = {}) => {
      doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
      doc.setFontSize(opts.size || 10);
      doc.text(text, x, y, { align: opts.align || 'left' });
    };
    const rule = () => { doc.setDrawColor(180); doc.line(left, y, right, y); };
    const room = (needed: number) => { if (y + needed > bottom) { doc.addPage(); y = 18; } };

    line('TAX INVOICE', right, { size: 16, bold: true, align: 'right' });
    doc.addImage(LOGO_BW, 'PNG', left, 10, LOGO_WIDTH, LOGO_WIDTH * LOGO_ASPECT, 'logo', 'FAST');
    y = 10 + LOGO_WIDTH * LOGO_ASPECT + 6;
    line(company.name, left, { size: 11, bold: true });
    y += 5;
    for (const text of companyLines(company)) {
      for (const part of doc.setFontSize(9).splitTextToSize(text, 105) as string[]) { line(part, left, { size: 9 }); y += 4.5; }
    }
    const afterCompany = y;
    y = 25;
    for (const text of [`Invoice No: ${inv.invoiceNumber}`, `Date: ${day(inv.timestamp)}`, `Status: ${inv.paymentStatus}`]) {
      line(text, right, { size: 9, align: 'right' });
      y += 4.5;
    }
    y = Math.max(y, afterCompany) + 3;
    rule();
    y += 6;
    line('Bill to', left, { size: 9, bold: true });
    y += 5;
    line(inv.guestName, left);
    y += 4.5;
    line(inv.guestEmail, left, { size: 9 });
    y += 8;

    const tableHeader = () => {
      line('Description', left, { size: 9, bold: true });
      line('Service', 130, { size: 9, bold: true });
      line(`Amount (${currency})`, right, { size: 9, bold: true, align: 'right' });
      y += 2;
      rule();
      y += 5;
    };
    tableHeader();
    for (const [index, item] of inv.items.entries()) {
      const parts = doc.setFontSize(9).splitTextToSize(item.description, 108) as string[];
      if (y + parts.length * 4.5 > bottom) { doc.addPage(); y = 18; tableHeader(); }
      line(item.source, 130, { size: 9 });
      line(money(amounts.lines[index]), right, { size: 9, align: 'right' });
      for (const part of parts) { line(part, left, { size: 9 }); y += 4.5; }
      y += 1.5;
    }

    room(40);
    rule();
    y += 6;
    const total = (label: string, value: string, bold = false) => {
      line(label, 130, { bold });
      line(value, right, { bold, align: 'right' });
      y += 5.5;
    };
    total('Subtotal', money(amounts.subtotal));
    if (inv.taxUSD > 0) total(`VAT (${invoiceVatRate(inv)}%)`, money(amounts.tax));
    if (inv.discountUSD > 0) total('Discount', `-${money(amounts.discount)}`);
    total(`Total (${currency})`, money(amounts.total), true);
    const earlier = Math.round(earlierFor(inv) * rate * 100) / 100;
    if (earlier > 0) {
      total('Paid earlier', `-${money(earlier)}`);
      total(inv.paymentStatus === 'Fully Paid' ? 'Received on settlement' : 'Balance due', money(amounts.total - earlier), true);
    }
    if (currency !== 'USD') {
      total('USD equivalent', money(inv.totalUSD));
      total('Rate per USD', String(Number(rate.toFixed(4))));
    }
    if (inv.paymentStatus === 'Fully Paid') {
      total('Payment method', inv.paymentMethod);
      if (inv.amountTendered !== undefined) {
        total('Amount tendered', money(inv.amountTendered));
        total('Change', money(inv.changeDue || 0));
      }
    }
  });
  return doc;
}

// An "Invoices" sheet (one row each), a "Line items" sheet and the company details
export function buildInvoiceWorkbook(invoices: BillingInvoice[], company: CompanySettings): XLSX.WorkBook {
  const book = XLSX.utils.book_new();
  const add = (name: string, rows: (string | number)[][], widths: number[]) => {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = widths.map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(book, sheet, name);
  };
  const rates = currencyRates(company);
  const billed = invoices.map(i => {
    const sale = invoiceCurrency(i, rates);
    return { ...sale, amounts: invoiceAmounts(i, sale.rate) };
  });
  add('Invoices', [
    ['Invoice No', 'Date', 'Guest', 'Email', 'Status', 'Payment Method', 'Subtotal (USD)', 'VAT Rate (%)', 'VAT (USD)', 'Discount (USD)', 'Total (USD)', 'Billing Currency', 'Rate per USD', 'Total (Billing Currency)', 'Amount Tendered', 'Change'],
    ...invoices.map((i, n) => [i.invoiceNumber, day(i.timestamp), i.guestName, i.guestEmail, i.paymentStatus, i.paymentMethod, i.subtotalUSD, invoiceVatRate(i), i.taxUSD, i.discountUSD, i.totalUSD, billed[n].currency, billed[n].rate, billed[n].amounts.total, i.amountTendered ?? '', i.changeDue ?? '']),
  ], [20, 13, 24, 28, 12, 16, 14, 11, 14, 14, 12, 16, 12, 22, 16, 10]);
  add('Line items', [
    ['Invoice No', 'Guest', 'Description', 'Service', 'Amount (USD)', 'Billing Currency', 'Amount (Billing Currency)'],
    ...invoices.flatMap((i, n) => i.items.map((it, line) => [i.invoiceNumber, i.guestName, it.description, it.source, it.amountUSD, billed[n].currency, billed[n].amounts.lines[line]])),
  ], [20, 24, 50, 18, 14, 16, 24]);
  add('Company', [
    ['Company name', company.name], ['Address', company.address], ['Contact number', company.phone], ['Email', company.email],
    ['VAT number', company.vatNumber], ['TIN number', company.tinNumber],
  ], [16, 50]);
  return book;
}
