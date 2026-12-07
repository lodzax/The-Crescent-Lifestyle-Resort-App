import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { CompanySettings, companyLines } from './company';
import { LOGO_ASPECT, LOGO_BW } from './logo';

// One description of a report, drawn as a PDF or written to a spreadsheet, so both show the same figures.

export type Cell = string | number;
export interface Column { label: string; width: number; kind?: 'money' | 'count' | 'percent' } // width is relative
export interface Series { name: string; values: number[] }
export type Block =
  | { type: 'heading'; title: string; newPage?: boolean }
  | { type: 'kpis'; items: { label: string; value: string; note?: string }[] }
  | { type: 'chart'; title: string; chart: 'stacked' | 'grouped' | 'line' | 'ranking'; labels: string[]; series: Series[] }
  | { type: 'table'; title: string; columns: Column[]; rows: Cell[][]; total?: Cell[]; sheet?: string }
  | { type: 'note'; text: string };

export interface Report {
  title: string;
  period: string;
  fileName: string; // without extension
  landscape?: boolean;
  blocks: Block[];
}

type RGB = [number, number, number];
// Categorical colours in a fixed order, checked for colour-blind separation
const SERIES_COLOURS: RGB[] = [[37, 125, 224], [244, 114, 48], [0, 184, 148], [242, 166, 0], [238, 127, 172], [0, 138, 23]];
const BRAND: RGB = [7, 52, 42];
const GOLD: RGB = [205, 185, 74];
const INK: RGB = [25, 25, 25];
const MUTED: RGB = [105, 105, 105];
const HAIRLINE: RGB = [222, 222, 222];
const TINT: RGB = [244, 246, 245];

export const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = (n: number) => Math.abs(n) >= 1000 ? `${+(n / 1000).toFixed(1)}k` : `${+n.toFixed(Math.abs(n) < 10 ? 1 : 0)}`;
const shown = (value: Cell, kind: Column['kind']) =>
  typeof value !== 'number' ? value : kind === 'money' ? money(value) : kind === 'percent' ? `${value.toFixed(1)}%` : String(value);

