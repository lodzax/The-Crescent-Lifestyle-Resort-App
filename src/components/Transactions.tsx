import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Download } from 'lucide-react';
import { CurrencyType, POSOrder } from '../types';
import { formatAmount } from '../invoiceMoney';
import { Transaction, TransactionType, transactionsOf } from '../sales';
import { exportToCSV } from '../utils';
import SalesFilters, { filterInput, useSalesFilters } from './SalesFilters';
import Pagination, { usePagination } from './Pagination';

const TYPES: TransactionType[] = ['Sale', 'Room charge', 'Account charge', 'Return', 'Void'];
const TYPE_STYLE: Record<TransactionType, string> = {
  Sale: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Room charge': 'bg-sky-50 text-sky-700 border-sky-200',
  'Account charge': 'bg-violet-50 text-violet-700 border-violet-200',
  Return: 'bg-amber-50 text-amber-700 border-amber-200',
  Void: 'bg-rose-50 text-rose-700 border-rose-200',
};
const usd = (n: number) => formatAmount(n, 'USD');
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function Transactions({ orders }: { orders: POSOrder[] }) {
  const filters = useSalesFilters('all');
  const [type, setType] = useState<'All' | TransactionType>('All');
  const all: Transaction[] = useMemo(() => transactionsOf(orders), [orders]);
  const list: Transaction[] = all.filter(t =>
    filters.inPeriod(t.timestamp) &&
    (filters.terminal === 'All' || t.terminal === filters.terminal) &&
    (type === 'All' || t.type === type) &&
    (!filters.q || [t.order.orderNumber, t.order.customerName, t.order.vehicleReg, t.order.vehicleReg?.replace(/ /g, ''), t.by, t.reason, ...t.order.items.map(i => i.posItem.name)].some(v => (v || '').toLowerCase().includes(filters.q))));
  const pg = usePagination(list, `${filters.key}|${type}`, 'crescent_page_transactions');
  const net = list.reduce((s, t) => s + t.amountUSD, 0);

  const payment = (t: Transaction) => t.order.guestBookingId ? 'Room account' : t.order.customerAccountId ? `Customer account ${t.order.customerAccountName || ''}`.trim() : t.order.paymentMethod || '';
  const exportCsv = () => exportToCSV(list.map(t => ({
    'Date & time': when(t.timestamp), Type: t.type, Receipt: t.order.orderNumber, Terminal: t.terminal, Customer: t.order.customerName || '',
    'Processed by': t.by, Payment: payment(t), Currency: t.currency, Amount: Number(t.amount.toFixed(2)), 'Amount (USD)': Number(t.amountUSD.toFixed(2)), Reason: t.reason,
  })), `pos-transactions-${filters.today}`);

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <h2 className="text-xl font-bold flex items-center gap-2"><ArrowLeftRight className="h-5 w-5" /> Transactions</h2>
        <p className="text-sm text-white/85">Every sale, room charge, return and void processed through the POS terminals.</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <SalesFilters filters={filters} placeholder="Search receipt, customer, vehicle reg, item, user or reason">
          <select value={type} onChange={e => setType(e.target.value as 'All' | TransactionType)} aria-label="Transaction type" className={filterInput}>
            <option value="All">All types</option>
            {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </SalesFilters>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600">{list.length} transaction(s) · Net <strong className="text-slate-900">{usd(net)}</strong></p>
          <button type="button" onClick={exportCsv} disabled={list.length === 0} className="text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>

        {list.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">No transactions match these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400">
                <tr><th className="py-1.5 pr-3">Date &amp; time</th><th className="pr-3">Type</th><th className="pr-3">Receipt</th><th className="pr-3">Terminal</th><th className="pr-3">Customer</th><th className="pr-3">By</th><th className="pr-3">Payment</th><th className="text-right pr-3">Amount</th><th className="text-right">USD</th></tr>
              </thead>
              <tbody>
                {pg.pageItems.map(t => (
                  <tr key={t.id} className="border-t border-slate-100 align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{when(t.timestamp)}</td>
                    <td className="py-2 pr-3"><span className={`px-2 py-0.5 rounded-lg border font-bold whitespace-nowrap ${TYPE_STYLE[t.type]}`}>{t.type}</span></td>
                    <td className="py-2 pr-3 font-bold text-slate-900 whitespace-nowrap">{t.order.orderNumber}{t.reason && <span className="block font-normal text-slate-500 whitespace-normal">{t.reason}</span>}</td>
                    <td className="py-2 pr-3">{t.terminal}</td>
                    <td className="py-2 pr-3">{t.order.customerName || '-'}</td>
                    <td className="py-2 pr-3">{t.by || '-'}</td>
                    <td className="py-2 pr-3">{payment(t) || '-'}</td>
                    <td className={`py-2 pr-3 text-right font-bold whitespace-nowrap ${t.amount < 0 ? 'text-rose-700' : ''}`}>{formatAmount(t.amount, t.currency as CurrencyType)}</td>
                    <td className={`py-2 text-right whitespace-nowrap ${t.amountUSD < 0 ? 'text-rose-700' : 'text-slate-500'}`}>{usd(t.amountUSD)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="transactions" />
      </div>
    </div>
  );
}
