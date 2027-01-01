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
export const qrDataUrl = (url: string, width = 220, level: 'L' | 'M' = 'M') => QRCode.toDataURL(url, { margin: 1, width, errorCorrectionLevel: level });

// The approved requisition as a document. The approvals, the payment and the acquittal share one compact block (about a
// quarter of the page): the three signatures side by side, each with a small QR, and the payment details underneath.
export async function buildRequisitionPdf(r: Requisition, company: CompanySettings, origin: string): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const left = 15, right = 195, width = right - left, bottom = 282;
  const ink: [number, number, number] = [15, 23, 42], muted: [number, number, number] = [100, 116, 139], rule: [number, number, number] = [203, 213, 225], tint: [number, number, number] = [241, 245, 249];
  let y = 16;
  const text = (t: string, x: number, o: { size?: number; bold?: boolean; align?: 'left' | 'right' | 'center'; color?: [number, number, number]; yy?: number } = {}) => {
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal').setFontSize(o.size || 9).setTextColor(...(o.color || ink));
    doc.text(t, x, o.yy ?? y, { align: o.align || 'left' });
  };
  const wrap = (t: string, w: number, size = 9) => doc.setFont('helvetica', 'normal').setFontSize(size).splitTextToSize(t, w) as string[];
  const hr = (yy = y) => { doc.setDrawColor(...rule).setLineWidth(0.2).line(left, yy, right, yy); };
  const room = (need: number) => { if (y + need > bottom) { doc.addPage(); y = 16; } };

  // Header: logo and company on the left, the document's identity on the right
  const logoW = 38;
  doc.addImage(LOGO_BW, 'PNG', left, y - 4, logoW, logoW * LOGO_ASPECT, 'logo', 'FAST');
  text('REQUISITION', right, { size: 17, bold: true, align: 'right', yy: y + 2 });
  text(r.number, right, { size: 11, bold: true, align: 'right', color: muted, yy: y + 9 });
  text(`Status: ${r.status}`, right, { size: 8.5, align: 'right', yy: y + 14.5 });
  text(`Raised ${when(r.createdAt)}`, right, { size: 8.5, align: 'right', color: muted, yy: y + 19 });
  y += logoW * LOGO_ASPECT + 1;
  text(company.name, left, { size: 9.5, bold: true }); y += 4;
  for (const t of companyLines(company)) for (const part of wrap(t, 110, 8)) { text(part, left, { size: 8, color: muted }); y += 3.6; }
  y += 2; hr(); y += 6;

  // What is asked for
  text(r.title, left, { size: 13, bold: true }); y += 6.5;
  const facts: [string, string][] = [['Raised by', `${r.requestedBy.name} (${r.requestedBy.role})`], ['Department', r.department], ['Needed by', r.neededBy], ['Priority', r.priority]];
  const colW = width / 4;
  facts.forEach(([k, v], i) => {
    const x = left + i * colW;
    text(k.toUpperCase(), x, { size: 6.5, bold: true, color: muted });
    doc.setFont('helvetica', 'bold').setFontSize(9);
    const lines = wrap(v, colW - 3, 9);
    lines.slice(0, 2).forEach((l, j) => text(l, x, { size: 9, bold: true, yy: y + 4 + j * 4 }));
  });
  y += 13;
  text('REASON', left, { size: 6.5, bold: true, color: muted }); y += 4;
  for (const part of wrap(r.justification, width, 9)) { room(5); text(part, left, { size: 9 }); y += 4.3; }
  y += 3;

  // Items
  room(24);
  const qtyX = 118, costX = 156, totalX = right - 2;
  doc.setFillColor(...tint).rect(left, y - 4.2, width, 6.6, 'F');
  text('ITEM', left + 2, { size: 7, bold: true, color: muted }); text('QUANTITY', qtyX, { size: 7, bold: true, color: muted, align: 'right' });
  text('COST EACH', costX, { size: 7, bold: true, color: muted, align: 'right' }); text('TOTAL', totalX, { size: 7, bold: true, color: muted, align: 'right' });
  y += 6;
  r.items.forEach((l, i) => {
    const parts = wrap(l.description, 88, 9);
    room(parts.length * 4.3 + 3);
    if (i % 2 === 1) doc.setFillColor(248, 250, 252).rect(left, y - 3.8, width, parts.length * 4.3 + 1.6, 'F');
    text(parts[0], left + 2, { size: 9 }); text(`${l.quantity} ${l.unit}`, qtyX, { size: 9, align: 'right' });
    text(money(l.unitCostUSD), costX, { size: 9, align: 'right' }); text(money(lineTotal(l)), totalX, { size: 9, align: 'right' });
    for (const more of parts.slice(1)) { y += 4.3; text(more, left + 2, { size: 9 }); }
    y += 5.6;
  });
  hr(y - 2.4); y += 3;
  text('Total (USD)', costX, { size: 10, bold: true, align: 'right' }); text(money(r.totalUSD), totalX, { size: 10, bold: true, align: 'right' }); y += 9;

  // Approvals, payment and acquittal: one compact block
  const blockH = 66;
  room(blockH);
  text('APPROVALS, PAYMENT AND ACQUITTAL', left, { size: 8, bold: true }); 
  text('Scan a code with a phone to check the signature against the Crescent system.', right, { size: 6.5, color: muted, align: 'right' });
  y += 3;
  const gap = 4, cardW = (width - gap * 2) / 3, cardH = 32, qr = 21;
  for (let i = 0; i < STAGES.length; i++) {
    const s = STAGES[i];
    const step = decisionAt(r, s.stage);
    const x = left + i * (cardW + gap);
    doc.setDrawColor(...rule).setLineWidth(0.25).roundedRect(x, y, cardW, cardH, 1.5, 1.5);
    doc.setFillColor(...tint).roundedRect(x, y, cardW, 6, 1.5, 1.5, 'F');
    text(`${i + 1}. ${s.label}`, x + 2.5, { size: 7.5, bold: true, yy: y + 4.1 });
    if (step?.decision === 'Approved' && step.signature) {
      doc.addImage(await qrDataUrl(verifyUrl(origin, r, s.stage, step.signature), 240, 'L'), 'PNG', x + 2, y + 7.5, qr, qr);
      const tx = x + qr + 4.5, tw = cardW - qr - 6.5;
      let ty = y + 11.5;
      const line = (t: string, o: { bold?: boolean; size?: number; color?: [number, number, number] } = {}) => { for (const part of wrap(t, tw, o.size || 7.5).slice(0, 2)) { text(part, tx, { size: o.size || 7.5, bold: o.bold, color: o.color, yy: ty }); ty += 3.6; } };
      line('Approved by', { size: 6.5, color: muted }); line(step.byName, { bold: true, size: 8 }); line(step.byRole, { color: muted }); line(when(step.at), { size: 7 });
      text(`Signature ${step.signature.slice(0, 16)}`, x + 2.5, { size: 5.8, color: muted, yy: y + cardH - 1.2 });
    } else if (step?.decision === 'Not needed') {
      text('Not needed', x + 2.5, { size: 8, bold: true, yy: y + 13 });
      for (const [j, part] of wrap(step.note, cardW - 5, 7.5).slice(0, 3).entries()) text(part, x + 2.5, { size: 7.5, color: muted, yy: y + 17.5 + j * 3.6 });
    } else {
      text('Not approved', x + 2.5, { size: 8, color: muted, yy: y + 13 });
    }
  }
  y += cardH + 3;

  // Payment and acquittal, side by side under the signatures
  const halfW = (width - gap) / 2, payH = 22;
  const box = (x: number, title: string, rows: string[] | null) => {
    doc.setDrawColor(...rule).setLineWidth(0.25).roundedRect(x, y, halfW, payH, 1.5, 1.5);
    doc.setFillColor(...tint).roundedRect(x, y, halfW, 6, 1.5, 1.5, 'F');
    text(title, x + 2.5, { size: 7.5, bold: true, yy: y + 4.1 });
    if (!rows) { text(title === 'Disbursement' ? 'Not paid out yet' : 'Not acquitted yet', x + 2.5, { size: 8, color: muted, yy: y + 12 }); return; }
    let ty = y + 10;
    for (const row of rows) for (const part of wrap(row, halfW - 5, 7.5).slice(0, 2)) { if (ty < y + payH - 1) { text(part, x + 2.5, { size: 7.5, yy: ty }); ty += 3.7; } }
  };
  const d = r.disbursement, a = r.acquittal;
  box(left, 'Disbursement', d ? [`USD ${money(d.amountUSD)} by ${d.method}${d.reference ? `, ref ${d.reference}` : ''}`, `Paid ${d.date}. Recorded by ${d.byName} (${d.byRole}), ${when(d.at)}`] : null);
  box(left + halfW + gap, 'Acquittal', a ? [`USD ${money(a.spentUSD)} spent, USD ${money(a.returnedUSD)} returned${a.receipts ? `. Receipts: ${a.receipts}` : ''}`, `Recorded by ${a.byName} (${a.byRole}), ${when(a.at)}`] : null);
  y += payH;

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) { doc.setPage(p); text(`${r.number}  |  page ${p} of ${pages}`, 105, { size: 7.5, color: muted, align: 'center', yy: 290 }); }
  return doc;
}
