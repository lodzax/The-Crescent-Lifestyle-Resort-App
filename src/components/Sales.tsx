import React, { useState } from 'react';
import { TrendingUp, ChevronDown, ChevronRight, Ban, Undo2, CheckCircle2, Download, FileSpreadsheet } from 'lucide-react';
import { POSOrder } from '../types';
import { formatAmount } from '../invoiceMoney';
import { isWeighed, lineAmount, qtyText, saleOf } from '../saleMoney';
import { SaleState, TERMINALS, isStayPayment, returnValue, returnableQuantity, returnedQuantity, saleAmounts, saleState, terminalOf } from '../sales';
import SalesFilters, { filterInput, useSalesFilters } from './SalesFilters';
import Pagination, { usePagination } from './Pagination';
import { CompanySettings } from '../company';
import { salesReport } from '../reports';
import { downloadReportPdf, downloadReportXlsx } from '../reportPdf';

interface Props {
  orders: POSOrder[];
  company: CompanySettings;
  onVoid: (orderId: string, body: { reason: string; restock: boolean }) => Promise<void>;
  onReturn: (orderId: string, body: { reason: string; restock: boolean; items: { line: number; quantity: number }[] }) => Promise<void>;
}

const STATE_STYLE: Record<SaleState, string> = {
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Voided: 'bg-rose-50 text-rose-700 border-rose-200',
  'Part returned': 'bg-amber-50 text-amber-700 border-amber-200',
  Returned: 'bg-amber-100 text-amber-800 border-amber-300',
};
const usd = (n: number) => formatAmount(n, 'USD');
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const sum = (orders: POSOrder[], pick: (o: POSOrder) => number) => orders.reduce((s, o) => s + pick(o), 0);

