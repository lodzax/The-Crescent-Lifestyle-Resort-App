import React, { useState } from 'react';
import { ClipboardList, Eye, Download, FileSpreadsheet } from 'lucide-react';
import { PosSession } from '../types';
import { CompanySettings } from '../company';
import { formatAmount } from '../invoiceMoney';
import { CashResult, cashInUSD, cashResult } from '../zReport';
import { downloadZReportPdf, downloadZReportXlsx } from '../zReportExport';
import SalesFilters, { filterInput, useSalesFilters } from './SalesFilters';
import Pagination, { usePagination } from './Pagination';
import { ZReportModal } from './ZReportView';

const RESULT_STYLE: Record<CashResult, string> = {
  Balanced: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Short: 'bg-rose-50 text-rose-700 border-rose-200',
  Over: 'bg-amber-50 text-amber-700 border-amber-200',
  'Short and over': 'bg-rose-50 text-rose-700 border-rose-200',
};
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function ZReports({ sessions, company }: { sessions: PosSession[]; company: CompanySettings }) {
  const filters = useSalesFilters('all');
  const [result, setResult] = useState<'All' | CashResult>('All');
  const [cashier, setCashier] = useState('All');
  const [viewId, setViewId] = useState('');

  const closed = sessions.filter(s => s.report).sort((a, b) => b.report!.closedAt.localeCompare(a.report!.closedAt));
  const cashiers = Array.from(new Set(closed.map(s => s.openedBy))).sort();
  const list: PosSession[] = closed.filter(s =>
    filters.inPeriod(s.report!.closedAt) &&
    (filters.terminal === 'All' || s.terminal === filters.terminal) &&
    (cashier === 'All' || s.openedBy === cashier) &&
    (result === 'All' || cashResult(s.report!) === result) &&
    (!filters.q || [s.report!.zNumber, s.terminal, s.openedBy, s.report!.closedBy, s.report!.notes, ...s.report!.transactions.map(t => t.receipt)].some(v => (v || '').toLowerCase().includes(filters.q))));
  const pg = usePagination<PosSession>(list, `${filters.key}|${result}|${cashier}`, 'crescent_page_zreports');
  const viewing = closed.find(s => s.id === viewId);
  const button = 'text-xs font-bold inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer';

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <h2 className="text-xl font-bold flex items-center gap-2"><ClipboardList className="h-5 w-5" /> Z-Reports</h2>
        <p className="text-sm text-white/85">One report for every closed POS session.</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <SalesFilters filters={filters} placeholder="Search Z number, cashier or receipt">
          <select value={cashier} onChange={e => setCashier(e.target.value)} aria-label="Cashier" className={filterInput}>
            <option value="All">All cashiers</option>
            {cashiers.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={result} onChange={e => setResult(e.target.value as 'All' | CashResult)} aria-label="Cash result" className={filterInput}>
            <option value="All">All cash results</option>
            {Object.keys(RESULT_STYLE).map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </SalesFilters>

        {list.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">{closed.length === 0 ? 'No Z-Reports yet. One is created each time a POS session is closed.' : 'No Z-Reports match these filters.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400">
                <tr><th className="py-1.5 pr-3">Z-Report</th><th className="pr-3">Terminal</th><th className="pr-3">Cashier</th><th className="pr-3">Closed</th><th className="text-right pr-3">Receipts</th><th className="text-right pr-3">Net sales</th><th className="pr-3">Cash</th><th className="text-right">Actions</th></tr>
              </thead>
              <tbody>
                {pg.pageItems.map(s => {
                  const r = s.report!;
                  const status = cashResult(r);
                  return (
                    <tr key={s.id} className="border-t border-slate-100">
                      <td className="py-2 pr-3 font-bold text-slate-900 whitespace-nowrap">{r.zNumber}</td>
                      <td className="pr-3">{s.terminal}</td>
                      <td className="pr-3">{s.openedBy}</td>
                      <td className="pr-3 whitespace-nowrap">{when(r.closedAt)}</td>
                      <td className="pr-3 text-right">{r.totals.receipts}</td>
                      <td className="pr-3 text-right font-bold whitespace-nowrap">{formatAmount(r.totals.netUSD, 'USD')}</td>
                      <td className="pr-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-lg border font-bold ${RESULT_STYLE[status]}`}>{status}</span>
                        {status !== 'Balanced' && <span className="ml-1 text-slate-500">{formatAmount(cashInUSD(r, 'difference'), 'USD')}</span>}
                      </td>
                      <td className="text-right whitespace-nowrap space-x-1">
                        <button type="button" onClick={() => setViewId(s.id)} aria-label={`View ${r.zNumber}`} className={button}><Eye className="h-3.5 w-3.5" /> View</button>
                        <button type="button" onClick={() => downloadZReportPdf(s, company)} aria-label={`Download ${r.zNumber} as PDF`} className={button}><Download className="h-3.5 w-3.5" /> PDF</button>
                        <button type="button" onClick={() => downloadZReportXlsx(s, company)} aria-label={`Download ${r.zNumber} as XLSX`} className={button}><FileSpreadsheet className="h-3.5 w-3.5" /> XLSX</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="reports" />
      </div>

      {viewing && <ZReportModal session={viewing} company={company} onClose={() => setViewId('')} />}
    </div>
  );
}
