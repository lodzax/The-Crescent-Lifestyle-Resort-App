import React, { useState } from 'react';
import { FileText, Plus, Trash2, Search, ChevronDown, ChevronRight, CheckCircle2, Download, Pencil } from 'lucide-react';
import { CurrencyType, POSItem, Quotation, QuotationStatus } from '../types';
import { CompanySettings } from '../company';
import { currencyRates } from '../data';
import { effectiveVatRate } from '../vat';
import { formatAmount } from '../invoiceMoney';
import { isExpired, quotationAmounts, today } from '../quotationMoney';
import { buildQuotationPdf } from '../quotationPdf';
import { LOGO_BW } from '../logo';
import { uid } from '../utils';
import Pagination, { usePagination } from './Pagination';

interface Props {
  quotations: Quotation[];
  menu: POSItem[];
  company: CompanySettings;
  onSave: (quote: Quotation) => void;
}

interface Line { key: string; description: string; quantity: string; unitPrice: string }

const newLine = (): Line => ({ key: uid('L'), description: '', quantity: '1', unitPrice: '' });
const inDays = (n: number) => new Date(Date.parse(today()) + n * 86_400_000).toISOString().slice(0, 10);
const blank = () => ({ id: '', customerName: '', customerEmail: '', customerPhone: '', currency: 'USD' as CurrencyType, validUntil: inDays(14), notes: '' });
const STATUSES: QuotationStatus[] = ['Draft', 'Sent', 'Accepted', 'Declined'];

