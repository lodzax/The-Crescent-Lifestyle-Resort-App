// Receipt layout and printing for 80mm thermal printers (POS-80C and compatible).
// The paper is 80mm wide and the print head covers 72mm of it, so everything sits in a centred 72mm column.
export const RECEIPT_CSS = `
.rcpt { width: 72mm; box-sizing: border-box; margin: 0 auto; padding: 2mm 1mm; background: #fff; color: #000;
  font: 12px/1.35 Arial, Helvetica, sans-serif; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.rcpt p { margin: 0; }
.rcpt .logo { display: block; width: 52mm; height: 28.4mm; margin: 0 auto 1.5mm; }
.rcpt .center { text-align: center; }
.rcpt .name { font-size: 18px; font-weight: 700; line-height: 1.2; text-transform: uppercase; }
.rcpt .title { font-size: 13px; font-weight: 700; letter-spacing: .06em; }
.rcpt .rule { border-top: 1px dashed #000; margin: 2mm 0; }
.rcpt .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 2mm; }
.rcpt .row > :last-child { text-align: right; }
.rcpt .row > .amount { white-space: nowrap; }
.rcpt .item { margin-bottom: 1.2mm; break-inside: avoid; }
.rcpt .bold { font-weight: 700; }
.rcpt .total { font-size: 17px; font-weight: 700; border-top: 2px solid #000; border-bottom: 2px solid #000; padding: 1mm 0; margin: 1mm 0; }
.rcpt .small { font-size: 11px; }
`;

const PX_PER_MM = 96 / 25.4;
const FRAME_ID = 'receipt-print-frame';

// A complete page holding just the receipt, sized to its length so no blank paper is fed
export function receiptDocument(receiptHtml: string, heightMm: number): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Receipt</title><style>
@page { size: 80mm ${heightMm}mm; margin: 0; }
html, body { margin: 0; padding: 0; width: 80mm; background: #fff; }
${RECEIPT_CSS}</style></head><body>${receiptHtml}</body></html>`;
}

// Prints only the receipt, not the screen around it
export async function printReceipt(receipt: HTMLElement) {
  document.getElementById(FRAME_ID)?.remove();
  const frame = document.createElement('iframe');
  frame.id = FRAME_ID;
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:80mm;height:200mm;border:0';
  document.body.appendChild(frame);

  const doc = frame.contentDocument!;
  const write = (heightMm: number) => { doc.open(); doc.write(receiptDocument(receipt.outerHTML, heightMm)); doc.close(); };
  write(297);
  const printed = doc.querySelector<HTMLElement>('.rcpt')!;
  // A page shorter than it is wide would be treated as landscape, so never go below 81mm
  write(Math.max(81, Math.ceil(printed.offsetHeight / PX_PER_MM) + 4));
  await Promise.all(Array.from(doc.images, image => image.decode().catch(() => undefined))); // or the logo can print blank
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
}
