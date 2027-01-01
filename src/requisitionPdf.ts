import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { CompanySettings, companyLines } from './company';
import { LOGO_ASPECT, LOGO_BW } from './logo';
import { Requisition, STAGES, decisionAt, lineTotal } from './requisitions';

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// The address a QR opens: the server checks the approval's signature against its own records
export const verifyUrl = (origin: string, r: Pick<Requisition, 'id'>, stage: string, signature: string) =>
  `${origin.replace(/\/+$/, '')}/verify/${encodeURIComponent(r.id)}/${stage}/${signature}`;
export const qrDataUrl = (url: string, width = 220) => QRCode.toDataURL(url, { margin: 1, width, errorCorrectionLevel: 'M' });

// The approved requisition as a document: what was asked for, and each approver's name, time and verifiable QR signature
export async function buildRequisitionPdf(r: Requisition, company: CompanySettings, origin: string): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const left = 15, right = 195, bottom = 280;
  let y = 18;
  const line = (text: string, x: number, o: { size?: number; bold?: boolean; align?: 'left' | 'right' | 'center' } = {}) => {
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal'); doc.setFontSize(o.size || 10); doc.text(text, x, y, { align: o.align || 'left' });
  };
  const block = (text: string, width: number, size = 9) => { for (const part of doc.setFontSize(size).splitTextToSize(text, width) as string[]) { line(part, left, { size }); y += 4.5; } };
  const rule = () => { doc.setDrawColor(180); doc.line(left, y, right, y); };
  const room = (need: number) => { if (y + need > bottom) { doc.addPage(); y = 18; } };

  line('REQUISITION', right, { size: 16, bold: true, align: 'right' });
  y = 25;
  for (const text of [`No: ${r.number}`, `Raised: ${when(r.createdAt)}`, `Status: ${r.status}`]) { line(text, right, { size: 9, align: 'right' }); y += 4.5; }
  const logoW = 45;
  doc.addImage(LOGO_BW, 'PNG', left, 10, logoW, logoW * LOGO_ASPECT, 'logo', 'FAST');
  y = 10 + logoW * LOGO_ASPECT + 6;
  line(company.name, left, { size: 11, bold: true }); y += 5;
  for (const text of companyLines(company)) block(text, 105);
  y += 3; rule(); y += 7;

  line(r.title, left, { size: 13, bold: true }); y += 7;
  const facts: [string, string][] = [['Raised by', `${r.requestedBy.name} (${r.requestedBy.role})`], ['Department', r.department], ['Needed by', r.neededBy], ['Priority', r.priority]];
  for (const [k, v] of facts) { line(k, left, { size: 9, bold: true }); line(v, left + 30, { size: 9 }); y += 5; }
  y += 1; line('Reason', left, { size: 9, bold: true }); y += 5; block(r.justification, 180, 9); y += 3;

  // Items
  room(30);
  const qtyX = 120, costX = 160, totalX = right;
  doc.setFillColor(241, 245, 249); doc.rect(left, y - 4.5, right - left, 7, 'F');
  line('Item', left + 2, { size: 9, bold: true }); line('Quantity', qtyX, { size: 9, bold: true, align: 'right' }); line('Cost each', costX, { size: 9, bold: true, align: 'right' }); line('Total', totalX - 2, { size: 9, bold: true, align: 'right' });
  y += 7;
  for (const l of r.items) {
    const text = doc.setFontSize(9).splitTextToSize(l.description, 85) as string[];
    room(text.length * 4.5 + 3);
    line(text[0], left + 2, { size: 9 }); line(`${l.quantity} ${l.unit}`, qtyX, { size: 9, align: 'right' }); line(money(l.unitCostUSD), costX, { size: 9, align: 'right' }); line(money(lineTotal(l)), totalX - 2, { size: 9, align: 'right' });
    for (const more of text.slice(1)) { y += 4.5; line(more, left + 2, { size: 9 }); }
    y += 6;
  }
  rule(); y += 6;
  line('Total (USD)', costX, { size: 10, bold: true, align: 'right' }); line(money(r.totalUSD), totalX - 2, { size: 10, bold: true, align: 'right' }); y += 10;

  // Approvals, each with the QR that proves it
  room(60);
  line('Approvals', left, { size: 11, bold: true }); y += 6;
  doc.setFontSize(8).setTextColor(100);
  doc.text('Scan a code with a phone to check the signature against the Crescent system. A valid code shows who approved, as what, and when.', left, y); doc.setTextColor(0); y += 7;
  const qr = 30;
  for (const s of STAGES) {
    const step = decisionAt(r, s.stage);
    room(qr + 10);
    doc.setDrawColor(200); doc.rect(left, y, right - left, qr + 4);
    line(`${STAGES.indexOf(s) + 1}. ${s.label}`, left + 3, { size: 10, bold: true });
    if (step?.decision === 'Approved' && step.signature) {
      doc.addImage(await qrDataUrl(verifyUrl(origin, r, s.stage, step.signature)), 'PNG', right - qr - 2, y + 2, qr, qr);
      let ty = y + 11;
      const row = (t: string, bold = false) => { doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(9).text(t, left + 3, ty); ty += 4.7; };
      row(`Approved by ${step.byName}`, true); row(step.byRole); row(when(step.at));
      if (step.note) for (const part of doc.splitTextToSize(`Note: ${step.note}`, right - left - qr - 10) as string[]) row(part);
      doc.setFontSize(7).setTextColor(100).text(`Signature ${step.signature}`, left + 3, y + qr + 1); doc.setTextColor(0);
    } else if (step) {
      doc.setFont('helvetica', 'normal').setFontSize(9).text(`Not needed: ${step.note}`, left + 3, y + 11);
    }
    y += qr + 8;
  }
  // Payment and accounting for it, once they have happened
  const recordBlock = (title: string, rows: string[]) => {
    room(8 + rows.length * 5);
    line(title, left, { size: 11, bold: true }); y += 6;
    for (const row of rows) for (const part of doc.setFontSize(9).splitTextToSize(row, 180) as string[]) { line(part, left, { size: 9 }); y += 4.7; }
    y += 4;
  };
  if (r.disbursement) {
    const d = r.disbursement;
    recordBlock('Disbursement', [`USD ${money(d.amountUSD)} paid to ${r.requestedBy.name} by ${d.method}${d.reference ? `, reference ${d.reference}` : ''}, on ${d.date}.`, `Recorded by ${d.byName} (${d.byRole}) on ${when(d.at)}.${d.note ? ` ${d.note}` : ''}`]);
  }
  if (r.acquittal) {
    const a = r.acquittal;
    recordBlock('Acquittal', [`USD ${money(a.spentUSD)} spent and USD ${money(a.returnedUSD)} returned.${a.receipts ? ` Receipts: ${a.receipts}.` : ''}`, `Recorded by ${a.byName} (${a.byRole}) on ${when(a.at)}.${a.note ? ` ${a.note}` : ''}`]);
  }
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) { doc.setPage(p); doc.setFontSize(8).setTextColor(120).text(`${r.number} - page ${p} of ${pages}`, 105, 290, { align: 'center' }); }
  return doc;
}
