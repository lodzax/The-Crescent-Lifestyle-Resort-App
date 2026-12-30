import React, { useState } from 'react';
import { Download, Eye, FileSpreadsheet, FileText } from 'lucide-react';
import { CompanySettings } from '../company';
import { REPORT_TYPES, ReportData, ReportType } from '../reports';
import { Report, downloadReportPdf, downloadReportXlsx } from '../reportPdf';
import { localDay } from '../sales';
import { filterInput } from './SalesFilters';
import ReportPreview from './ReportPreview';

export default function Reports({ data, company }: { data: ReportData; company: CompanySettings }) {
  const today = localDay(new Date().toISOString());
  const back = (days: number) => localDay(new Date(Date.now() - days * 86_400_000).toISOString());
  const monthStart = `${today.slice(0, 7)}-01`;
  const lastMonthEnd = new Date(Date.parse(`${monthStart}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const presets = [
    ['Today', today, today],
    ['Last 7 days', back(6), today],
    ['Last 30 days', back(29), today],
    ['This month', monthStart, today],
    ['Last month', `${lastMonthEnd.slice(0, 7)}-01`, lastMonthEnd],
    ['This year', `${today.slice(0, 4)}-01-01`, today],
    ['All time', '', ''],
  ];
  const [from, setFrom] = useState(back(29));
  const [to, setTo] = useState(today);
  const [focus, setFocus] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<Report | null>(null);
  const [error, setError] = useState('');

  const run = (type: ReportType, use: (r: Report) => void) => {
    setError('');
    if (from && to && from > to) return setError('The "From" date is after the "To" date.');
    try {
      use(type.build(data, { from, to }, focus[type.id] || 'All'));
    } catch (e) {
      console.error(e);
      setError(`Could not produce ${type.name}: ${(e as Error).message}`);
    }
  };

  const button = 'text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg border cursor-pointer';
  const label = 'flex items-center gap-1.5 text-xs font-semibold text-slate-600';

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <h2 className="text-xl font-bold flex items-center gap-2"><FileText className="h-5 w-5" /> Reports</h2>
        <p className="text-sm text-white/85">Choose a period, then view or download any report.</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 flex flex-wrap items-center gap-2">
        {presets.map(([name, start, end]) => (
          <button key={name} type="button" onClick={() => { setFrom(start); setTo(end); }} aria-pressed={from === start && to === end}
            className={`text-xs font-bold px-2.5 py-2 rounded-lg border cursor-pointer ${from === start && to === end ? 'bg-brand-800 text-gold-100 border-brand-800' : 'border-slate-200 hover:bg-slate-100'}`}>
            {name}
          </button>
        ))}
        <label className={label}>From <input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} className={filterInput} /></label>
        <label className={label}>To <input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} className={filterInput} /></label>
      </div>

      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}

      {(['Revenue', 'Departments and sales', 'Stock', 'Records'] as const).map(group => (
        <section key={group} className="space-y-2">
          <h3 className="text-sm font-bold text-slate-800">{group}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {REPORT_TYPES.filter(t => t.group === group).map(type => (
              <div key={type.id} aria-label={type.name} className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 flex flex-col gap-3">
                <div className="flex-1">
                  <h4 className="text-sm font-bold text-slate-900">{type.name}</h4>
                  <p className="text-xs text-slate-500">{type.description}</p>
                </div>
                {type.focus && (
                  <select value={focus[type.id] || 'All'} onChange={e => setFocus({ ...focus, [type.id]: e.target.value })} aria-label={type.focus.label} className={filterInput}>
                    <option value="All">{type.focus.label}: all</option>
                    {type.focus.options.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                )}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => run(type, setPreview)} className={`${button} border-slate-200 hover:bg-slate-100`}>
                    <Eye className="h-3.5 w-3.5" /> View
                  </button>
                  <button type="button" onClick={() => run(type, r => downloadReportPdf(r, company))} className={`${button} bg-brand-800 border-brand-800 text-gold-100 hover:bg-brand-700`}>
                    <Download className="h-3.5 w-3.5" /> PDF
                  </button>
                  <button type="button" onClick={() => run(type, r => downloadReportXlsx(r, company))} className={`${button} border-slate-200 hover:bg-slate-100`}>
                    <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      {preview && <ReportPreview report={preview} company={company} onClose={() => setPreview(null)} />}
    </div>
  );
}
