import React, { useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { PosSession } from '../types';
import { formatAmount } from '../invoiceMoney';

const input = 'w-full text-sm p-2 border border-slate-300 rounded-lg bg-white text-right focus:outline-none focus:ring-2 focus:ring-brand-400';
const primary = 'text-sm font-semibold px-4 py-2 rounded-lg bg-brand-800 hover:bg-brand-900 text-gold-100 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

// One amount per till currency
function CashFields({ currencies, values, onChange, prefix }: { currencies: string[]; values: Record<string, string>; onChange: (code: string, value: string) => void; prefix: string }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {currencies.map(code => (
        <label key={code} className="block text-xs font-semibold text-slate-600 space-y-1">
          {prefix} ({code})
          <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={values[code] ?? ''} onChange={e => onChange(code, e.target.value)} className={input} />
        </label>
      ))}
    </div>
  );
}

const numbers = (currencies: string[], values: Record<string, string>) => Object.fromEntries(currencies.map(c => [c, Number(values[c] || 0)]));

export function SessionOpenForm({ currencies, terminal, onOpen }: { currencies: string[]; terminal: string; onOpen: (openingFloat: Record<string, number>) => Promise<void> }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Object.values(numbers(currencies, values)).some(n => !(n >= 0))) return setError('Opening cash cannot be negative.');
    setBusy(true); setError('');
    try { await onOpen(numbers(currencies, values)); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} noValidate aria-label="Open POS session" className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-6 max-w-2xl mx-auto space-y-4">
      <div className="text-center space-y-1">
        <Lock className="h-8 w-8 text-slate-300 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">{terminal} is closed</h3>
        <p className="text-sm text-slate-500">Open a POS session to use this terminal. Enter the cash already in the drawer (leave blank if none).</p>
      </div>
      <CashFields currencies={currencies} values={values} onChange={(c, v) => setValues(s => ({ ...s, [c]: v }))} prefix="Opening cash" />
      {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
      <button type="submit" disabled={busy} className={`${primary} w-full`}><Unlock className="h-4 w-4" /> {busy ? 'Opening…' : 'Open POS session'}</button>
    </form>
  );
}

export function SessionBar({ currencies, session, canClose, onClose }: { currencies: string[]; session: PosSession; canClose: boolean; onClose: (counted: Record<string, number>, notes: string) => Promise<void> }) {
  const [closing, setClosing] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const complete = currencies.every(c => (values[c] ?? '') !== '' && Number(values[c]) >= 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complete) return setError('Enter your cash count for every currency. Type 0 where you have none.');
    const counted = numbers(currencies, values);
    const summary = currencies.map(c => formatAmount(counted[c], c)).join(', ');
    if (!window.confirm(`Close the ${session.terminal} session with a cash count of ${summary}? It cannot be reopened.`)) return;
    setBusy(true); setError('');
    try { await onClose(counted, notes.trim()); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  };

  return (
    <div className="bg-white rounded-xl border border-emerald-200 shadow-sm p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-700 flex items-center gap-2">
          <Unlock className="h-4 w-4 text-emerald-600" />
          <span><strong>{session.terminal}</strong> session opened by {session.openedBy} on {new Date(session.openedAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
        </p>
        {!closing && (
          <button type="button" onClick={() => { setClosing(true); setError(''); }} disabled={!canClose} title={canClose ? undefined : `Only ${session.openedBy} or a manager can close this session`} className={primary}>
            <Lock className="h-4 w-4" /> Close session
          </button>
        )}
      </div>
      {closing && (
        <form onSubmit={submit} noValidate aria-label="Close POS session" className="border-t border-slate-100 pt-3 space-y-3">
          <p className="text-sm text-slate-600">Count all the cash in the drawer, including the opening cash, and enter the total for each currency.</p>
          <CashFields currencies={currencies} values={values} onChange={(c, v) => { setValues(s => ({ ...s, [c]: v })); setError(''); }} prefix="Cash counted" />
          <label className="block text-xs font-semibold text-slate-600 space-y-1">Notes (optional)
            <input maxLength={500} value={notes} onChange={e => setNotes(e.target.value)} className={`${input} text-left`} />
          </label>
          {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setClosing(false)} className="text-sm px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer">Cancel</button>
            <button type="submit" disabled={busy || !complete} className={primary}>{busy ? 'Closing…' : 'Submit count and close'}</button>
          </div>
        </form>
      )}
    </div>
  );
}
