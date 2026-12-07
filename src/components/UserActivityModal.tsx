import React, { useMemo, useState } from 'react';
import { X, Search, Activity, LogIn, Clock, Download } from 'lucide-react';
import { AppUser, AuditLog } from '../types';
import { activityFor } from '../activity';
import { exportToCSV } from '../utils';
import Pagination, { usePagination } from './Pagination';

interface Props {
  user: AppUser;
  audits: AuditLog[];
  isSelf: boolean;
  onClose: () => void;
  onExported?: (count: number) => void;
}

export default function UserActivityModal({ user, audits, isSelf, onClose, onExported }: Props) {
  const all = useMemo(() => activityFor(audits, user), [audits, user]);
  const [action, setAction] = useState('ALL');
  const [search, setSearch] = useState('');

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    all.forEach(l => { c[l.action] = (c[l.action] || 0) + 1; });
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  }, [all]);

  const q = search.trim().toLowerCase();
  const filtered = all.filter(l =>
    (action === 'ALL' || l.action === action) &&
    (!q || [l.action, l.department, l.details, l.id].some(v => (v || '').toLowerCase().includes(q)))
  );
  const pg = usePagination<AuditLog>(filtered, [action, search].join('|'), 'crescent_pagesize_activity', 10);

  // Exports exactly what the current filters show (all pages, not just the visible one)
  const handleExport = () => {
    if (filtered.length === 0) return;
    const slug = user.name.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
    exportToCSV(
      filtered.map(l => ({
        'Log ID': l.id,
        Timestamp: l.timestamp,
        User: l.userName,
        Role: l.userRole,
        Action: l.action,
        Department: l.department,
        Details: l.details,
      })),
      `Crescent_Activity_${slug}_${new Date().toISOString().slice(0, 10)}`
    );
    onExported?.(filtered.length);
  };

  const logins = all.filter(l => l.action === 'User Login').length;
  const last = all[0]?.timestamp;
  const fmt = (t?: string) => (t ? new Date(t).toLocaleString() : 'N/A');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label={`Activity log for ${user.name}`}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white p-4 flex items-start justify-between">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2"><Activity className="h-4 w-4" /> {isSelf ? 'My activity' : `Activity log: ${user.name}`}</h3>
            <p className="text-xs text-white/80">{user.name} · {user.email} · {user.role}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-white/80 hover:text-white cursor-pointer"><X className="h-5 w-5" /></button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 p-3"><div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1"><Activity className="h-3 w-3" /> Actions</div><div className="text-xl font-extrabold text-slate-900">{all.length}</div></div>
            <div className="rounded-xl border border-slate-200 p-3"><div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1"><LogIn className="h-3 w-3" /> Sign-ins</div><div className="text-xl font-extrabold text-slate-900">{logins}</div></div>
            <div className="rounded-xl border border-slate-200 p-3"><div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1"><Clock className="h-3 w-3" /> Last activity</div><div className="text-xs font-bold text-slate-900 mt-1">{fmt(last)}</div></div>
          </div>

          {all.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-xl">No recorded activity for this user yet.</div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by action">
                <button onClick={() => setAction('ALL')} aria-pressed={action === 'ALL'} className={`text-xs font-bold px-3 py-1 rounded-full border cursor-pointer ${action === 'ALL' ? 'bg-brand-800 text-gold-100 border-brand-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>All ({all.length})</button>
                {counts.map(([a, n]) => (
                  <button key={a} onClick={() => setAction(a)} aria-pressed={action === a} className={`text-xs font-bold px-3 py-1 rounded-full border cursor-pointer ${action === a ? 'bg-brand-800 text-gold-100 border-brand-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>{a} ({n})</button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search this user's activity..." className="w-full text-sm pl-9 pr-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-400" />
                </div>
                <button
                  onClick={handleExport}
                  disabled={filtered.length === 0}
                  title={filtered.length === 0 ? 'Nothing to export' : `Download ${filtered.length} row${filtered.length === 1 ? '' : 's'} as CSV`}
                  className="text-sm font-semibold px-3 py-2 rounded-lg bg-brand-800 hover:bg-brand-900 disabled:opacity-40 disabled:cursor-not-allowed text-gold-100 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-4 w-4" /> Export CSV ({filtered.length})
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-brand-900 text-gold-100 text-[11px] uppercase tracking-wide">
                    <tr><th className="p-2.5">When</th><th className="p-2.5">Action</th><th className="p-2.5">Department</th><th className="p-2.5">Details</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pg.pageItems.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-slate-400">No activity matches your filters.</td></tr>}
                    {pg.pageItems.map(l => (
                      <tr key={l.id + l.timestamp} className="hover:bg-slate-50">
                        <td className="p-2.5 whitespace-nowrap text-slate-500">{fmt(l.timestamp)}</td>
                        <td className="p-2.5 font-semibold text-slate-900 whitespace-nowrap">{l.action}</td>
                        <td className="p-2.5 whitespace-nowrap text-slate-600">{l.department}</td>
                        <td className="p-2.5 text-slate-600 break-words max-w-sm">{l.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total}
                onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="actions" />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
