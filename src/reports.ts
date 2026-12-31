import { AccountPayment, BillingInvoice, GoodsReceipt, GuestBooking, InventoryItem, POSOrder, PosSession, Quotation, StaffSchedule, StockIssue } from './types';
import { ISSUE_DESTINATIONS, issueFigures, usedQuantity } from './stockIssues';
import { Block, Cell, Column, Report, Series, money } from './reportPdf';
import { cashEntries, daysBetween, revenueEntries, SERVICES } from './revenue';
import { localDay, netOrders, saleAmounts, saleState, terminalOf, TERMINALS } from './sales';
import { cents } from './saleMoney';
import { cashInUSD, cashResult } from './zReport';
import { isExpired } from './quotationMoney';
import { paidEarlier } from './folio';

export interface ReportData {
  orders: POSOrder[]; // as recorded, including voids and returns
  bookings: GuestBooking[];
  invoices: BillingInvoice[];
  inventory: InventoryItem[];
  goodsReceived: GoodsReceipt[];
  accountPayments?: AccountPayment[]; // money received on customer accounts
  sessions: PosSession[];
  quotations: Quotation[];
  staff: StaffSchedule[];
  stockIssues?: StockIssue[]; // issues of stock to the Kitchen and Cafe Bar
}

export interface Period { from: string; to: string } // yyyy-mm-dd, '' for open ended

// ---------- helpers ----------

const usd = (n: number) => `$${money(n)}`;
const sum = <T,>(list: T[], pick: (x: T) => number) => cents(list.reduce((s: number, x: T) => s + pick(x), 0));
const share = (part: number, whole: number) => whole ? (part / whole) * 100 : 0;
const day = (d: string) => d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });
const inside = (date: string, p: Period) => (!p.from || date >= p.from) && (!p.to || date <= p.to);
const today = () => localDay(new Date().toISOString());

export const periodLabel = (p: Period) =>
  !p.from && !p.to ? 'All records' : p.from === p.to ? day(p.from) : `${p.from ? day(p.from) : 'Start'} to ${p.to ? day(p.to) : day(today())}`;

const stamp = (title: string, p: Period) =>
  `${title.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')}_${p.from || p.to ? `${p.from || 'start'}_${p.to || today()}` : today()}`;

const report = (title: string, p: Period, blocks: Block[], landscape = false): Report =>
  ({ title, period: periodLabel(p), fileName: stamp(title, p), blocks, landscape });

function group<T>(list: T[], key: (x: T) => string): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const item of list) {
    const k = key(item);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(item);
  }
  return [...map.entries()];
}