export default function Sales({ orders, company, onVoid, onReturn }: Props) {
  const filters = useSalesFilters('today');
  const [state, setState] = useState<'All' | SaleState>('All');
  const [openId, setOpenId] = useState('');
  const [action, setAction] = useState<'' | 'void' | 'return'>('');
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(true);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  // The terminal cards cover the whole period; the list below also follows the other filters
  const period = orders.filter(o => filters.inPeriod(o.timestamp));
  const list = period.filter(o =>
    (filters.terminal === 'All' || terminalOf(o) === filters.terminal) &&
    (state === 'All' || saleState(o) === state) &&
    (!filters.q || [o.orderNumber, o.customerName, o.tableOrRoom, o.vehicleReg, o.vehicleReg?.replace(/ /g, ''), o.soldBy, ...o.items.map(i => i.posItem.name)].some(v => (v || '').toLowerCase().includes(filters.q))))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  // Exports hold every sale that matches the filters, not just the page on screen
  const exportSales = (download: typeof downloadReportPdf) => {
    const applied = [filters.terminal !== 'All' && filters.terminal, state !== 'All' && state, filters.q && `search "${filters.search.trim()}"`].filter(Boolean).join(', ');
    download(salesReport(list, { from: filters.from, to: filters.to }, applied), company);
  };
  const pg = usePagination(list, `${filters.key}|${state}`, 'crescent_page_sales');

  const selected = filters.terminal === 'All' ? period : period.filter(o => terminalOf(o) === filters.terminal);
  const live = selected.filter(o => !o.voided);
  const totals = [
    { label: 'Sales', value: usd(sum(live, o => o.totalPriceUSD)), note: `${live.length} receipt(s)` },
    { label: 'Returns', value: usd(sum(live, o => saleAmounts(o).returnedUSD)), note: `${live.filter(o => o.returns?.length).length} receipt(s)` },
    { label: 'Voided', value: usd(sum(selected.filter(o => o.voided), o => o.totalPriceUSD)), note: `${selected.length - live.length} receipt(s)` },
    { label: 'Net sales', value: usd(sum(selected, o => saleAmounts(o).netUSD)), note: 'after returns and voids' },
  ];

  const begin = (order: POSOrder, next: 'void' | 'return') => {
    setOpenId(order.id); setAction(next); setReason(''); setRestock(true); setQuantities({}); setError(''); setDone('');
  };
  const toggle = (id: string) => { setOpenId(openId === id ? '' : id); setAction(''); setError(''); };

  const chosen = (order: POSOrder) => order.items
    .map((_, line) => ({ line, quantity: Number(quantities[line] || 0) }))
    .filter(i => i.quantity !== 0);

  const submit = async (e: React.FormEvent, order: POSOrder) => {
    e.preventDefault();
    if (busy) return;
    const items = chosen(order);
    if (action === 'return') {
      if (items.length === 0) return setError('Enter how many of each item are being returned.');
      if (items.some(i => (isWeighed(order.items[i.line]) ? Math.abs(i.quantity * 1000 - Math.round(i.quantity * 1000)) > 1e-6 : !Number.isInteger(i.quantity)) || i.quantity < 0 || i.quantity > returnableQuantity(order, i.line))) {
        return setError('Quantities must be whole numbers (weights to the gram), no more than what is left on the sale.');
      }
    }
    if (!reason.trim()) return setError('Give a reason.');
    const message = action === 'void'
      ? `Void ${order.orderNumber}? The whole sale is cancelled. This cannot be undone.`
      : `Return these items on ${order.orderNumber} and ${order.customerAccountId ? 'take' : 'refund'} ${formatAmount(returnValue(order, items).amount, saleOf(order).currency)}${order.customerAccountId ? ` off ${order.customerAccountName || 'the customer account'}` : ''}? This cannot be undone.`;
    if (!window.confirm(message)) return;
    setBusy(true); setError('');
    try {
      if (action === 'void') await onVoid(order.id, { reason: reason.trim(), restock });
      else await onReturn(order.id, { reason: reason.trim(), restock, items });
      setDone(`${order.orderNumber} ${action === 'void' ? 'voided' : 'return recorded'}.`);
      setAction('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const button = 'text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <h2 className="text-xl font-bold flex items-center gap-2"><TrendingUp className="h-5 w-5" /> Sales</h2>
        <p className="text-sm text-white/85">Sales from every POS terminal. Void a sale or take back items.</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <SalesFilters filters={filters} placeholder="Search receipt, customer, vehicle reg, item or cashier">
          <select value={state} onChange={e => setState(e.target.value as 'All' | SaleState)} aria-label="Sale status" className={filterInput}>
            <option value="All">All statuses</option>
            {Object.keys(STATE_STYLE).map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </SalesFilters>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="text-xs text-slate-500">Export {list.length} sale(s):</span>
          <button type="button" disabled={list.length === 0} onClick={() => exportSales(downloadReportPdf)} className="text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-800 text-gold-100 hover:bg-brand-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
          <button type="button" disabled={list.length === 0} onClick={() => exportSales(downloadReportXlsx)} className="text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {totals.map(t => (
            <div key={t.label} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-semibold text-slate-500">{t.label}</div>
              <div className="text-lg font-bold text-slate-900">{t.value}</div>
              <div className="text-[11px] text-slate-400">{t.note}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2" aria-label="Sales by terminal">
          {TERMINALS.map(t => {
            const own = period.filter(o => terminalOf(o) === t);
            const active = filters.terminal === t;
            return (
              <button key={t} type="button" onClick={() => filters.setTerminal(active ? 'All' : t)} aria-pressed={active}
                className={`text-left rounded-lg border p-2.5 cursor-pointer ${active ? 'border-brand-800 bg-brand-800 text-gold-100' : 'border-slate-200 hover:bg-slate-50'}`}>
                <div className="text-xs font-semibold">{t}</div>
                <div className="text-sm font-bold">{usd(sum(own, o => saleAmounts(o).netUSD))}</div>
                <div className="text-[11px] opacity-70">{own.length} sale(s)</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        {done && <p role="status" className="text-xs text-emerald-700 flex items-center gap-1"><CheckCircle2 className="h-4 w-4" /> {done}</p>}
        {list.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">No sales match these filters.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {pg.pageItems.map(order => {
              const open = openId === order.id;
              const Chevron = open ? ChevronDown : ChevronRight;
              const amounts = saleAmounts(order);
              const status = saleState(order);
              const money = (n: number) => formatAmount(n, amounts.currency);
              const canReturn = order.items.some((_, i) => returnableQuantity(order, i) > 0);
              const canVoid = !order.voided && !order.returns?.length;
              return (
                <li key={order.id} className="py-2 text-xs" data-order={order.orderNumber}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <button type="button" onClick={() => toggle(order.id)} aria-expanded={open} className="flex-1 min-w-[18rem] flex flex-wrap items-center gap-x-3 gap-y-1 text-left cursor-pointer">
                      <Chevron className="h-3.5 w-3.5 text-slate-400" />
                      <span className="font-bold text-slate-900">{order.orderNumber}</span>
                      <span className="text-slate-500">{when(order.timestamp)}</span>
                      <span className="font-semibold">{terminalOf(order)}</span>
                      <span className="flex-1 text-slate-500">{[order.customerName || order.tableOrRoom, order.vehicleReg].filter(Boolean).join(' · ')}{order.recordedOffline && <span className={`ml-2 text-[11px] font-bold px-1.5 py-0.5 rounded-lg border ${order.offlineNotes?.length ? 'bg-red-50 text-red-700 border-red-100' : 'bg-amber-50 text-amber-800 border-amber-100'}`}>{order.offlineNotes?.length ? 'Offline · check' : 'Offline'}</span>}</span>
                      <span className={`px-2 py-0.5 rounded-lg border font-bold ${STATE_STYLE[status]}`}>{status}</span>
                      <span className={`font-bold ${order.voided ? 'line-through text-slate-400' : ''}`}>{money(order.voided ? amounts.gross : amounts.net)}</span>
                    </button>
                    <button type="button" onClick={() => begin(order, 'return')} disabled={!canReturn} className={`${button} border-slate-200 hover:bg-slate-100`}>
                      <Undo2 className="h-3.5 w-3.5" /> Return
                    </button>
                    <button type="button" onClick={() => begin(order, 'void')} disabled={!canVoid} className={`${button} border-rose-200 text-rose-700 hover:bg-rose-50`}>
                      <Ban className="h-3.5 w-3.5" /> Void
                    </button>
                  </div>

                  {open && (
                    <form onSubmit={e => submit(e, order)} noValidate className="mt-2 ml-6 space-y-2">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead className="text-slate-400"><tr><th className="py-1">Item</th><th className="text-right">Sold</th><th className="text-right">Returned</th><th className="text-right">Unit price</th><th className="text-right">Amount</th>{action === 'return' && <th className="text-right">Return now</th>}</tr></thead>
                          <tbody>
                            {order.items.map((item, i) => (
                              <tr key={i} className="border-t border-slate-100">
                                <td className="py-1">{item.posItem.name}</td>
                                <td className="text-right">{qtyText(item)}</td>
                                <td className="text-right">{returnedQuantity(order, i) || '-'}</td>
                                <td className="text-right">{money(lineAmount(item.posItem.priceUSD, 1, saleOf(order).rate))}</td>
                                <td className="text-right">{money(lineAmount(item.posItem.priceUSD, item.quantity, saleOf(order).rate))}</td>
                                {action === 'return' && (
                                  <td className="text-right">
                                    {isStayPayment(item) ? <span className="text-slate-400">void only</span> : (
                                      <input type="number" inputMode={isWeighed(item) ? 'decimal' : 'numeric'} min="0" step={isWeighed(item) ? '0.001' : '1'} max={returnableQuantity(order, i)} value={quantities[i] || ''} placeholder="0"
                                        disabled={returnableQuantity(order, i) === 0} onChange={e => { setQuantities(q => ({ ...q, [i]: e.target.value })); setError(''); }}
                                        aria-label={`Return quantity of ${item.posItem.name}`} className={`${filterInput} w-20 text-right`} />
                                    )}
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="text-slate-500">
                        Sold by {order.soldBy || 'not recorded'}
                        {order.paymentMethod && ` · ${order.paymentMethod}`}
                        {order.arrival && ` · ${order.arrival}${order.vehicleReg ? `, vehicle ${order.vehicleReg}` : ''}`}
                        {order.guestBookingId && ' · Charged to room'}
                        {order.customerAccountId && ` · Charged to account ${order.customerAccountName || ''}`}
                        {amounts.currency !== 'USD' && ` · ${amounts.currency} at ${saleOf(order).rate} per USD`}
                      </p>
                      {order.recordedOffline && (
                        <p className="text-amber-800">
                          Recorded offline{order.deviceName ? ` on ${order.deviceName}` : ''}, sent to the server {order.syncedAt ? when(order.syncedAt) : ''}.
                          {order.offlineNotes?.map((n, i) => <span key={i} className="block font-bold">Check: {n}</span>)}
                        </p>
                      )}
                      {order.voided && <p className="text-rose-700">Voided {when(order.voided.at)} by {order.voided.by}: {order.voided.reason}</p>}
                      {order.returns?.map(r => (
                        <p key={r.id} className="text-amber-800">
                          Returned {when(r.at)} by {r.by}: {r.items.map(i => `${i.quantity} x ${order.items[i.line].posItem.name}`).join(', ')}, refund {money(r.amount)}{r.restocked ? '' : ' (not restocked)'}. {r.reason}
                        </p>
                      ))}

                      {action && (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2" aria-label={action === 'void' ? 'Void sale' : 'Process return'}>
                          <h4 className="font-bold text-slate-900">{action === 'void' ? `Void ${order.orderNumber}` : `Return items from ${order.orderNumber}`}</h4>
                          {action === 'return' && <p className="text-sm">{order.customerAccountId ? 'Credit to the account' : 'Refund'} <strong>{money(returnValue(order, chosen(order).filter(i => i.quantity > 0 && order.items[i.line])).amount)}</strong></p>}
                          <label className="block font-semibold text-slate-600 space-y-1">Reason
                            <input maxLength={300} value={reason} onChange={e => { setReason(e.target.value); setError(''); }} className={`${filterInput} w-full`} />
                          </label>
                          <label className="flex items-center gap-2 text-slate-600">
                            <input type="checkbox" checked={restock} onChange={e => setRestock(e.target.checked)} />
                            Put the items back into stock (untick if they cannot be sold again)
                          </label>
                          {error && <p role="alert" className="text-rose-600">{error}</p>}
                          <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setAction('')} className={`${button} border-slate-200 hover:bg-slate-100`}>Cancel</button>
                            <button type="submit" disabled={busy} className={`${button} border-brand-800 bg-brand-800 text-gold-100 hover:bg-brand-900`}>
                              {busy ? 'Saving…' : action === 'void' ? 'Void sale' : 'Process return'}
                            </button>
                          </div>
                        </div>
                      )}
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="sales" />
      </div>
    </div>
  );
}
