import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { TERMINALS, localDay } from '../sales';

// Date, terminal and text filters shared by the Sales and Transactions pages
export function useSalesFilters(defaultDays: 'today' | 'all') {
  const today = localDay(new Date().toISOString());
  const [from, setFrom] = useState(defaultDays === 'today' ? today : '');
  const [to, setTo] = useState(defaultDays === 'today' ? today : '');
  const [terminal, setTerminal] = useState('All');
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const inPeriod = (iso: string) => {
    const day = localDay(iso);
    return (!from || day >= from) && (!to || day <= to);
  };
  return { today, from, setFrom, to, setTo, terminal, setTerminal, search, setSearch, q, inPeriod, key: `${from}|${to}|${terminal}|${q}` };
}

export const filterInput = 'text-sm p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand-400';

export default function SalesFilters({ filters, placeholder, children }: { filters: ReturnType<typeof useSalesFilters>; placeholder: string; children?: React.ReactNode }) {
  const { today, from, setFrom, to, setTo, terminal, setTerminal, search, setSearch } = filters;
  const preset = (label: string, start: string, end: string) => (
    <button type="button" onClick={() => { setFrom(start); setTo(end); }} aria-pressed={from === start && to === end}
      className={`text-xs font-bold px-2.5 py-2 rounded-lg border cursor-pointer ${from === start && to === end ? 'bg-brand-800 text-gold-100 border-brand-800' : 'border-slate-200 hover:bg-slate-100'}`}>
      {label}
    </button>
  );
  const weekAgo = localDay(new Date(Date.now() - 6 * 86_400_000).toISOString());
  const label = 'flex items-center gap-1.5 text-xs font-semibold text-slate-600';
  return (
    <div className="flex flex-wrap items-center gap-2">
      {preset('Today', today, today)}
      {preset('Last 7 days', weekAgo, today)}
      {preset('All time', '', '')}
      <label className={label}>From <input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} className={filterInput} /></label>
      <label className={label}>To <input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} className={filterInput} /></label>
      <select value={terminal} onChange={e => setTerminal(e.target.value)} aria-label="Terminal" className={filterInput}>
        <option value="All">All terminals</option>
        {TERMINALS.map(t => <option key={t} value={t}>{t}</option>)}
      </select>
      {children}
      <div className="relative flex-1 min-w-[14rem]">
        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder={placeholder} aria-label="Search" className={`${filterInput} w-full pl-8`} />
      </div>
    </div>
  );
}