// Days for up to a month, then weeks, then months, so charts and tables stay readable
interface Bucket { label: string; long: string; has: (date: string) => boolean }
function buckets(p: Period, dates: string[]): { unit: 'day' | 'week' | 'month'; list: Bucket[] } {
  const sorted = [...dates].sort();
  const from = p.from || sorted[0] || today();
  const to = p.to || (sorted.length && sorted[sorted.length - 1] > today() ? sorted[sorted.length - 1] : today());
  const days = daysBetween(from, to < from ? from : to);
  const range = (chunk: string[], label: string, long: string): Bucket => ({ label, long, has: d => d >= chunk[0] && d <= chunk[chunk.length - 1] });
  if (days.length <= 31) return { unit: 'day', list: days.map(d => range([d], shortDay(d), day(d))) };
  if (days.length <= 182) {
    const list: Bucket[] = [];
    for (let i = 0; i < days.length; i += 7) {
      const chunk = days.slice(i, i + 7);
      list.push(range(chunk, shortDay(chunk[0]), `${shortDay(chunk[0])} to ${day(chunk[chunk.length - 1])}`));
    }
    return { unit: 'week', list };
  }
  return {
    unit: 'month',
    list: group(days, d => d.slice(0, 7)).map(([, chunk]) => {
      const label = new Date(`${chunk[0]}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
      return range(chunk, label, label);
    }),
  };
}
const PER = { day: 'Daily', week: 'Weekly', month: 'Monthly' };

const totalsIn = <T extends { date: string; amount: number }>(list: Bucket[], entries: T[]) => list.map(b => sum(entries.filter(e => b.has(e.date)), e => e.amount));

// The five largest, with the rest folded into "Other", for charts
function largest(entries: { date: string; amount: number; name: string }[], list: Bucket[]): Series[] {
  const ranked = group(entries, e => e.name).sort((a, b) => sum(b[1], e => e.amount) - sum(a[1], e => e.amount));
  const kept = ranked.length > 6 ? ranked.slice(0, 5) : ranked;
  const series = kept.map(([name, own]) => ({ name, values: totalsIn(list, own) }));
  if (ranked.length > kept.length) series.push({ name: 'Other', values: totalsIn(list, ranked.slice(5).flatMap(r => r[1])) });
  return series;
}

// The same number of days immediately before the period, for comparison
function previousPeriod(p: Period): Period | null {
  if (!p.from) return null;
  const length = daysBetween(p.from, p.to || today()).length;
  const shift = (n: number) => new Date(Date.parse(`${p.from}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  return length ? { from: shift(length), to: shift(1) } : null;
}
const change = (now: number, before: number) => before ? `${now >= before ? '+' : ''}${(((now - before) / before) * 100).toFixed(1)}% on previous period` : 'No earlier figures to compare';

const col = (label: string, width: number, kind?: Column['kind']): Column => ({ label, width, kind });

const itemLines = (orders: POSOrder[]): Cell[][] =>
  group(orders.flatMap(o => o.items), i => i.posItem.name)
    .map(([name, lines]) => [name, lines.reduce((s, l) => s + l.quantity, 0), sum(lines, l => l.posItem.priceUSD * l.quantity)])
    .sort((a, b) => (b[2] as number) - (a[2] as number));

const itemsTable = (title: string, orders: POSOrder[], limit?: number, sheet?: string): Block => {
  const rows = itemLines(orders);
  const kept = limit ? rows.slice(0, limit) : rows;
  return { type: 'table', title, sheet, columns: [col('Item', 60), col('Quantity', 14, 'count'), col('Amount', 18, 'money')], rows: kept };
};

// ---------- revenue ----------

function revenueInPeriod(data: ReportData, p: Period) {
  return revenueEntries(netOrders(data.orders), data.bookings, data.invoices).filter(e => inside(e.date, p));
}

export function dailyRevenueReport(data: ReportData, p: Period): Report {
  const all = revenueEntries(netOrders(data.orders), data.bookings, data.invoices);
  const entries = all.filter(e => inside(e.date, p));
  const dates = entries.map(e => e.date).sort();
  const days = daysBetween(p.from || dates[0] || today(), p.to || today());
  const rows = days.map(d => {
    const own = entries.filter(e => e.date === d);
    return { d, acc: sum(own.filter(e => e.segment === 'acc'), e => e.amount), pos: sum(own.filter(e => e.segment === 'pos'), e => e.amount), events: sum(own.filter(e => e.segment === 'events'), e => e.amount), total: sum(own, e => e.amount) };
  });
  const total = sum(entries, e => e.amount);
  const previous = previousPeriod(p);
  const best = rows.reduce((a, b) => (b.total > a.total ? b : a), { d: '', total: 0 } as { d: string; total: number });
  const segments = [
    { name: 'Suites', key: 'acc' as const }, { name: 'Food and beverage', key: 'pos' as const }, { name: 'Events and venues', key: 'events' as const },
  ];
  const { unit, list } = buckets(p, dates);
  return report('Daily Revenue Trend Design Analysis Report', p, [
    { type: 'kpis', items: [
      { label: 'Total revenue', value: usd(total), note: previous ? change(total, sum(all.filter(e => inside(e.date, previous)), e => e.amount)) : undefined },
      { label: 'Average per day', value: usd(days.length ? total / days.length : 0), note: `over ${days.length} day(s)` },
      { label: 'Best day', value: usd(best.total), note: best.d ? day(best.d) : 'No revenue yet' },
      { label: 'Days with revenue', value: `${rows.filter(r => r.total > 0).length} of ${days.length}` },
    ] },
    { type: 'chart', chart: 'stacked', title: `${PER[unit]} revenue by segment`, labels: list.map(b => b.label),
      series: segments.map(s => ({ name: s.name, values: totalsIn(list, entries.filter(e => e.segment === s.key)) })) },
    { type: 'chart', chart: 'line', title: `${PER[unit]} total revenue trend`, labels: list.map(b => b.label), series: [{ name: 'Total', values: totalsIn(list, entries) }] },
    { type: 'table', title: 'Segment mix', columns: [col('Segment', 60), col('Revenue', 25, 'money'), col('Share', 15, 'percent')],
      rows: segments.map(s => { const amount = sum(entries.filter(e => e.segment === s.key), e => e.amount); return [s.name, amount, share(amount, total)]; }),
      total: ['Total', total, total ? 100 : 0] },
    { type: 'table', title: 'Day by day', columns: [col('Date', 24), col('Suites', 18, 'money'), col('Food and beverage', 22, 'money'), col('Events and venues', 22, 'money'), col('Total', 18, 'money')],
      rows: rows.map(r => [day(r.d), r.acc, r.pos, r.events, r.total]),
      total: ['Total', sum(rows, r => r.acc), sum(rows, r => r.pos), sum(rows, r => r.events), total] },
    { type: 'note', text: 'Revenue is counted when earned: POS sales on the day rung (voids and returns removed); bookings spread across their service dates up to today, cancelled bookings excluded; paid extra services on the invoice date. Food and beverage includes all POS sales and Meals, Cafe, Restaurant and Boma bookings.' },
  ]);
}

export function consolidatedReport(data: ReportData, p: Period): Report {
  const revenue = revenueInPeriod(data, p);
  const cash = cashEntries(data.orders, data.bookings, data.invoices, data.goodsReceived, data.accountPayments || []).filter(e => inside(e.date, p));
  const inflows = cash.filter(e => e.direction === 'in');
  const outflows = cash.filter(e => e.direction === 'out');
  const totalRevenue = sum(revenue, e => e.amount);
  const totalIn = sum(inflows, e => e.amount);
  const totalOut = sum(outflows, e => e.amount);
  const { unit, list } = buckets(p, [...revenue, ...cash].map(e => e.date));
  const inBy = totalsIn(list, inflows);
  const outBy = totalsIn(list, outflows);
  const net = list.map((_, i) => cents(inBy[i] - outBy[i]));
  const running = net.map((_, i) => cents(net.slice(0, i + 1).reduce((s, n) => s + n, 0)));

  const services = SERVICES.filter(s => revenue.some(e => e.service === s))
    .map(name => ({ name, own: revenue.filter(e => e.service === name) }))
    .sort((a, b) => sum(b.own, e => e.amount) - sum(a.own, e => e.amount));
  // A table holds eight columns comfortably, so longer service lists are split
  const serviceTables: Block[] = [];
  for (let start = 0; start < services.length; start += 6) {
    const part = services.slice(start, start + 6);
    serviceTables.push({
      type: 'table', title: `${PER[unit]} revenue by service${services.length > 6 ? ` (${start / 6 + 1} of ${Math.ceil(services.length / 6)})` : ''}`,
      sheet: `Services over time ${start / 6 + 1}`,
      columns: [col('Period', 20), ...part.map(s => col(s.name, 20, 'money'))],
      rows: list.map(b => [b.long, ...part.map(s => sum(s.own.filter(e => b.has(e.date)), e => e.amount))]),
      total: ['Total', ...part.map(s => sum(s.own, e => e.amount))],
    });
  }
  const categories = group(cash, e => `${e.direction}|${e.category}`).sort((a, b) => a[0].localeCompare(b[0]));

  return report('Consolidated Revenue Analysis', p, [
    { type: 'kpis', items: [
      { label: 'Revenue earned', value: usd(totalRevenue) },
      { label: 'Cash received', value: usd(totalIn) },
      { label: 'Cash paid out', value: usd(totalOut) },
      { label: 'Net cash flow', value: totalIn >= totalOut ? usd(totalIn - totalOut) : `-${usd(totalOut - totalIn)}` },
    ] },
    { type: 'heading', title: 'Cash flow trends' },
    { type: 'chart', chart: 'grouped', title: `${PER[unit]} cash received and paid out`, labels: list.map(b => b.label), series: [{ name: 'Received', values: inBy }, { name: 'Paid out', values: outBy }] },
    { type: 'chart', chart: 'line', title: 'Running net cash flow', labels: list.map(b => b.label), series: [{ name: 'Net', values: running }] },
    { type: 'table', title: 'Where cash came from and went', columns: [col('Category', 40), col('Direction', 20), col('Amount', 22, 'money')],
      rows: categories.map(([key, own]) => [key.split('|')[1], key.startsWith('in') ? 'Received' : 'Paid out', sum(own, e => e.amount)]) },
    { type: 'table', title: 'Cash received by payment method', columns: [col('Payment method', 50), col('Amount', 22, 'money'), col('Share', 14, 'percent')],
      rows: group(inflows, e => e.method).map(([method, own]) => [method, sum(own, e => e.amount), share(sum(own, e => e.amount), totalIn)]),
      total: ['Total', totalIn, totalIn ? 100 : 0] },
    { type: 'table', title: `${PER[unit]} cash flow`, sheet: 'Cash flow', columns: [col('Period', 30), col('Received', 18, 'money'), col('Paid out', 18, 'money'), col('Net', 18, 'money'), col('Running net', 18, 'money')],
      rows: list.map((b, i) => [b.long, inBy[i], outBy[i], net[i], running[i]]),
      total: ['Total', totalIn, totalOut, cents(totalIn - totalOut), running[running.length - 1] || 0] },
    { type: 'heading', title: 'Revenue by service over time', newPage: true },
    { type: 'chart', chart: 'stacked', title: `${PER[unit]} revenue by service`, labels: list.map(b => b.label), series: largest(revenue.map(e => ({ ...e, name: e.service })), list) },
    { type: 'chart', chart: 'ranking', title: 'Revenue by service', labels: services.map(s => s.name), series: [{ name: 'Revenue', values: services.map(s => sum(s.own, e => e.amount)) }] },
    { type: 'table', title: 'Service totals', columns: [col('Service', 30), col('POS sales', 20, 'money'), col('Bookings and extras', 22, 'money'), col('Total', 20, 'money'), col('Share', 12, 'percent')],
      rows: services.map(s => {
        const total = sum(s.own, e => e.amount);
        return [s.name, sum(s.own.filter(e => e.source === 'POS'), e => e.amount), sum(s.own.filter(e => e.source !== 'POS'), e => e.amount), total, share(total, totalRevenue)];
      }),
      total: ['Total', sum(revenue.filter(e => e.source === 'POS'), e => e.amount), sum(revenue.filter(e => e.source !== 'POS'), e => e.amount), totalRevenue, totalRevenue ? 100 : 0] },
    ...serviceTables,
    { type: 'note', text: 'Revenue is money earned; cash flow is money received and paid out, so the two differ. Cash received is till sales, folio payments, settled invoices and payments on customer accounts. Room charges count when the folio is paid, and sales charged to a customer account when the customer pays. Cash paid out is till refunds and the cost of stock received, taken on the delivery date. Wages and other expenses are not recorded in this system and are not included. Folio payments taken before version 1.5.0 carry no date and are not shown.' },
  ]);
}

// ---------- departments and points of sale ----------

export function departmentReport(data: ReportData, p: Period, focus: string): Report {
  const revenue = revenueInPeriod(data, p);
  const sold = netOrders(data.orders).filter(o => inside(localDay(o.timestamp), p));
  const total = sum(revenue, e => e.amount);
  const names = focus === 'All' ? SERVICES : [focus];
  const departments = names.map(name => {
    const own = revenue.filter(e => e.service === name);
    const bookings = data.bookings.filter(b => b.bookingType === name && b.status !== 'Cancelled' && (!p.to || b.startDate <= p.to) && (!p.from || b.endDate >= p.from));
    const orders = sold.filter(o => o.department === name && revenueEntries([o], [], [], '9999-12-31').length > 0);
    return { name, own, bookings, orders, total: sum(own, e => e.amount) };
  });
  const active = departments.filter(d => d.total || d.bookings.length || d.orders.length).sort((a, b) => b.total - a.total);
  const { unit, list } = buckets(p, revenue.map(e => e.date));
  const quiet = departments.filter(d => !active.includes(d)).map(d => d.name);

  const detail = active.flatMap((d, i): Block[] => {
    const pos = sum(d.own.filter(e => e.source === 'POS'), e => e.amount);
    return [
      { type: 'heading', title: d.name, newPage: focus === 'All' && i === 0 },
      { type: 'kpis', items: [
        { label: 'Revenue', value: usd(d.total), note: focus === 'All' ? `${share(d.total, total).toFixed(1)}% of all revenue` : undefined },
        { label: 'POS sales', value: usd(pos), note: `${d.orders.length} receipt(s)` },
        { label: 'Bookings and extras', value: usd(d.total - pos), note: `${d.bookings.length} booking(s)` },
        { label: 'Average receipt', value: usd(d.orders.length ? pos / d.orders.length : 0) },
      ] },
      { type: 'chart', chart: 'stacked', title: `${d.name}: ${PER[unit].toLowerCase()} revenue`, labels: list.map(b => b.label), series: [{ name: 'Revenue', values: totalsIn(list, d.own) }] },
      ...(d.orders.length ? [itemsTable(`${d.name}: top selling items`, d.orders, focus === 'All' ? 8 : undefined, `${d.name} items`)] : []),
      ...(d.bookings.length ? [{
        type: 'table' as const, title: `${d.name}: bookings`, sheet: `${d.name} bookings`,
        columns: [col('Guest', 30), col('Details', 32), col('Dates', 30), col('Status', 16), col('Value', 18, 'money')],
        rows: d.bookings.map(b => [b.guestName, b.details, `${shortDay(b.startDate)} to ${shortDay(b.endDate)}`, b.status, b.totalPriceUSD]),
      }] : []),
    ];
  });

  return report(focus === 'All' ? 'Department Analytics' : `${focus} Department Analytics`, p, [
    ...(focus === 'All' ? [
      { type: 'chart' as const, chart: 'ranking' as const, title: 'Revenue by department', labels: active.map(d => d.name), series: [{ name: 'Revenue', values: active.map(d => d.total) }] },
      { type: 'table' as const, title: 'Department summary', columns: [col('Department', 30), col('Receipts', 14, 'count'), col('Bookings', 14, 'count'), col('Revenue', 22, 'money'), col('Share', 12, 'percent')],
        rows: active.map(d => [d.name, d.orders.length, d.bookings.length, d.total, share(d.total, total)]),
        total: ['Total', active.reduce((s, d) => s + d.orders.length, 0), active.reduce((s, d) => s + d.bookings.length, 0), total, total ? 100 : 0] },
      ...(quiet.length ? [{ type: 'note' as const, text: `No activity in this period: ${quiet.join(', ')}.` }] : []),
    ] : []),
    ...(active.length ? detail : [{ type: 'note' as const, text: 'No activity recorded for this period.' }]),
  ]);
}

function posFigures(orders: POSOrder[]) {
  const live = orders.filter(o => !o.voided);
  return {
    receipts: live.length,
    gross: sum(orders, o => o.totalPriceUSD),
    voids: sum(orders.filter(o => o.voided), o => o.totalPriceUSD),
    returns: sum(live, o => saleAmounts(o).returnedUSD),
    net: sum(orders, o => saleAmounts(o).netUSD),
  };
}

const paymentOf = (o: POSOrder) => o.guestBookingId ? 'Room charge' : o.customerAccountId ? 'Customer account' : o.paymentMethod || 'Not recorded';

const paymentsTable = (title: string, orders: POSOrder[], sheet?: string): Block => {
  const live = orders.filter(o => !o.voided);
  const net = sum(live, o => saleAmounts(o).netUSD);
  return {
    type: 'table', title, sheet, columns: [col('Payment', 40), col('Receipts', 16, 'count'), col('Net sales', 22, 'money'), col('Share', 14, 'percent')],
    rows: group(live, paymentOf).map(([method, own]) => {
      const amount = sum(own, o => saleAmounts(o).netUSD);
      return [method, own.length, amount, share(amount, net)];
    }),
  };
};

const terminalTable = (orders: POSOrder[], names: string[]): Block => {
  const all = posFigures(orders);
  return {
    type: 'table', title: 'By point of sale', sheet: 'Terminals',
    columns: [col('Point of sale', 32), col('Receipts', 14, 'count'), col('Gross', 18, 'money'), col('Voids', 16, 'money'), col('Returns', 16, 'money'), col('Net', 18, 'money'), col('Share', 12, 'percent')],
    rows: names.map(name => {
      const f = posFigures(orders.filter(o => terminalOf(o) === name));
      return [name, f.receipts, f.gross, f.voids, f.returns, f.net, share(f.net, all.net)];
    }),
    total: ['Total', all.receipts, all.gross, all.voids, all.returns, all.net, all.net ? 100 : 0],
  };
};

const netEntries = (orders: POSOrder[]) => orders.map(o => ({ date: localDay(o.timestamp), amount: saleAmounts(o).netUSD }));

export function posReport(data: ReportData, p: Period, focus: string): Report {
  const orders = data.orders.filter(o => inside(localDay(o.timestamp), p) && (focus === 'All' || terminalOf(o) === focus));
  const names = focus === 'All' ? TERMINALS : [focus];
  const netOf = (name: string) => posFigures(orders.filter(o => terminalOf(o) === name)).net;
  const active = names.filter(n => orders.some(o => terminalOf(o) === n)).sort((a, b) => netOf(b) - netOf(a));
  const all = posFigures(orders);
  const { unit, list } = buckets(p, netEntries(orders).map(e => e.date));
  const quiet = names.filter(n => !active.includes(n));

  const detail = active.flatMap((name, i): Block[] => {
    const own = orders.filter(o => terminalOf(o) === name);
    const f = posFigures(own);
    const byCashier = group(own.filter(o => !o.voided), o => o.soldBy || 'Not recorded');
    return [
      { type: 'heading', title: name, newPage: focus === 'All' && i === 0 },
      { type: 'kpis', items: [
        { label: 'Net sales', value: usd(f.net), note: focus === 'All' ? `${share(f.net, all.net).toFixed(1)}% of all terminals` : undefined },
        { label: 'Receipts', value: String(f.receipts) },
        { label: 'Average receipt', value: usd(f.receipts ? f.net / f.receipts : 0) },
        { label: 'Voids and returns', value: usd(f.voids + f.returns) },
      ] },
      { type: 'chart', chart: 'stacked', title: `${name}: ${PER[unit].toLowerCase()} net sales`, labels: list.map(b => b.label), series: [{ name: 'Net sales', values: totalsIn(list, netEntries(own)) }] },
      ...(netOrders(own).length ? [
        paymentsTable(`${name}: payments`, own, `${name} payments`),
        itemsTable(`${name}: top selling items`, netOrders(own), focus === 'All' ? 8 : undefined, `${name} items`),
        { type: 'table' as const, title: `${name}: cashiers`, sheet: `${name} cashiers`, columns: [col('Cashier', 50), col('Receipts', 16, 'count'), col('Net sales', 22, 'money')],
          rows: byCashier.map(([cashier, list2]) => [cashier, list2.length, sum(list2, o => saleAmounts(o).netUSD)]) },
      ] : [{ type: 'note' as const, text: 'Every sale in this period was voided or returned.' }]),
    ];
  });

  return report(focus === 'All' ? 'Point of Sale Analytics' : `${focus} Point of Sale Analytics`, p, [
    ...(focus === 'All' ? [
      { type: 'chart' as const, chart: 'ranking' as const, title: 'Net sales by point of sale', labels: active, series: [{ name: 'Net sales', values: active.map(netOf) }] },
      terminalTable(orders, active),
      ...(quiet.length ? [{ type: 'note' as const, text: `No sales in this period: ${quiet.join(', ')}.` }] : []),
    ] : []),
    ...(active.length ? detail : [{ type: 'note' as const, text: 'No sales recorded for this period.' }]),
  ]);
}

// The sales listed on screen (or all sales in a period): used by the Sales page and Reports
export function salesReport(orders: POSOrder[], p: Period, filtersNote = ''): Report {
  const sorted = [...orders].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const f = posFigures(sorted);
  const { unit, list } = buckets(p, netEntries(sorted).map(e => e.date));
  return report('Sales Report', p, [
    ...(filtersNote ? [{ type: 'note' as const, text: `Filtered to: ${filtersNote}` }] : []),
    { type: 'kpis', items: [
      { label: 'Gross sales', value: usd(f.gross), note: `${sorted.length} receipt(s)` },
      { label: 'Voided', value: usd(f.voids) },
      { label: 'Returns', value: usd(f.returns) },
      { label: 'Net sales', value: usd(f.net), note: 'after returns and voids' },
    ] },
    { type: 'chart', chart: 'stacked', title: `${PER[unit]} net sales`, labels: list.map(b => b.label), series: [{ name: 'Net sales', values: totalsIn(list, netEntries(sorted)) }] },
    terminalTable(sorted, TERMINALS.filter(n => sorted.some(o => terminalOf(o) === n))),
    paymentsTable('By payment', sorted),
    itemsTable('Items sold', netOrders(sorted)),
    { type: 'table', title: 'Sales', columns: [col('Date and time', 26), col('Receipt', 28), col('Point of sale', 22), col('Cashier', 24), col('Payment', 18), col('Status', 17), col('Currency', 13), col('Net amount', 18, 'money'), col('Net USD', 18, 'money')],
      rows: sorted.map(o => {
        const a = saleAmounts(o);
        return [new Date(o.timestamp).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
          o.orderNumber, terminalOf(o), o.soldBy || '', paymentOf(o), saleState(o), a.currency, a.net, a.netUSD];
      }),
      total: ['Total', '', '', '', '', '', '', '', f.net] },
  ], true);
}

// ---------- registers ----------

export function billingReport(data: ReportData, p: Period): Report {
  const list = data.invoices.filter(i => inside(localDay(i.timestamp), p)).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const paid = sum(list.filter(i => i.paymentStatus === 'Fully Paid'), i => i.totalUSD);
  const total = sum(list, i => i.totalUSD);
  const outstanding = sum(list.filter(i => i.paymentStatus !== 'Fully Paid'), i => i.totalUSD - paidEarlier(i, data.bookings, data.invoices));
  return report('Billing and Invoices Report', p, [
    { type: 'kpis', items: [
      { label: 'Invoiced', value: usd(total), note: `${list.length} invoice(s)` },
      { label: 'Paid', value: usd(paid) },
      { label: 'Outstanding', value: usd(outstanding), note: 'unpaid invoices, less payments already received' },
    ] },
    { type: 'table', title: 'Invoices', columns: [col('Invoice', 34), col('Date', 22), col('Guest', 32), col('Status', 18), col('Payment', 20), col('Total', 18, 'money')],
      rows: list.map(i => [i.invoiceNumber, day(localDay(i.timestamp)), i.guestName, i.paymentStatus, i.paymentStatus === 'Fully Paid' ? i.paymentMethod : '', i.totalUSD]),
      total: ['Total', '', '', '', '', total] },
  ], true);
}

export function bookingsReport(data: ReportData, p: Period): Report {
  const list = data.bookings.filter(b => (!p.to || b.startDate <= p.to) && (!p.from || b.endDate >= p.from)).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const live = list.filter(b => b.status !== 'Cancelled');
  const value = sum(live, b => b.totalPriceUSD);
  return report('Bookings Report', p, [
    { type: 'kpis', items: [
      { label: 'Bookings', value: String(live.length), note: `${list.length - live.length} cancelled` },
      { label: 'Value', value: usd(value) },
      { label: 'Paid toward rates', value: usd(sum(live, b => b.payoutAmount || 0)) },
      { label: 'Rate balance', value: usd(value - sum(live, b => b.payoutAmount || 0)) },
    ] },
    { type: 'table', title: 'By service', columns: [col('Service', 50), col('Bookings', 18, 'count'), col('Value', 24, 'money')],
      rows: group(live, b => b.bookingType).map(([name, own]) => [name, own.length, sum(own, b => b.totalPriceUSD)]), total: ['Total', live.length, value] },
    { type: 'table', title: 'Bookings', columns: [col('Guest', 32), col('Service', 24), col('Details', 36), col('From', 22), col('To', 22), col('Status', 18), col('Value', 18, 'money'), col('Paid', 18, 'money')],
      rows: list.map(b => [b.guestName, b.bookingType, b.details, day(b.startDate), day(b.endDate), b.status, b.totalPriceUSD, b.payoutAmount || 0]) },
  ], true);
}

// Stock is as it stands now; the sold column covers the period
export function inventoryReport(data: ReportData, p: Period): Report {
  const sold = netOrders(data.orders).filter(o => inside(localDay(o.timestamp), p)).flatMap(o => o.items);
  const list = [...data.inventory].sort((a, b) => a.department.localeCompare(b.department) || a.name.localeCompare(b.name));
  const value = sum(list, i => i.stock * i.unitCostUSD);
  const low = list.filter(i => i.stock <= i.minStockLevel);
  const byDepartment = group(list, i => i.department).map(([name, own]) => ({ name, value: sum(own, i => i.stock * i.unitCostUSD) })).filter(d => d.value > 0).sort((a, b) => b.value - a.value);
  return report('Inventory and Stock Report', p, [
    { type: 'kpis', items: [
      { label: 'Stock items', value: String(list.length) },
      { label: 'Stock value now', value: usd(value) },
      { label: 'At or below minimum', value: String(low.length) },
    ] },
    { type: 'chart', chart: 'ranking', title: 'Stock value by department', labels: byDepartment.map(d => d.name), series: [{ name: 'Value', values: byDepartment.map(d => d.value) }] },
    { type: 'table', title: 'Stock', columns: [col('Item', 38), col('Code', 22), col('Department', 28), col('In stock', 14, 'count'), col('Unit', 14), col('Minimum', 14, 'count'), col('Sold in period', 16, 'count'), col('Unit cost', 16, 'money'), col('Value', 18, 'money'), col('Level', 12)],
      rows: list.map(i => [i.name, i.sku, i.department, i.stock, i.unit, i.minStockLevel,
        sold.filter(l => l.posItem.stockId === i.id).reduce((s, l) => s + l.quantity, 0), i.unitCostUSD, cents(i.stock * i.unitCostUSD), i.stock <= i.minStockLevel ? 'Low' : 'OK']),
      total: ['Total', '', '', '', '', '', '', '', value, ''] },
  ], true);
}

export function goodsReceivedReport(data: ReportData, p: Period): Report {
  const list = data.goodsReceived.filter(g => inside(g.receivedDate, p)).sort((a, b) => b.receivedDate.localeCompare(a.receivedDate));
  const total = sum(list, g => g.totalCostUSD);
  return report('Goods Received Report', p, [
    { type: 'kpis', items: [{ label: 'Deliveries', value: String(list.length) }, { label: 'Cost received', value: usd(total) }] },
    { type: 'table', title: 'By supplier', columns: [col('Supplier', 50), col('Deliveries', 18, 'count'), col('Cost', 22, 'money')],
      rows: group(list, g => g.supplier).map(([name, own]) => [name, own.length, sum(own, g => g.totalCostUSD)]), total: ['Total', list.length, total] },
    { type: 'table', title: 'Items received', columns: [col('Date', 22), col('GRN', 24), col('Supplier', 30), col('Item', 36), col('Quantity', 16, 'count'), col('Unit cost', 16, 'money'), col('Cost', 18, 'money')],
      rows: list.flatMap(g => g.items.map(i => [day(g.receivedDate), g.grnNumber, g.supplier, i.name, i.quantity, i.unitCostUSD, i.totalCostUSD ?? cents(i.quantity * i.unitCostUSD)])),
      total: ['Total', '', '', '', '', '', total] },
  ], true);
}

// ---------- stock issuing ----------

const issuesIn = (data: ReportData, p: Period, destination: string) =>
  (data.stockIssues || []).filter(i => inside(i.date, p) && (destination === 'All' || i.destination === destination)).sort((a, b) => b.date.localeCompare(a.date) || b.issueNumber.localeCompare(a.issueNumber));

export function stockIssuingReport(data: ReportData, p: Period, focus: string): Report {
  const list = issuesIn(data, p, focus);
  const figures = list.map(i => ({ i, f: issueFigures(i) }));
  const closed = figures.filter(x => x.i.status === 'Closed');
  const issued = sum(figures, x => x.f.issuedUSD);
  const wasted = sum(closed, x => x.f.wastedUSD);
  const closedIssued = sum(closed, x => x.f.issuedUSD);
  const destinations = (focus === 'All' ? ISSUE_DESTINATIONS : [focus]) as string[];
  return report(`Stock Issuing Report${focus === 'All' ? '' : `: ${focus}`}`, p, [
    { type: 'kpis', items: [
      { label: 'Issues', value: String(list.length), note: `${list.filter(i => i.status === 'Open').length} still open` },
      { label: 'Cost issued', value: usd(issued) },
      { label: 'Used (closed issues)', value: usd(sum(closed, x => x.f.usedUSD)) },
      { label: 'Wasted (closed issues)', value: usd(wasted), note: closedIssued ? `${share(wasted, closedIssued).toFixed(1)}% of what was issued` : undefined },
    ] },
    { type: 'table', title: 'By destination', columns: [col('Destination', 30), col('Issues', 12, 'count'), col('Open', 12, 'count'), col('Issued', 20, 'money'), col('Returned', 20, 'money'), col('Wasted', 20, 'money'), col('Used', 20, 'money')],
      rows: destinations.map(d => {
        const own = figures.filter(x => x.i.destination === d);
        const done = own.filter(x => x.i.status === 'Closed');
        return [d, own.length, own.filter(x => x.i.status === 'Open').length, sum(own, x => x.f.issuedUSD), sum(done, x => x.f.returnedUSD), sum(done, x => x.f.wastedUSD), sum(done, x => x.f.usedUSD)];
      }),
      total: ['Total', list.length, list.filter(i => i.status === 'Open').length, issued, sum(closed, x => x.f.returnedUSD), wasted, sum(closed, x => x.f.usedUSD)] },
    { type: 'table', title: 'Issues', sheet: 'Issues', columns: [col('Date', 20), col('Issue', 24), col('To', 18), col('For', 28), col('Collected by', 28), col('Issued by', 28), col('Status', 14), col('Cost issued', 20, 'money'), col('Wasted', 18, 'money')],
      rows: figures.map(({ i, f }) => [day(i.date), i.issueNumber, i.destination, i.purpose, i.collectedBy, i.issuedBy, i.status, f.issuedUSD, i.status === 'Closed' ? f.wastedUSD : 0]),
      total: ['Total', '', '', '', '', '', '', issued, wasted] },
    { type: 'table', title: 'Items issued', sheet: 'Items', columns: [col('Date', 20), col('Issue', 24), col('To', 18), col('Item', 38), col('Issued', 14, 'count'), col('Returned', 14, 'count'), col('Wasted', 14, 'count'), col('Used', 14, 'count'), col('Unit', 12), col('Unit cost', 16, 'money'), col('Cost issued', 18, 'money')],
      rows: list.flatMap(i => i.items.map(l => [day(i.date), i.issueNumber, i.destination, l.name, l.quantity, i.status === 'Closed' ? l.returned : '', i.status === 'Closed' ? l.wasted : '', i.status === 'Closed' ? usedQuantity(l) : '', l.unit, l.unitCostUSD, cents(l.quantity * l.unitCostUSD)])),
      total: ['Total', '', '', '', '', '', '', '', '', '', issued] },
    { type: 'note', text: 'Used and wasted are known once an issue is closed. Open issues count as issued only.' },
  ], true);
}

export function stockUsageReport(data: ReportData, p: Period, focus: string): Report {
  const list = issuesIn(data, p, focus);
  const closed = list.filter(i => i.status === 'Closed');
  const lines = closed.flatMap(i => i.items.map(l => ({ ...l, date: i.date, destination: i.destination })));
  const byItem = group(lines, l => l.inventoryId).map(([, own]) => {
    const first = own[0];
    const qty = (f: (l: typeof first) => number) => Math.round(own.reduce((s, l) => s + f(l), 0) * 10) / 10;
    const issued = qty(l => l.quantity), wasted = qty(l => l.wasted);
    return {
      name: first.name, sku: first.sku, unit: first.unit, issued, returned: qty(l => l.returned), wasted, used: qty(l => usedQuantity(l)),
      wastePct: share(wasted, issued), usedUSD: sum(own, l => usedQuantity(l) * l.unitCostUSD), wastedUSD: sum(own, l => l.wasted * l.unitCostUSD),
    };
  }).sort((a, b) => b.wastedUSD - a.wastedUSD || b.usedUSD - a.usedUSD);
  const usedUSD = sum(byItem, i => i.usedUSD);
  const wastedUSD = sum(byItem, i => i.wastedUSD);
  const wasteful = byItem.filter(i => i.wastedUSD > 0).slice(0, 8);
  const { list: bucketList } = buckets(p, closed.map(i => i.date));
  const per = (pick: (i: StockIssue) => number) => bucketList.map(b => sum(closed.filter(i => b.has(i.date)), pick));
  return report(`Stock Usage and Wastage Report${focus === 'All' ? '' : `: ${focus}`}`, p, [
    { type: 'kpis', items: [
      { label: 'Closed issues', value: String(closed.length), note: `${list.length - closed.length} still open, not counted` },
      { label: 'Cost used', value: usd(usedUSD) },
      { label: 'Cost wasted', value: usd(wastedUSD), note: usedUSD + wastedUSD ? `${share(wastedUSD, usedUSD + wastedUSD).toFixed(1)}% of what was used or wasted` : undefined },
    ] },
    ...(wasteful.length ? [{ type: 'chart' as const, chart: 'ranking' as const, title: 'Cost wasted by item', labels: wasteful.map(i => i.name), series: [{ name: 'Wasted', values: wasteful.map(i => i.wastedUSD) }] }] : []),
    ...(closed.length ? [{ type: 'chart' as const, chart: 'grouped' as const, title: 'Cost used and wasted over time', labels: bucketList.map(b => b.label), series: [
      { name: 'Used', values: per(i => issueFigures(i).usedUSD) }, { name: 'Wasted', values: per(i => issueFigures(i).wastedUSD) }] }] : []),
    { type: 'table', title: 'By item', sheet: 'By item', columns: [col('Item', 38), col('Code', 22), col('Unit', 12), col('Issued', 14, 'count'), col('Returned', 14, 'count'), col('Wasted', 14, 'count'), col('Used', 14, 'count'), col('Wasted %', 14, 'percent'), col('Cost used', 18, 'money'), col('Cost wasted', 18, 'money')],
      rows: byItem.map(i => [i.name, i.sku, i.unit, i.issued, i.returned, i.wasted, i.used, i.wastePct, i.usedUSD, i.wastedUSD]),
      total: ['Total', '', '', '', '', '', '', '', usedUSD, wastedUSD] },
    { type: 'table', title: 'By destination', columns: [col('Destination', 30), col('Closed issues', 16, 'count'), col('Cost used', 20, 'money'), col('Cost wasted', 20, 'money'), col('Wasted %', 16, 'percent')],
      rows: ((focus === 'All' ? ISSUE_DESTINATIONS : [focus]) as string[]).map(d => {
        const own = closed.filter(i => i.destination === d);
        const u = sum(own, i => issueFigures(i).usedUSD), w = sum(own, i => issueFigures(i).wastedUSD);
        return [d, own.length, u, w, share(w, u + w)];
      }) },
    { type: 'note', text: 'Only closed issues are counted: stock that is still out has not yet been recorded as used, returned or wasted.' },
  ], true);
}

export function zSummaryReport(data: ReportData, p: Period): Report {
  const list = data.sessions.filter(s => s.report && inside(localDay(s.report.closedAt), p)).sort((a, b) => b.report!.closedAt.localeCompare(a.report!.closedAt));
  const net = sum(list, s => s.report!.totals.netUSD);
  const difference = sum(list, s => cashInUSD(s.report!, 'difference'));
  return report('Z-Report Summary', p, [
    { type: 'kpis', items: [
      { label: 'Sessions closed', value: String(list.length) },
      { label: 'Net sales', value: usd(net) },
      { label: 'Cash difference', value: difference < 0 ? `-${usd(-difference)}` : usd(difference) },
    ] },
    { type: 'table', title: 'Closed sessions', columns: [col('Z-report', 18), col('Point of sale', 26), col('Closed', 26), col('Cashier', 28), col('Receipts', 14, 'count'), col('Net sales', 18, 'money'), col('Cash difference', 18, 'money'), col('Result', 18)],
      rows: list.map(s => [s.report!.zNumber, s.terminal, day(localDay(s.report!.closedAt)), s.openedBy, s.report!.totals.receipts, s.report!.totals.netUSD, cashInUSD(s.report!, 'difference'), cashResult(s.report!)]),
      total: ['Total', '', '', '', list.reduce((n, s) => n + s.report!.totals.receipts, 0), net, difference, ''] },
  ], true);
}

export function quotationsReport(data: ReportData, p: Period): Report {
  const list = data.quotations.filter(q => inside(localDay(q.timestamp), p)).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const total = sum(list, q => q.totalUSD);
  return report('Quotations Report', p, [
    { type: 'kpis', items: [
      { label: 'Quotations', value: String(list.length) },
      { label: 'Quoted', value: usd(total) },
      { label: 'Accepted', value: usd(sum(list.filter(q => q.status === 'Accepted'), q => q.totalUSD)) },
    ] },
    { type: 'table', title: 'Quotations', columns: [col('Quotation', 32), col('Date', 22), col('Customer', 36), col('Status', 20), col('Valid until', 22), col('Total', 18, 'money')],
      rows: list.map(q => [q.quoteNumber, day(localDay(q.timestamp)), q.customerName, q.status !== 'Accepted' && q.status !== 'Declined' && isExpired(q) ? 'Expired' : q.status, day(q.validUntil), q.totalUSD]),
      total: ['Total', '', '', '', '', total] },
  ], true);
}

export function rosterReport(data: ReportData, p: Period): Report {
  const list = data.staff.filter(s => inside(s.shiftDate, p)).sort((a, b) => a.shiftDate.localeCompare(b.shiftDate));
  const hours = sum(list, s => s.hoursLogged);
  const cost = sum(list, s => s.hoursLogged * s.hourlyRateUSD);
  return report('Staff Roster and Hours Report', p, [
    { type: 'kpis', items: [{ label: 'Shifts', value: String(list.length) }, { label: 'Hours logged', value: String(hours) }, { label: 'Wage value of hours', value: usd(cost) }] },
    { type: 'table', title: 'Shifts', columns: [col('Date', 22), col('Staff member', 34), col('Role', 28), col('Department', 28), col('Shift', 40), col('Hours', 12, 'count'), col('Rate', 14, 'money'), col('Value', 18, 'money')],
      rows: list.map(s => [day(s.shiftDate), s.staffName, s.role, s.department, s.shiftType, s.hoursLogged, s.hourlyRateUSD, cents(s.hoursLogged * s.hourlyRateUSD)]),
      total: ['Total', '', '', '', '', hours, '', cost] },
  ], true);
}

// ---------- catalogue ----------

export interface ReportType {
  id: string;
  name: string;
  group: 'Revenue' | 'Departments and sales' | 'Stock' | 'Records';
  description: string;
  focus?: { label: string; options: string[] };
  build: (data: ReportData, p: Period, focus: string) => Report;
}

export const REPORT_TYPES: ReportType[] = [
  { id: 'consolidated', name: 'Consolidated Revenue Analysis', group: 'Revenue', description: 'Cash flow trends and revenue by service over time.', build: consolidatedReport },
  { id: 'daily', name: 'Daily Revenue Trend Design Analysis Report', group: 'Revenue', description: 'Day by day revenue for suites, food and beverage, and events.', build: dailyRevenueReport },
  { id: 'departments', name: 'Department Analytics', group: 'Departments and sales', description: 'Revenue, trend, top items and bookings for each department.', focus: { label: 'Department', options: SERVICES }, build: departmentReport },
  { id: 'pos', name: 'Point of Sale Analytics', group: 'Departments and sales', description: 'Net sales, trend, payments, items and cashiers for each terminal.', focus: { label: 'Point of sale', options: TERMINALS }, build: posReport },
  { id: 'sales', name: 'Sales Report', group: 'Departments and sales', description: 'Every receipt with voids, returns and payment method.', build: (d, p) => salesReport(d.orders.filter(o => inside(localDay(o.timestamp), p)), p) },
  { id: 'zsummary', name: 'Z-Report Summary', group: 'Departments and sales', description: 'Closed POS sessions and their cash differences.', build: zSummaryReport },
  { id: 'issuing', name: 'Stock Issuing', group: 'Stock', description: 'Stock issued to the Kitchen and Cafe Bar: each issue, its items and cost, with returns and waste.', focus: { label: 'Destination', options: ISSUE_DESTINATIONS }, build: stockIssuingReport },
  { id: 'usage', name: 'Stock Usage and Wastage', group: 'Stock', description: 'What the Kitchen and Cafe Bar used and wasted, by item and over time (closed issues).', focus: { label: 'Destination', options: ISSUE_DESTINATIONS }, build: stockUsageReport },
  { id: 'billing', name: 'Billing and Invoices', group: 'Records', description: 'Invoices raised, paid and outstanding.', build: billingReport },
  { id: 'quotations', name: 'Quotations', group: 'Records', description: 'Quotations raised and accepted.', build: quotationsReport },
  { id: 'bookings', name: 'Bookings', group: 'Records', description: 'Bookings in the period with value and payments.', build: bookingsReport },
  { id: 'inventory', name: 'Inventory and Stock', group: 'Records', description: 'Stock on hand now, its value and low items.', build: inventoryReport },
  { id: 'goods', name: 'Goods Received', group: 'Records', description: 'Deliveries by supplier and item.', build: goodsReceivedReport },
  { id: 'roster', name: 'Staff Roster and Hours', group: 'Records', description: 'Shifts, logged hours and their wage value.', build: rosterReport },
];
