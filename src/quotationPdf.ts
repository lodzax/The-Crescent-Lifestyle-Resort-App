import { jsPDF } from 'jspdf';
import { CompanySettings, companyLines } from './company';
import { Quotation } from './types';
import { quotationAmounts } from './quotationMoney';
import { LOGO_ASPECT, LOGO_BW } from './logo';

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const LOGO_WIDTH = 55; // mm

export function buildQuotationPdf(quote: Quotation, company: CompanySettings): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const left = 15;
  const right = 195;
  const bottom = 280;
  const currency = quote.currencySelected;
  const amounts = quotationAmounts(quote);
  let y = 18;
  const line = (text: string, x: number, opts: { size?: number; bold?: boolean; align?: 'left' | 'right' } = {}) => {
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(opts.size || 10);
    doc.text(text, x, y, { align: opts.align || 'left' });
  };
  const wrap = (text: string, width: number) => doc.setFontSize(9).splitTextToSize(text, width) as string[];
  const rule = () => { doc.setDrawColor(180); doc.line(left, y, right, y); };
  const room = (needed: number) => { if (y + needed > bottom) { doc.addPage(); y = 18; } };

  line('QUOTATION', right, { size: 16, bold: true, align: 'right' });
  y = 25;
  for (const text of [`Quotation No: ${quote.quoteNumber}`, `Date: ${day(quote.timestamp)}`, `Valid until: ${day(quote.validUntil)}`]) {
    line(text, right, { size: 9, align: 'right' });
    y += 4.5;
  }
  doc.addImage(LOGO_BW, 'PNG', left, 10, LOGO_WIDTH, LOGO_WIDTH * LOGO_ASPECT, 'logo', 'FAST');
  y = 10 + LOGO_WIDTH * LOGO_ASPECT + 6;
  line(company.name, left, { size: 11, bold: true });
  y += 5;
  for (const text of companyLines(company)) {
    for (const part of wrap(text, 105)) { line(part, left, { size: 9 }); y += 4.5; }
  }
  y += 3;
  rule();
  y += 6;
  line('Quotation for', left, { size: 9, bold: true });
  y += 5;
  line(quote.customerName, left);
  y += 4.5;
  for (const text of [quote.customerEmail, quote.customerPhone].filter(Boolean)) { line(text, left, { size: 9 }); y += 4.5; }
  y += 4;

  const header = () => {
    line('Description', left, { size: 9, bold: true });
    line('Qty', 125, { size: 9, bold: true, align: 'right' });
    line(`Unit price (${currency})`, 160, { size: 9, bold: true, align: 'right' });
    line(`Amount (${currency})`, right, { size: 9, bold: true, align: 'right' });
    y += 2;
    rule();
    y += 5;
  };
  header();
  quote.items.forEach((item, i) => {
    const parts = wrap(item.description, 95);
    if (y + parts.length * 4.5 > bottom) { doc.addPage(); y = 18; header(); }
    line(String(item.quantity), 125, { size: 9, align: 'right' });
    line(money(amounts.lines[i].unit), 160, { size: 9, align: 'right' });
    line(money(amounts.lines[i].amount), right, { size: 9, align: 'right' });
    for (const part of parts) { line(part, left, { size: 9 }); y += 4.5; }
    y += 1.5;
  });

  room(30);
  rule();
  y += 6;
  const total = (label: string, value: string, bold = false) => {
    line(label, 130, { bold });
    line(value, right, { bold, align: 'right' });
    y += 5.5;
  };
  if (quote.vatRate > 0) {
    total('Excluding VAT', money(amounts.subtotal));
    total(`VAT (${quote.vatRate}%)`, money(amounts.tax));
  }
  total(`Total (${currency})`, money(amounts.total), true);
  if (currency !== 'USD') {
    total('USD equivalent', money(quote.totalUSD));
    total('Rate per USD', String(Number(quote.exchangeRate.toFixed(4))));
  }

  if (quote.notes) {
    y += 4;
    room(10);
    line('Notes', left, { size: 9, bold: true });
    y += 5;
    for (const part of quote.notes.split('\n').flatMap(t => wrap(t, 180))) { room(4.5); line(part, left, { size: 9 }); y += 4.5; }
  }
  y += 6;
  room(5);
  line(`This is a quotation, not an invoice. Prices are valid until ${day(quote.validUntil)}.`, left, { size: 9 });
  return doc;
}
