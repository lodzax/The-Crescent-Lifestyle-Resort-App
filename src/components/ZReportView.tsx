import React from 'react';
import { X, Download, FileSpreadsheet } from 'lucide-react';
import { PosSession } from '../types';
import { CompanySettings } from '../company';
import { downloadZReportPdf, downloadZReportXlsx, zReportSections } from '../zReportExport';
import { LOGO_BW } from '../logo';

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const COUNTS = /^(Receipts|Quantity)$/;

function Table({ title, rows, header = true }: { title: string; rows: (string | number)[][]; header?: boolean }) {
  const body = header ? rows.slice(1) : rows;
  const numeric = (i: number) => body.some(row => typeof row[i] === 'number');
  const show = (cell: string | number, i: number, row: (string | number)[]) =>
    typeof cell === 'number' && !COUNTS.test(String(header ? rows[0][i] : row[0])) ? money(cell) : cell;
  return (
    <section className="space-y-1">
      <h4 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-1">{title}</h4>
      {body.length === 0 ? <p className="text-xs text-slate-400">None</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            {header && <thead className="text-slate-400"><tr>{rows[0].map((h, i) => <th key={i} className={`py-1 pr-3 last:pr-0 ${numeric(i) ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>}
            <tbody>
              {body.map((row, n) => (
                <tr key={n} className="border-t border-slate-100">
                  {row.map((cell, i) => <td key={i} className={`py-1 pr-3 last:pr-0 ${numeric(i) ? 'text-right whitespace-nowrap' : ''} ${typeof cell === 'number' && cell < 0 ? 'text-rose-700' : ''}`}>{show(cell, i, row)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function ZReportModal({ session, company, onClose }: { session: PosSession; company: CompanySettings; onClose: () => void }) {
  const s = zReportSections(session);
  const button = 'text-xs font-bold flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer';
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={`Z-Report ${session.report!.zNumber}`}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-full flex flex-col text-slate-800">
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <h3 className="text-base font-bold">Z-Report {session.report!.zNumber}</h3>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => downloadZReportPdf(session, company)} className={button}><Download className="h-3.5 w-3.5" /> PDF</button>
            <button type="button" onClick={() => downloadZReportXlsx(session, company)} className={button}><FileSpreadsheet className="h-3.5 w-3.5" /> XLSX</button>
            <button type="button" onClick={onClose} aria-label="Close report" className="p-2 text-slate-400 hover:text-slate-700 cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="overflow-y-auto p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <img src={LOGO_BW} alt="The Crescent Lifestyle logo" className="w-40" />
              <strong className="text-sm">{company.name}</strong>
            </div>
            <dl className="text-xs space-y-0.5">
              {s.details.map(([label, value]) => <div key={label} className="flex gap-2 justify-end"><dt className="text-slate-400">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
            </dl>
          </div>
          <Table title="Sales summary" rows={s.sales} header={false} />
          <Table title="Cash count" rows={s.cash} />
          <Table title="Payments" rows={s.payments} />
          <Table title="Items sold" rows={s.items} />
          <Table title="Transactions" rows={s.transactions} />
          {session.report!.notes && <p className="text-xs text-slate-600">Notes: {session.report!.notes}</p>}
        </div>
      </div>
    </div>
  );
}
