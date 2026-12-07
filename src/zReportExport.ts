import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { CompanySettings, companyLines } from './company';
import { PosSession } from './types';
import { cashInUSD, cashResult } from './zReport';
import { LOGO_ASPECT, LOGO_BW } from './logo';

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// The report as titled tables, so the PDF and the spreadsheet always show the same figures
export function zReportSections(session: PosSession) {
  const r = session.report!;
  const t = r.totals;
  return {
    details: [
      ['Z-Report No', r.zNumber], ['Terminal', session.terminal],
      ['Opened', `${when(session.openedAt)} by ${session.openedBy}`], ['Closed', `${when(r.closedAt)} by ${r.closedBy}`],
      ['Cash result', cashResult(r)],
    ] as string[][],
    sales: [
      ['Receipts', t.receipts], ['Gross sales (USD)', t.grossUSD], [`Voids (${t.voidCount}) (USD)`, 0 - t.voidsUSD],
      [`Returns (${t.returnCount}) (USD)`, 0 - t.returnsUSD], ['Net sales (USD)', t.netUSD], ['VAT included in net sales (USD)', t.vatUSD],
    ] as (string | number)[][],
    cash: [
      ['Currency', 'Opening cash', 'Cash sales', 'Cash refunds', 'Expected', 'Counted', 'Difference'],
      ...r.cash.map(c => [c.currency, c.openingFloat, c.sales, 0 - c.refunds, c.expected, c.counted, c.difference]),
      ['Total in USD', '', '', '', cashInUSD(r, 'expected'), cashInUSD(r, 'counted'), cashInUSD(r, 'difference')],
    ] as (string | number)[][],
    payments: [
      ['Payment', 'Currency', 'Receipts', 'Amount', 'Amount (USD)'],
      ...r.payments.map(p => [p.method, p.currency, p.count, p.amount, p.amountUSD]),
    ] as (string | number)[][],
    items: [['Item', 'Quantity', 'Amount (USD)'], ...r.items.map(i => [i.name, i.quantity, i.amountUSD])] as (string | number)[][],
    transactions: [
      ['Time', 'Receipt', 'Type', 'Payment', 'By', 'Currency', 'Amount'],
      ...r.transactions.map(x => [when(x.at), x.receipt, x.type, x.method, x.by, x.currency, x.amount]),
    ] as (string | number)[][],
  };
}

export function buildZReportPdf(session: PosSession, company: CompanySettings): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const left = 15;
  const right = 195;
  const bottom = 282;
  const s = zReportSections(session);
  let y = 18;
  const text = (value: string, x: number, size = 9, bold = false, align: 'left' | 'right' = 'left') => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.text(value, x, y, { align });
  };
  const rule = () => { doc.setDrawColor(180); doc.line(left, y, right, y); };
  const room = (needed: number) => { if (y + needed > bottom) { doc.addPage(); y = 18; } };

  text('Z-REPORT', right, 16, true, 'right');
  y = 25;
  for (const [label, value] of s.details) { text(`${label}: ${value}`, right, 9, false, 'right'); y += 4.5; }
  const afterDetails = y;
  doc.addImage(LOGO_BW, 'PNG', left, 10, 50, 50 * LOGO_ASPECT, 'logo', 'FAST');
  y = 10 + 50 * LOGO_ASPECT + 6;
  text(company.name, left, 11, true);
  y += 5;
  for (const line of companyLines(company)) {
    for (const part of doc.setFontSize(9).splitTextToSize(line, 90) as string[]) { text(part, left); y += 4.5; }
  }
  y = Math.max(y, afterDetails) + 4;

  // Columns share the page width; text columns are left aligned and amounts right aligned
  const table = (title: string, rows: (string | number)[][], widths: number[], header = true) => {
    room(18);
    text(title, left, 10, true);
    y += 2;
    rule();
    y += 5;
    const numeric = widths.map((_, i) => rows.slice(header ? 1 : 0).some(row => typeof row[i] === 'number'));
    const draw = (row: (string | number)[], bold: boolean) => {
      const cells = row.map((cell, i) => doc.setFontSize(8.5).splitTextToSize(typeof cell === 'number' && !/^(Receipts|Quantity)$/.test(String(header ? rows[0][i] : row[0])) ? money(cell) : String(cell), widths[i] - 2) as string[]);
      const height = Math.max(...cells.map(c => c.length)) * 4;
      room(height);
      const top = y;
      let x = left;
      cells.forEach((parts, i) => {
        y = top;
        for (const part of parts) { text(part, numeric[i] ? x + widths[i] : x, 8.5, bold, numeric[i] ? 'right' : 'left'); y += 4; }
        x += widths[i];
      });
      y = top + height + 0.8;
    };
    if (rows.length === (header ? 1 : 0)) { text('None', left); y += 5; }
    else rows.forEach((row, i) => draw(row, header && i === 0));
    y += 4;
  };

  table('Sales summary', s.sales, [130, 50], false);
  table('Cash count', s.cash, [30, 25, 25, 25, 25, 25, 25]);
  table('Payments', s.payments, [60, 30, 25, 32, 33]);
  table('Items sold', s.items, [120, 25, 35]);
  table('Transactions', s.transactions, [34, 36, 16, 25, 30, 17, 22]);
  if (session.report!.notes) {
    room(12);
    text('Notes', left, 10, true);
    y += 5;
    for (const part of doc.setFontSize(9).splitTextToSize(session.report!.notes, 180) as string[]) { room(4.5); text(part, left); y += 4.5; }
  }
  return doc;
}

export function buildZReportWorkbook(session: PosSession, company: CompanySettings): XLSX.WorkBook {
  const s = zReportSections(session);
  const book = XLSX.utils.book_new();
  const add = (name: string, rows: (string | number)[][], widths: number[]) => {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = widths.map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(book, sheet, name);
  };
  add('Summary', [['Company', company.name], ...s.details, [], ...s.sales, ['Notes', session.report!.notes]], [34, 48]);
  add('Cash count', s.cash, [14, 14, 14, 14, 14, 14, 14]);
  add('Payments', s.payments, [18, 12, 10, 14, 14]);
  add('Items', s.items, [44, 12, 14]);
  add('Transactions', s.transactions, [20, 22, 10, 16, 22, 10, 14]);
  return book;
}

export const downloadZReportPdf = (session: PosSession, company: CompanySettings) =>
  buildZReportPdf(session, company).save(`${session.report!.zNumber}.pdf`);
export const downloadZReportXlsx = (session: PosSession, company: CompanySettings) =>
  XLSX.writeFile(buildZReportWorkbook(session, company), `${session.report!.zNumber}.xlsx`);