export default function Quotations({ quotations, menu, company, onSave }: Props) {
  const [form, setForm] = useState(blank);
  const [lines, setLines] = useState<Line[]>(() => [newLine()]);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState('');

  const rates = currencyRates(company);
  const rate = rates.find(r => r.code === form.currency)?.rate || 1;
  const vatRate = effectiveVatRate(company);
  const priced = (ls: Line[]) => ls.map(l => ({ description: l.description.trim(), quantity: Number(l.quantity) || 0, unitPriceUSD: Number(l.unitPrice) || 0 }));
  const preview = quotationAmounts({ items: priced(lines), exchangeRate: rate, vatRate });
  const services = [...menu].sort((a, b) => a.name.localeCompare(b.name));
  const editing = quotations.find(q => q.id === form.id);

  const set = (patch: Partial<ReturnType<typeof blank>>) => { setForm(f => ({ ...f, ...patch })); setDone(''); };
  const setLine = (key: string, patch: Partial<Line>) => { setLines(ls => ls.map(l => l.key === key ? { ...l, ...patch } : l)); setDone(''); };
  const reset = () => { setForm(blank()); setLines([newLine()]); setError(''); };

  const addFromMenu = (id: string) => {
    const item = menu.find(m => m.id === id);
    if (!item) return;
    const line = { ...newLine(), description: item.name, unitPrice: String(item.priceUSD) };
    // Fill the first empty line rather than leaving it blank above the new one
    setLines(ls => ls.length === 1 && !ls[0].description && !ls[0].unitPrice ? [line] : [...ls, line]);
    setDone('');
  };

  const edit = (q: Quotation) => {
    setForm({ id: q.id, customerName: q.customerName, customerEmail: q.customerEmail, customerPhone: q.customerPhone, currency: q.currencySelected, validUntil: q.validUntil, notes: q.notes });
    setLines(q.items.map(i => ({ key: uid('L'), description: i.description, quantity: String(i.quantity), unitPrice: String(i.unitPriceUSD) })));
    setError(''); setDone('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customerName.trim()) return setError('Enter the customer name.');
    if (!form.validUntil || form.validUntil < today()) return setError('Choose a "valid until" date that is today or later.');
    const filled = lines.filter(l => l.description.trim() || l.unitPrice);
    if (filled.length === 0) return setError('Add at least one item.');
    for (const [n, l] of filled.entries()) {
      if (!l.description.trim()) return setError(`Line ${n + 1}: enter a description.`);
      if (!(Number(l.quantity) > 0)) return setError(`Line ${n + 1}: enter a quantity above zero.`);
      if (l.unitPrice === '' || !(Number(l.unitPrice) >= 0)) return setError(`Line ${n + 1}: enter the unit price.`);
    }
    const items = priced(filled);
    const amounts = quotationAmounts({ items, exchangeRate: rate, vatRate });
    onSave({
      id: editing?.id || uid('QT'),
      quoteNumber: editing?.quoteNumber || '',
      customerName: form.customerName.trim(),
      customerEmail: form.customerEmail.trim(),
      customerPhone: form.customerPhone.trim(),
      items,
      currencySelected: form.currency,
      exchangeRate: rate,
      vatRate,
      totalUSD: Math.round(items.reduce((s, i) => s + i.quantity * i.unitPriceUSD, 0) * 100) / 100,
      validUntil: form.validUntil,
      notes: form.notes.trim(),
      status: editing?.status || 'Draft',
      createdBy: editing?.createdBy || '',
      timestamp: editing?.timestamp || new Date().toISOString(),
    });
    setDone(`Quotation for ${form.customerName.trim()} (${formatAmount(amounts.total, form.currency)}) saved.`);
    reset();
  };

  const download = (q: Quotation) => buildQuotationPdf(q, company).save(`${q.quoteNumber}.pdf`);

  const q = search.trim().toLowerCase();
  const list = quotations.filter(x => !q ||
    [x.quoteNumber, x.customerName, x.customerEmail, x.status, ...x.items.map(i => i.description)].some(v => (v || '').toLowerCase().includes(q)));
  const pg = usePagination(list, q, 'crescent_page_quotations');

  const input = 'w-full text-sm p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand-400';
  const label = 'block text-xs font-semibold text-slate-600 space-y-1';
  const button = 'text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <h2 className="text-xl font-bold flex items-center gap-2"><FileText className="h-5 w-5" /> Quotations</h2>
        <p className="text-sm text-white/85">Prepare price quotations for customers and export them as PDF.</p>
      </div>

      <form onSubmit={submit} noValidate aria-label="Quotation" className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-100">
          <img src={LOGO_BW} alt="The Crescent Lifestyle logo" className="w-40" />
          <h3 className="text-sm font-bold text-slate-900">{editing ? `Edit ${editing.quoteNumber}` : 'New quotation'}</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className={label}>Customer name
            <input maxLength={120} value={form.customerName} onChange={e => set({ customerName: e.target.value })} className={input} />
          </label>
          <label className={label}>Email (optional)
            <input type="email" maxLength={190} value={form.customerEmail} onChange={e => set({ customerEmail: e.target.value })} className={input} />
          </label>
          <label className={label}>Phone (optional)
            <input maxLength={60} value={form.customerPhone} onChange={e => set({ customerPhone: e.target.value })} className={input} />
          </label>
          <label className={label}>Currency
            <select value={form.currency} onChange={e => set({ currency: e.target.value as CurrencyType })} className={input}>
              {rates.map(r => <option key={r.code} value={r.code}>{r.code} - {r.name}</option>)}
            </select>
          </label>
          <label className={label}>Valid until
            <input type="date" min={today()} value={form.validUntil} onChange={e => set({ validUntil: e.target.value })} className={input} />
          </label>
          <label className={label}>Add from price list
            <select value="" onChange={e => addFromMenu(e.target.value)} className={input}>
              <option value="">Choose an item or service…</option>
              {services.map(m => <option key={m.id} value={m.id}>{m.name} - ${m.priceUSD.toFixed(2)}</option>)}
            </select>
          </label>
        </div>

        <div className="space-y-2">
          {lines.map((l, n) => (
            <div key={l.key} className="grid grid-cols-12 gap-2 items-end bg-slate-50 border border-slate-200 rounded-lg p-2">
              <label className={`${label} col-span-12 md:col-span-6`}>Description
                <input maxLength={300} value={l.description} onChange={e => setLine(l.key, { description: e.target.value })} aria-label={`Description ${n + 1}`} className={input} />
              </label>
              <label className={`${label} col-span-3 md:col-span-1`}>Qty
                <input type="number" inputMode="decimal" min="0" step="any" value={l.quantity} onChange={e => setLine(l.key, { quantity: e.target.value })} aria-label={`Quantity ${n + 1}`} className={input} />
              </label>
              <label className={`${label} col-span-4 md:col-span-2`}>Unit price (USD)
                <input type="number" inputMode="decimal" min="0" step="0.01" value={l.unitPrice} onChange={e => setLine(l.key, { unitPrice: e.target.value })} aria-label={`Unit price ${n + 1}`} className={input} />
              </label>
              <div className="col-span-4 md:col-span-2 text-right text-sm font-bold pb-2">{formatAmount(preview.lines[n].amount, form.currency)}</div>
              <button type="button" onClick={() => setLines(ls => ls.length > 1 ? ls.filter(x => x.key !== l.key) : [newLine()])} aria-label={`Remove line ${n + 1}`} className="col-span-1 justify-self-end p-2 text-slate-400 hover:text-red-600 cursor-pointer">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <button type="button" onClick={() => setLines(ls => [...ls, newLine()])} className={button}>
              <Plus className="h-3.5 w-3.5" /> Add line
            </button>
            <div className="text-right text-sm">
              {vatRate > 0 && <div className="text-xs text-slate-500">Includes VAT {vatRate}%: {formatAmount(preview.tax, form.currency)}</div>}
              <div>Total ({form.currency}) <strong>{formatAmount(preview.total, form.currency)}</strong></div>
              {form.currency !== 'USD' && <div className="text-xs text-slate-500">at {rate} {form.currency} per USD</div>}
            </div>
          </div>
        </div>

        <label className={label}>Notes / terms (printed on the quotation)
          <textarea rows={2} maxLength={1000} value={form.notes} onChange={e => set({ notes: e.target.value })} className={input} />
        </label>
        {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {done && <span role="status" className="text-xs text-emerald-700 flex items-center gap-1"><CheckCircle2 className="h-4 w-4" /> {done}</span>}
          {editing && <button type="button" onClick={reset} className={button}>Cancel editing</button>}
          <button type="submit" className="text-sm font-semibold px-4 py-2 rounded-lg bg-brand-800 hover:bg-brand-900 text-gold-100 flex items-center gap-1.5 cursor-pointer">
            <FileText className="h-4 w-4" /> {editing ? 'Save changes' : 'Save quotation'}
          </button>
        </div>
      </form>

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">Saved quotations</h3>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search number, customer or item" aria-label="Search quotations" className={`${input} pl-8 sm:w-72`} />
          </div>
        </div>

        {list.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">{q ? 'No quotations match your search.' : 'No quotations yet.'}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {pg.pageItems.map(quote => {
              const open = openId === quote.id;
              const Chevron = open ? ChevronDown : ChevronRight;
              const amounts = quotationAmounts(quote);
              const money = (n: number) => formatAmount(n, quote.currencySelected);
              const saving = !quote.quoteNumber; // the number arrives once the server has saved it
              return (
                <li key={quote.id} className="py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <button type="button" onClick={() => setOpenId(open ? '' : quote.id)} aria-expanded={open} className="flex-1 min-w-[16rem] flex flex-wrap items-center gap-x-3 gap-y-1 text-left cursor-pointer">
                      <Chevron className="h-3.5 w-3.5 text-slate-400" />
                      <span className="font-bold text-slate-900">{quote.quoteNumber || 'Saving…'}</span>
                      <span className="flex-1">{quote.customerName}</span>
                      <span className={isExpired(quote) ? 'text-rose-600 font-semibold' : 'text-slate-500'}>{isExpired(quote) ? 'Expired' : 'Valid until'} {quote.validUntil}</span>
                      <span className="font-bold">{money(amounts.total)}</span>
                    </button>
                    <select value={quote.status} onChange={e => onSave({ ...quote, status: e.target.value as QuotationStatus })} disabled={saving} aria-label={`Status of ${quote.quoteNumber}`} className="p-1.5 rounded-lg border border-slate-200 bg-white cursor-pointer">
                      {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <button type="button" onClick={() => edit(quote)} disabled={saving || quote.status === 'Accepted'} title={quote.status === 'Accepted' ? 'An accepted quotation cannot be edited' : undefined} className={button}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button type="button" onClick={() => download(quote)} disabled={saving} className={button}>
                      <Download className="h-3.5 w-3.5" /> PDF
                    </button>
                  </div>
                  {open && (
                    <div className="mt-2 ml-6 overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="text-slate-400"><tr><th className="py-1">Description</th><th className="text-right">Qty</th><th className="text-right">Unit price</th><th className="text-right">Amount</th></tr></thead>
                        <tbody>
                          {quote.items.map((i, n) => (
                            <tr key={n} className="border-t border-slate-100">
                              <td className="py-1">{i.description}</td><td className="text-right">{i.quantity}</td>
                              <td className="text-right">{money(amounts.lines[n].unit)}</td><td className="text-right">{money(amounts.lines[n].amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p className="text-slate-500 mt-1">Prepared by {quote.createdBy}{quote.customerEmail && ` · ${quote.customerEmail}`}{quote.customerPhone && ` · ${quote.customerPhone}`}</p>
                      {quote.notes && <p className="text-slate-500 whitespace-pre-line">Notes: {quote.notes}</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="quotations" />
      </div>
    </div>
  );
}