// Round axis steps: 1, 2, 2.5 or 5 times a power of ten
function ticks(min: number, max: number): number[] {
  const span = max - min || 1;
  const rough = span / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map(m => m * power).find(s => s >= rough)!;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v < max + step * 0.999; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

export function buildReportPdf(report: Report, company: CompanySettings): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: report.landscape ? 'landscape' : 'portrait' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const left = 14;
  const right = W - 14;
  const width = right - left;
  const bottom = H - 16;
  let y = 0;

  const text = (value: string, x: number, at: number, size = 9, opts: { bold?: boolean; colour?: RGB; align?: 'left' | 'right' | 'center' } = {}) => {
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...(opts.colour || INK));
    doc.text(value, x, at, { align: opts.align || 'left' });
  };
  const wrap = (value: string, size: number, max: number, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    return doc.splitTextToSize(value, max) as string[];
  };
  const fill = (colour: RGB, x: number, top: number, w: number, h: number) => { doc.setFillColor(...colour); doc.rect(x, top, w, h, 'F'); };
  const line = (colour: RGB, x1: number, y1: number, x2: number, y2: number, thickness = 0.2) => {
    doc.setDrawColor(...colour); doc.setLineWidth(thickness); doc.line(x1, y1, x2, y2);
  };
  const newPage = () => { doc.addPage(); y = 18; };
  const room = (needed: number) => { if (y + needed > bottom) newPage(); };

  // Letterhead: logo and company on the left, report name and period on the right
  const logoWidth = 46;
  doc.addImage(LOGO_BW, 'PNG', left, 9, logoWidth, logoWidth * LOGO_ASPECT, 'logo', 'FAST');
  let companyY = 9 + logoWidth * LOGO_ASPECT + 5;
  text(company.name, left, companyY, 10, { bold: true });
  for (const entry of companyLines(company)) {
    for (const part of wrap(entry, 8, 95)) { companyY += 3.8; text(part, left, companyY, 8, { colour: MUTED }); }
  }
  let titleY = 17;
  for (const part of wrap(report.title.toUpperCase(), 15, width - 100, true)) {
    text(part, right, titleY, 15, { bold: true, colour: BRAND, align: 'right' });
    titleY += 6.5;
  }
  text(report.period, right, titleY, 9, { align: 'right' });
  text(`Prepared ${new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, right, titleY + 4.5, 8, { colour: MUTED, align: 'right' });
  text('All amounts in US dollars', right, titleY + 8.5, 8, { colour: MUTED, align: 'right' });
  y = Math.max(companyY, titleY + 8.5) + 4;
  fill(BRAND, left, y, width, 1.1);
  fill(GOLD, left, y + 1.1, width, 0.5);
  y += 7;

  const kpis = (items: { label: string; value: string; note?: string }[]) => {
    const perRow = Math.min(items.length, report.landscape ? 5 : 4);
    const cardWidth = (width - 3 * (perRow - 1)) / perRow;
    for (let start = 0; start < items.length; start += perRow) {
      room(22);
      items.slice(start, start + perRow).forEach((item, i) => {
        const x = left + i * (cardWidth + 3);
        fill(TINT, x, y, cardWidth, 19);
        fill(BRAND, x, y, 0.9, 19);
        text(item.label, x + 3.5, y + 5, 7.5, { colour: MUTED });
        let size = 13;
        while (size > 8 && wrap(item.value, size, cardWidth - 6, true).length > 1) size -= 0.5;
        text(item.value, x + 3.5, y + 11.5, size, { bold: true });
        if (item.note) text(wrap(item.note, 7, cardWidth - 6)[0], x + 3.5, y + 16, 7, { colour: MUTED });
      });
      y += 22;
    }
    y += 2;
  };

  // Horizontal bars, one per name, with the value written at the end
  const ranking = (title: string, labels: string[], values: number[]) => {
    room(14 + Math.min(labels.length, 5) * 6);
    text(title, left, y + 3, 10, { bold: true });
    y += 8;
    const max = Math.max(...values, 0) || 1;
    const labelWidth = 44;
    labels.forEach((label, i) => {
      room(6);
      text(wrap(label, 8, labelWidth - 2)[0], left, y + 3, 8);
      const length = Math.max(0, values[i] / max) * (width - labelWidth - 28);
      if (length > 0) fill(SERIES_COLOURS[0], left + labelWidth, y, Math.max(length, 0.4), 4);
      text(money(values[i]), left + labelWidth + length + 2, y + 3.1, 7.5, { colour: MUTED });
      y += 6;
    });
    y += 4;
  };

  const chart = (block: Extract<Block, { type: 'chart' }>) => {
    const { title, labels, series } = block;
    if (!labels.length || series.every(s => s.values.every(v => v === 0))) return;
    if (block.chart === 'ranking') return ranking(title, labels, series[0].values);
    const height = 52;
    room(height + 22);
    text(title, left, y + 3, 10, { bold: true });
    y += 7;
    if (series.length > 1) {
      let x = left;
      series.forEach((s, i) => {
        fill(SERIES_COLOURS[i % SERIES_COLOURS.length], x, y - 1.6, 2.6, 2.6);
        text(s.name, x + 4, y + 0.8, 7.5);
        x += 8 + doc.getTextWidth(s.name);
      });
      y += 5;
    }
    const stacked = block.chart === 'stacked';
    const totals = labels.map((_, i) => series.reduce((sum, s) => sum + Math.max(0, s.values[i]), 0));
    const all = series.flatMap(s => s.values);
    const axis = ticks(Math.min(0, ...all), stacked ? Math.max(...totals) : Math.max(0, ...all));
    const low = axis[0];
    const high = axis[axis.length - 1];
    const plotLeft = left + 13;
    const plotWidth = right - plotLeft;
    const top = y + 2;
    const at = (v: number) => top + height - ((v - low) / (high - low)) * height;
    for (const tick of axis) {
      line(tick === 0 ? MUTED : HAIRLINE, plotLeft, at(tick), right, at(tick));
      text(compact(tick), plotLeft - 2, at(tick) + 1, 7, { colour: MUTED, align: 'right' });
    }
    const slot = plotWidth / labels.length;
    const centre = (i: number) => plotLeft + slot * i + slot / 2;
    if (block.chart === 'line') {
      series.forEach((s, n) => {
        const colour = SERIES_COLOURS[n % SERIES_COLOURS.length];
        for (let i = 1; i < s.values.length; i++) line(colour, centre(i - 1), at(s.values[i - 1]), centre(i), at(s.values[i]), 0.6);
        if (s.values.length <= 40) { doc.setFillColor(...colour); s.values.forEach((v, i) => doc.circle(centre(i), at(v), 0.8, 'F')); }
      });
    } else if (stacked) {
      const bar = Math.min(slot * 0.7, 12);
      labels.forEach((_, i) => {
        let base = 0;
        series.forEach((s, n) => {
          const value = Math.max(0, s.values[i]);
          if (!value) return;
          const from = at(base);
          const to = at(base + value);
          fill(SERIES_COLOURS[n % SERIES_COLOURS.length], centre(i) - bar / 2, to, bar, Math.max(from - to - (base ? 0.35 : 0), 0.2));
          base += value;
        });
      });
    } else {
      const bar = Math.min((slot * 0.8) / series.length, 8);
      labels.forEach((_, i) => series.forEach((s, n) => {
        const value = s.values[i];
        if (!value) return;
        const x = centre(i) - (bar * series.length) / 2 + bar * n;
        fill(SERIES_COLOURS[n % SERIES_COLOURS.length], x, Math.min(at(value), at(0)), Math.max(bar - 0.35, 0.3), Math.abs(at(value) - at(0)));
      }));
    }
    // Only as many date labels as fit without touching
    const every = Math.max(1, Math.ceil(labels.length / Math.floor(plotWidth / 15)));
    labels.forEach((label, i) => { if (i % every === 0) text(label, centre(i), top + height + 4.5, 7, { colour: MUTED, align: 'center' }); });
    y = top + height + 12;
  };

  const table = (block: Extract<Block, { type: 'table' }>) => {
    const { title, columns, rows, total } = block;
    const weight = columns.reduce((s, c) => s + c.width, 0);
    const widths = columns.map(c => (c.width / weight) * width);
    const cellsOf = (row: Cell[], bold: boolean) => row.map((cell, i) => wrap(shown(cell, columns[i].kind), 8, widths[i] - 3, bold));
    const draw = (cells: string[][], bold: boolean, colour: RGB, background?: RGB) => {
      const height = Math.max(...cells.map(c => c.length)) * 3.6 + 2.2;
      if (background) fill(background, left, y, width, height);
      let x = left;
      cells.forEach((parts, i) => {
        const numeric = !!columns[i].kind;
        parts.forEach((part, n) => text(part, numeric ? x + widths[i] - 1.5 : x + 1.5, y + 4 + n * 3.6, 8, { bold, colour, align: numeric ? 'right' : 'left' }));
        x += widths[i];
      });
      y += height;
    };
    const header = () => draw(cellsOf(columns.map(c => c.label), true), true, [255, 255, 255], BRAND);
    room(28);
    text(title, left, y + 3, 10, { bold: true });
    y += 6;
    header();
    if (!rows.length) { text('Nothing recorded for this period.', left + 1.5, y + 5, 8, { colour: MUTED }); y += 8; }
    rows.forEach((row, i) => {
      const cells = cellsOf(row, false);
      if (y + Math.max(...cells.map(c => c.length)) * 3.6 + 2.2 > bottom) { newPage(); header(); }
      draw(cells, false, INK, i % 2 ? TINT : undefined);
    });
    if (total && rows.length) {
      room(8);
      line(BRAND, left, y, right, y, 0.4);
      draw(cellsOf(total, true), true, INK);
    }
    y += 7;
  };

  for (const block of report.blocks) {
    if (block.type === 'heading') {
      if (block.newPage && y > 60) newPage(); else room(40);
      fill(TINT, left, y, width, 8);
      fill(GOLD, left, y, 1.2, 8);
      text(block.title, left + 4, y + 5.5, 11, { bold: true, colour: BRAND });
      y += 12;
    } else if (block.type === 'kpis') kpis(block.items);
    else if (block.type === 'chart') chart(block);
    else if (block.type === 'table') table(block);
    else {
      for (const part of wrap(block.text, 8, width)) { room(4); text(part, left, y + 3, 8, { colour: MUTED }); y += 3.8; }
      y += 4;
    }
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    line(HAIRLINE, left, H - 11, right, H - 11);
    text(`${company.name} · ${report.title}`, left, H - 7, 7.5, { colour: MUTED });
    text(`Page ${page} of ${pages}`, right, H - 7, 7.5, { colour: MUTED, align: 'right' });
  }
  return doc;
}

// A summary sheet followed by one sheet per table
export function buildReportWorkbook(report: Report, company: CompanySettings): XLSX.WorkBook {
  const book = XLSX.utils.book_new();
  const used = new Set<string>();
  const add = (name: string, rows: Cell[][], widths: number[]) => {
    const base = name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || 'Sheet';
    let unique = base;
    for (let n = 2; used.has(unique.toLowerCase()); n++) unique = `${base.slice(0, 28)} ${n}`;
    used.add(unique.toLowerCase());
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = widths.map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(book, sheet, unique);
  };
  const summary: Cell[][] = [['Company', company.name], ['Report', report.title], ['Period', report.period], ['Amounts', 'US dollars']];
  for (const block of report.blocks) {
    if (block.type === 'kpis') summary.push([], ...block.items.map(i => [i.label, i.value]));
    if (block.type === 'note') summary.push([], ['Note', block.text]);
  }
  add('Summary', summary, [28, 60]);
  for (const block of report.blocks) {
    if (block.type !== 'table') continue;
    add(block.sheet || block.title, [block.columns.map(c => c.label), ...block.rows, ...(block.total ? [block.total] : [])],
      block.columns.map(c => Math.max(12, c.width * 1.4)));
  }
  return book;
}

export const downloadReportPdf = (report: Report, company: CompanySettings) => buildReportPdf(report, company).save(`${report.fileName}.pdf`);
export const downloadReportXlsx = (report: Report, company: CompanySettings) => XLSX.writeFile(buildReportWorkbook(report, company), `${report.fileName}.xlsx`);
