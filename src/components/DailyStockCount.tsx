import React, { useMemo, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { InventoryItem, OperationalRole, StockCount, StockCountLocation } from '../types';
import { canCountStock, countProblem, countedToday, gram, stockFor, varianceValueUSD } from '../stockCounts';
import { today } from '../quotationMoney';
import { uid } from '../utils';

interface Props {
  location: StockCountLocation;
  inventory: InventoryItem[];
  counts: StockCount[];
  role: OperationalRole;
  onSubmit: (count: StockCount, adjust: boolean) => void;
}

const input = 'w-24 text-sm p-1.5 text-right border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand-400';
const button = 'text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const primary = 'text-xs font-bold flex items-center gap-1 px-3 py-2 rounded-lg bg-brand-800 text-gold-100 hover:bg-brand-900 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;
const usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toFixed(2)}`;
const stamp = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// The day's physical count of one place's stock: type what is on the shelf, see the difference from the records, and
// (optionally) set the stock to the count. The server works out the variances again from the stock on record.
export default function DailyStockCount({ location, inventory, counts, role, onSubmit }: Props) {
  const items = useMemo(() => stockFor(location, inventory), [location, inventory]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [adjust, setAdjust] = useState(true);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const day = today();
  const canCount = canCountStock(role, location);
  const mine = counts.filter(c => c.location === location);
  const doneToday = countedToday(counts, location, day);

  const filled = items.filter(i => (values[i.id] ?? '').trim() !== '');
  const rows = filled.map(i => ({ item: i, counted: Number(values[i.id]), variance: gram(Number(values[i.id]) - i.stock) }));
  const off = rows.filter(r => r.variance !== 0);
  const offValue = Math.round(off.reduce((s, r) => s + r.variance * r.item.unitCostUSD, 0) * 100) / 100;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const doc = { location, date: day, notes: notes.trim(), items: rows.map(r => ({ inventoryId: r.item.id, counted: r.counted })) };
    const problem = countProblem(doc);
    if (problem) return setError(problem);
    const count: StockCount = {
      id: uid('SC'), countNumber: '', location, date: day, adjusted: adjust, notes: doc.notes, countedBy: '', timestamp: new Date().toISOString(),
      items: rows.map(r => ({ inventoryId: r.item.id, name: r.item.name, sku: r.item.sku, unit: r.item.unit, system: r.item.stock, counted: r.counted, variance: r.variance, unitCostUSD: r.item.unitCostUSD })),
    };
    onSubmit(count, adjust);
    setDone(`${location} count recorded: ${rows.length} item${rows.length === 1 ? '' : 's'} counted, ${off.length} with a variance${adjust ? '. Stock was set to the count.' : '. Stock was left as it was.'}`);
    setValues({}); setNotes(''); setError('');
  };

  return (
    <section aria-label={`Daily stock count for the ${location}`} className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><ClipboardCheck className="h-4 w-4 text-brand-700" /> Daily Stock Count: {location}</h3>
          <p className="text-xs text-slate-500">Count what is on the shelves and type it in. Items left blank are not counted.</p>
        </div>
        <p className={`text-[11px] font-bold px-2 py-1 rounded-lg border ${doneToday.length ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-amber-50 text-amber-700 border-amber-100'}`}>
          {doneToday.length ? `Counted today at ${stamp(doneToday[0].timestamp)} by ${doneToday[0].countedBy}${doneToday.length > 1 ? ` (${doneToday.length} counts)` : ''}` : 'Not counted yet today'}
        </p>
      </div>

      {done && <p role="status" className="text-xs bg-emerald-50 border border-emerald-100 text-emerald-800 rounded-lg px-3 py-2">{done}</p>}

      {!canCount ? <p className="text-xs text-slate-500">Your role can read the counts but not record one.</p> : items.length === 0 ? (
        <p className="text-xs text-slate-500">There are no {location} stock items in Inventory yet.</p>
      ) : (
        <form onSubmit={submit} aria-label={`Stock count ${location}`} className="space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400">
                <tr><th scope="col" className="py-1.5 font-semibold">Item</th><th scope="col" className="font-semibold text-right">On record</th><th scope="col" className="font-semibold text-right">Counted</th><th scope="col" className="font-semibold text-right">Difference</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map(i => {
                  const raw = (values[i.id] ?? '').trim();
                  const diff = raw === '' ? null : gram(Number(raw) - i.stock);
                  return (
                    <tr key={i.id}>
                      <th scope="row" className="py-1.5 font-semibold text-slate-800">{i.name} <span className="font-normal text-slate-400">{i.sku}</span></th>
                      <td className="text-right whitespace-nowrap">{i.stock} {i.unit}</td>
                      <td className="text-right">
                        <input type="number" inputMode="decimal" min="0" step="any" value={values[i.id] ?? ''} placeholder="-"
                          onChange={e => { setValues(v => ({ ...v, [i.id]: e.target.value })); setError(''); setDone(''); }}
                          aria-label={`Counted ${i.name}`} className={input} />
                      </td>
                      <td className={`text-right font-bold whitespace-nowrap ${diff === null ? 'text-slate-300' : diff === 0 ? 'text-emerald-700' : diff < 0 ? 'text-red-600' : 'text-amber-700'}`}>
                        {diff === null ? '-' : diff === 0 ? 'Matches' : `${signed(diff)} ${i.unit}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setValues(Object.fromEntries(items.map(i => [i.id, String(i.stock)])))} className={button}>Fill with the stock on record</button>
            <button type="button" onClick={() => { setValues({}); setError(''); }} className={button}>Clear</button>
            <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
              <input type="checkbox" checked={adjust} onChange={e => setAdjust(e.target.checked)} /> Set stock to the counted quantities
            </label>
          </div>
          <label className="block text-xs font-semibold text-slate-600 space-y-1">Notes (for example the reason for a shortage)
            <input maxLength={500} value={notes} onChange={e => setNotes(e.target.value)} className="w-full text-sm p-2 border border-slate-200 rounded-lg bg-white" />
          </label>
          <p className="text-xs text-slate-600" aria-live="polite">
            {rows.length === 0 ? 'Nothing counted yet.' : `${rows.length} counted, ${off.length} with a difference${off.length ? ` (worth ${usd(offValue)} at cost)` : ''}.`}
          </p>
          {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
          <button type="submit" disabled={rows.length === 0} className={primary}>Record count</button>
        </form>
      )}

      {mine.length > 0 && (
        <div>
          <h4 className="text-xs font-bold text-slate-700 mb-1">Recent counts</h4>
          <div className="space-y-1">
            {mine.slice(0, 5).map(c => {
              const offs = c.items.filter(l => l.variance !== 0);
              return (
                <details key={c.id} className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs">
                  <summary className="cursor-pointer flex flex-wrap gap-x-3">
                    <span className="font-bold text-slate-800">{c.countNumber || 'Saving...'}</span>
                    <span>{c.date} {stamp(c.timestamp)}</span><span>{c.countedBy}</span>
                    <span>{c.items.length} counted</span>
                    <span className={offs.length ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>{offs.length ? `${offs.length} variance${offs.length === 1 ? '' : 's'} (${usd(varianceValueUSD(c))})` : 'No variances'}</span>
                  </summary>
                  <table className="w-full mt-1.5 text-[11px]">
                    <thead className="text-slate-400"><tr><th scope="col" className="text-left font-semibold">Item</th><th scope="col" className="text-right font-semibold">On record</th><th scope="col" className="text-right font-semibold">Counted</th><th scope="col" className="text-right font-semibold">Difference</th></tr></thead>
                    <tbody>{c.items.map(l => (
                      <tr key={l.inventoryId}><td>{l.name}</td><td className="text-right">{l.system} {l.unit}</td><td className="text-right">{l.counted} {l.unit}</td><td className={`text-right font-bold ${l.variance < 0 ? 'text-red-600' : l.variance > 0 ? 'text-amber-700' : 'text-slate-500'}`}>{l.variance === 0 ? '0' : signed(l.variance)}</td></tr>
                    ))}</tbody>
                  </table>
                  <p className="mt-1 text-[11px] text-slate-500">{c.adjusted ? 'Stock was set to the count.' : 'Stock was left as it was.'}{c.notes ? ` Notes: ${c.notes}` : ''}</p>
                </details>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
