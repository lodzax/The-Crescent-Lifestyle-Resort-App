import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, X } from 'lucide-react';
import { CompanySettings } from '../company';
import { Report, buildReportPdf, downloadReportXlsx } from '../reportPdf';

// Shows the exact PDF that will be saved, with the download buttons
export default function ReportPreview({ report, company, onClose }: { report: Report; company: CompanySettings; onClose: () => void }) {
  const doc = useMemo(() => buildReportPdf(report, company), [report, company]);
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(doc.output('blob'));
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [doc]);

  const button = 'text-xs font-bold flex items-center gap-1.5 px-3 py-2 rounded-lg cursor-pointer';
  return (
    <div role="dialog" aria-modal="true" aria-label={report.title} className="fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center p-3">
      <div className="bg-white rounded-xl w-full max-w-4xl h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{report.title}</h3>
            <p className="text-xs text-slate-500">{report.period}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => doc.save(`${report.fileName}.pdf`)} className={`${button} bg-brand-800 text-gold-100 hover:bg-brand-700`}>
              <Download className="h-3.5 w-3.5" /> Download PDF
            </button>
            <button type="button" onClick={() => downloadReportXlsx(report, company)} className={`${button} border border-slate-200 hover:bg-slate-100`}>
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
            </button>
            <button type="button" onClick={onClose} aria-label="Close preview" className={`${button} border border-slate-200 hover:bg-slate-100`}>
              <X className="h-3.5 w-3.5" /> Close
            </button>
          </div>
        </div>
        {url && <iframe src={url} title={`${report.title} preview`} className="flex-1 w-full bg-slate-100" />}
      </div>
    </div>
  );
}
