import { jsPDF } from 'jspdf';
import { CompanySettings, companyLines } from './company';
import { LOGO_ASPECT, LOGO_BW } from './logo';
import { cents, isWeighed, lineAmount, saleOf, ticketTotal } from './saleMoney';
import { POSOrder } from './types';
import { vatIncluded } from './vat';

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const LOGO_WIDTH = 55; // mm

// What a POS sale's tax invoice says, shared by the on-screen preview and the PDF
export function posInvoice(order: POSOrder, vatRate: number) {
  const { currency, rate } = saleOf(order);
  const total = ticketTotal(order.items, rate);
  const vat = cents(vatIncluded(total, vatRate));

  const totals: { label: string; value: string; bold?: boolean }[] = [];
  const add = (label: string, value: string, bold = false) => totals.push({ label, value, bold });
  if (vatRate > 0) {
    add('Subtotal', money(total - vat));
    add(`VAT (${vatRate}%)`, money(vat));
  }
  add(`Total (${currency})`, money(total), true);
  if (currency !== 'USD') {
    add('USD equivalent', money(order.totalPriceUSD));
    add('Rate per USD', String(Number(rate.toFixed(4))));
  }
  if (!order.guestBookingId && !order.customerAccountId && order.paymentMethod) add('Payment method', order.paymentMethod);
  if (order.amountTendered !== undefined) {
    add('Amount tendered', money(order.amountTendered));
    add('Change', money(order.changeDue || 0));
  }

  return {
    number: order.orderNumber.replace('ORD-', 'INV-'),
    date: when(order.timestamp),
    status: order.guestBookingId ? 'Charged to room - unpaid' : order.customerAccountId ? `Charged to account ${order.customerAccountName || ''} - unpaid`.replace('  ', ' ') : 'Paid in full',
    customer: order.customerName || 'Walk-In Customer',
    tableOrRoom: order.tableOrRoom,
    vehicleReg: order.vehicleReg,
    currency,
    lines: order.items.map(item => {
      const amount = lineAmount(item.posItem.priceUSD, item.quantity, rate);
      return {
        description: item.posItem.name,
        notes: item.notes,
        quantity: item.quantity,
        weighed: isWeighed(item),
        unit: money(lineAmount(item.posItem.priceUSD, 1, rate)),
        vat: money(cents(vatIncluded(amount, vatRate))),
        amount: money(amount),
      };
    }),
    totals,
  };
}

// The A4 tax invoice for a POS sale, laid out like the billing invoices and quotations
export function buildPosInvoicePdf(order: POSOrder, vatRate: number, company: CompanySettings): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const left = 15;
  const right = 195;
  const bottom = 280;
  const invoice = posInvoice(order, vatRate);
  const showVat = vatRate > 0;
  const qtyX = showVat ? 100 : 125;
  const unitX = showVat ? 135 : 160;
  let y = 18;
  const line = (text: string, x: number, opts: { size?: number; bold?: boolean; align?: 'left' | 'right' | 'center' } = {}) => {
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(opts.size || 10);
    doc.text(text, x, y, { align: opts.align || 'left' });
  };
  const wrap = (text: string, width: number, size = 9) => doc.setFontSize(size).splitTextToSize(text, width) as string[];
  const block = (text: string, width: number, size = 9) => {
    for (const part of wrap(text, width, size)) { line(part, left, { size }); y += 4.5; }
  };
  const rule = () => { doc.setDrawColor(180); doc.line(left, y, right, y); };

  line('TAX INVOICE', right, { size: 16, bold: true, align: 'right' });
  y = 25;
  for (const text of [`Invoice No: ${invoice.number}`, `Date: ${invoice.date}`, `Status: ${invoice.status}`]) {
    line(text, right, { size: 9, align: 'right' });
    y += 4.5;
  }
  doc.addImage(LOGO_BW, 'PNG', left, 10, LOGO_WIDTH, LOGO_WIDTH * LOGO_ASPECT, 'logo', 'FAST');
  y = 10 + LOGO_WIDTH * LOGO_ASPECT + 6;
  line(company.name, left, { size: 11, bold: true });
  y += 5;
  for (const text of companyLines(company)) block(text, 105);
  y += 3;
  rule();
  y += 6;
  line('Bill to', left, { size: 9, bold: true });
  y += 5;
  block(invoice.customer, 180, 10);
  if (invoice.tableOrRoom) block(`Table / room: ${invoice.tableOrRoom}`, 180);
  if (invoice.vehicleReg) block(`Vehicle reg: ${invoice.vehicleReg}`, 180);
  y += 4;

  const header = () => {
    line('Description', left, { size: 9, bold: true });
    line('Qty', qtyX, { size: 9, bold: true, align: 'right' });
    line(`Unit price (${invoice.currency})`, unitX, { size: 9, bold: true, align: 'right' });
    if (showVat) line(`VAT (${vatRate}%)`, 163, { size: 9, bold: true, align: 'right' });
    line(`Amount (${invoice.currency})`, right, { size: 9, bold: true, align: 'right' });
    y += 2;
    rule();
    y += 5;
  };
  header();
  for (const item of invoice.lines) {
    const width = qtyX - left - 12;
    const parts = [...wrap(item.description, width), ...(item.notes ? wrap(`[${item.notes}]`, width) : [])];
    if (y + parts.length * 4.5 > bottom) { doc.addPage(); y = 18; header(); }
    line(item.weighed ? `${item.quantity} kg` : String(item.quantity), qtyX, { size: 9, align: 'right' });
    line(item.unit, unitX, { size: 9, align: 'right' });
    if (showVat) line(item.vat, 163, { size: 9, align: 'right' });
    line(item.amount, right, { size: 9, align: 'right' });
    for (const part of parts) { line(part, left, { size: 9 }); y += 4.5; }
    y += 1.5;
  }

  // Totals and the closing line stay together
  if (y + 6 + invoice.totals.length * 5.5 + 12 > bottom) { doc.addPage(); y = 18; }
  rule();
  y += 6;
  for (const { label, value, bold } of invoice.totals) {
    line(label, 130, { bold });
    line(value, right, { bold, align: 'right' });
    y += 5.5;
  }
  y += 8;
  line(`Thank you for patronizing ${company.name}.`, (left + right) / 2, { size: 9, align: 'center' });
  return doc;
}
