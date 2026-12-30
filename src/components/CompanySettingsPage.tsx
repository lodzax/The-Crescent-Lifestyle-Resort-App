import React, { useEffect, useState } from 'react';
import { Settings, Save, CheckCircle2 } from 'lucide-react';
import { COMPANY_FIELD_LIMITS, COMPANY_RATE_LIMITS, CompanyRateField, CompanySettings, CompanyTextField, isValidRate } from '../company';
import CompanyDetails from './CompanyDetails';
import { CURRENCY_RATE_MAX, CURRENCY_RATE_MIN, CustomCurrency, MAX_CUSTOM_CURRENCIES, currenciesProblem, currencyProblem, normalCode } from '../currencies';

interface Props {
  company: CompanySettings;
  onSave: (company: CompanySettings) => void;
}

const FIELDS: { key: CompanyTextField; label: string; placeholder: string; type?: string }[] = [
  { key: 'name', label: 'Company name', placeholder: 'The Crescent Lifestyle' },
  { key: 'address', label: 'Company address', placeholder: 'Street, city, country' },
  { key: 'phone', label: 'Contact number', placeholder: '+000 000 000 000', type: 'tel' },
  { key: 'email', label: 'Email', placeholder: 'accounts@example.com', type: 'email' },
  { key: 'vatNumber', label: 'VAT number', placeholder: 'VAT registration number' },
  { key: 'tinNumber', label: 'TIN number', placeholder: 'Taxpayer identification number' },
];

const RATE_FIELDS: { key: CompanyRateField; label: string; hint: string }[] = [
  { key: 'vatRate', label: 'VAT rate (%)', hint: 'Used when prices include VAT' },
  { key: 'zarRate', label: 'South African Rand (ZAR)', hint: 'Rand per 1 USD' },
  { key: 'bwpRate', label: 'Botswana Pula (BWP)', hint: 'Pula per 1 USD. Leave blank to hide BWP' },
];

// Rates are edited as text so that "15." can be typed on the way to "15.5"
const rateText = (c: CompanySettings): Record<CompanyRateField, string> => ({
  vatRate: String(c.vatRate), zarRate: String(c.zarRate), bwpRate: c.bwpRate ? String(c.bwpRate) : '',
});

// A new currency being typed, as text
const blankCurrency = () => ({ code: '', name: '', symbol: '', rate: '', cash: true });

export default function CompanySettingsPage({ company, onSave }: Props) {
  const [form, setForm] = useState(company);
  const [currencies, setCurrencies] = useState<CustomCurrency[]>(company.currencies || []);
  const [currencyRateText, setCurrencyRateText] = useState<Record<string, string>>(() => Object.fromEntries((company.currencies || []).map(c => [c.code, String(c.rate)])));
  const [newCurrency, setNewCurrency] = useState(blankCurrency());
  const [currencyError, setCurrencyError] = useState('');
  const savedCodes = new Set((company.currencies || []).map(c => c.code));
  const [rateInput, setRateInput] = useState(() => rateText(company));
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  // Follow changes made on another computer, unless this form has unsaved edits
  useEffect(() => {
    if (dirty) return;
    setForm(company); setRateInput(rateText(company));
    setCurrencies(company.currencies || []);
    setCurrencyRateText(Object.fromEntries((company.currencies || []).map(c => [c.code, String(c.rate)])));
  }, [company, dirty]);

  const touch = () => { setDirty(true); setSaved(false); };
  const addCurrency = () => {
    const rate = Number(newCurrency.rate);
    const entry: CustomCurrency = { code: normalCode(newCurrency.code), name: newCurrency.name.trim(), symbol: newCurrency.symbol.trim(), rate, cash: newCurrency.cash, active: true };
    const problem = currencyProblem(entry) || (currencies.some(c => c.code === entry.code) ? `${entry.code} is already in the list.` : currencies.length >= MAX_CUSTOM_CURRENCIES ? `At most ${MAX_CUSTOM_CURRENCIES} extra currencies can be added.` : null);
    if (problem) return setCurrencyError(problem);
    setCurrencies(list => [...list, entry]);
    setCurrencyRateText(t => ({ ...t, [entry.code]: String(entry.rate) }));
    setNewCurrency(blankCurrency());
    setCurrencyError('');
    touch();
  };
  const changeCurrencyField = (code: string, patch: Partial<CustomCurrency>) => { setCurrencies(list => list.map(c => c.code === code ? { ...c, ...patch } : c)); touch(); };
  const changeCurrencyRate = (code: string, text: string) => {
    setCurrencyRateText(t => ({ ...t, [code]: text }));
    const n = Number(text);
    if (text.trim() !== '' && Number.isFinite(n)) setCurrencies(list => list.map(c => c.code === code ? { ...c, rate: n } : c));
    touch();
  };
  const removeUnsaved = (code: string) => { setCurrencies(list => list.filter(c => c.code !== code)); touch(); };

  const change = (key: string, value: string) => {
    setForm(f => ({ ...f, [key]: value }));
    setDirty(true);
    setSaved(false);
  };

  const changeVatMode = (included: boolean) => {
    setForm(f => ({ ...f, pricesIncludeVat: included }));
    setDirty(true);
    setSaved(false);
  };

  const changeRate = (key: CompanyRateField, value: string) => {
    setRateInput(r => ({ ...r, [key]: value }));
    setDirty(true);
    setSaved(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = { ...form };
    for (const { key } of FIELDS) clean[key] = clean[key].trim();
    if (!clean.name) return setError('Enter the company name.');
    for (const { key, label } of RATE_FIELDS) {
      const text = rateInput[key].trim();
      const value = text === '' && key === 'bwpRate' ? 0 : Number(text || NaN);
      if (!isValidRate(key, value)) return setError(`Enter a valid number for ${label}.`);
      clean[key] = value;
    }
    for (const c of currencies) {
      const text = (currencyRateText[c.code] ?? '').trim();
      if (text === '' || !(Number(text) > 0)) return setError(`Enter a rate for ${c.code}.`);
    }
    const problem = currenciesProblem(currencies);
    if (problem) return setError(problem);
    clean.currencies = currencies.map(c => ({ ...c, name: c.name.trim(), symbol: c.symbol.trim() }));
    setError('');
    onSave(clean);
    setForm(clean);
    setRateInput(rateText(clean));
    setDirty(false);
    setSaved(true);
  };

  const input = 'w-full text-sm p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand-400';

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <h2 className="text-xl font-bold flex items-center gap-2"><Settings className="h-5 w-5" /> Settings</h2>
        <p className="text-sm text-white/85">Company details, VAT rate and exchange rates.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <form onSubmit={submit} aria-label="Company settings" noValidate className="lg:col-span-2 bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FIELDS.map(f => (
              <label key={f.key} className={`block text-xs font-semibold text-slate-600 space-y-1 ${f.key === 'address' || f.key === 'name' ? 'sm:col-span-2' : ''}`}>
                {f.label}
                {f.key === 'address' ? (
                  <textarea rows={3} maxLength={COMPANY_FIELD_LIMITS[f.key]} value={form[f.key]} onChange={e => change(f.key, e.target.value)} placeholder={f.placeholder} className={input} />
                ) : (
                  <input type={f.type || 'text'} maxLength={COMPANY_FIELD_LIMITS[f.key]} value={form[f.key]} onChange={e => change(f.key, e.target.value)} placeholder={f.placeholder} className={input} />
                )}
              </label>
            ))}
          </div>
          <fieldset className="border-t border-slate-200 pt-3 space-y-2">
            <legend className="text-xs font-bold text-slate-500 pr-2">Tax and exchange rates</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {RATE_FIELDS.map(f => (
                <label key={f.key} className="block text-xs font-semibold text-slate-600 space-y-1">
                  {f.label}
                  <input type="number" inputMode="decimal" step="any" min={COMPANY_RATE_LIMITS[f.key].min} max={COMPANY_RATE_LIMITS[f.key].max}
                    value={rateInput[f.key]} onChange={e => changeRate(f.key, e.target.value)} className={input} />
                  <span className="block text-[11px] font-normal text-slate-400">{f.hint}</span>
                </label>
              ))}
            </div>
            <label className="flex items-start gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
              <input type="checkbox" checked={form.pricesIncludeVat} onChange={e => changeVatMode(e.target.checked)} className="mt-0.5" />
              <span>
                Prices include VAT
                <span className="block text-[11px] font-normal text-slate-400">Off: no VAT is charged or shown. On: new receipts and invoices show the VAT contained in the price. It is never added on top.</span>
              </span>
            </label>
          </fieldset>
          <fieldset className="border-t border-slate-200 pt-3 space-y-3" aria-label="Other currencies">
            <legend className="text-xs font-bold text-slate-500 pr-2">Other currencies</legend>
            <p className="text-[11px] text-slate-500">US dollars, Rand and Pula are always available. Add any other currency you take or pay in. Enter its rate as how many of it make 1 USD. A currency marked <strong>Cash at tills</strong> is counted at every till session. A currency cannot be deleted once saved, because sales and invoices refer to it: switch it off to stop using it. Press <strong>Save settings</strong> to keep your changes.</p>
            {currencies.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <caption className="sr-only">Added currencies</caption>
                  <thead className="text-slate-400"><tr><th scope="col" className="py-1">Code</th><th scope="col">Name</th><th scope="col">Symbol</th><th scope="col">Per 1 USD</th><th scope="col">Cash at tills</th><th scope="col">In use</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
                  <tbody>
                    {currencies.map(c => (
                      <tr key={c.code} className="border-t border-slate-100 align-middle">
                        <th scope="row" className="py-1.5 pr-2 font-bold text-slate-900 text-left">{c.code}</th>
                        <td className="pr-2">{c.name}</td>
                        <td className="pr-2">{c.symbol}</td>
                        <td className="pr-2"><input type="number" inputMode="decimal" step="any" min={CURRENCY_RATE_MIN} max={CURRENCY_RATE_MAX} value={currencyRateText[c.code] ?? ''} onChange={e => changeCurrencyRate(c.code, e.target.value)} aria-label={`Rate for ${c.code}`} className="w-28 text-sm p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand-400" /></td>
                        <td className="pr-2"><input type="checkbox" checked={c.cash} onChange={e => changeCurrencyField(c.code, { cash: e.target.checked })} aria-label={`${c.code} cash at tills`} /></td>
                        <td className="pr-2"><input type="checkbox" checked={c.active} onChange={e => changeCurrencyField(c.code, { active: e.target.checked })} aria-label={`${c.code} in use`} /></td>
                        <td>{!savedCodes.has(c.code) && <button type="button" onClick={() => removeUnsaved(c.code)} aria-label={`Remove ${c.code}`} className="text-[11px] font-bold px-1.5 py-1 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer">Remove</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div role="group" aria-label="Add a currency" className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <label className="block text-xs font-semibold text-slate-600 space-y-1">Currency code
                  <input maxLength={3} value={newCurrency.code} onChange={e => { setNewCurrency(n => ({ ...n, code: e.target.value.toUpperCase() })); setCurrencyError(''); }} placeholder="EUR" className={input} />
                </label>
                <label className="block text-xs font-semibold text-slate-600 space-y-1 sm:col-span-2">Currency name
                  <input maxLength={60} value={newCurrency.name} onChange={e => { setNewCurrency(n => ({ ...n, name: e.target.value })); setCurrencyError(''); }} placeholder="Euro" className={input} />
                </label>
                <label className="block text-xs font-semibold text-slate-600 space-y-1">Symbol
                  <input maxLength={5} value={newCurrency.symbol} onChange={e => { setNewCurrency(n => ({ ...n, symbol: e.target.value })); setCurrencyError(''); }} placeholder="€" className={input} />
                </label>
                <label className="block text-xs font-semibold text-slate-600 space-y-1">Rate (per 1 USD)
                  <input type="number" inputMode="decimal" step="any" min={CURRENCY_RATE_MIN} max={CURRENCY_RATE_MAX} value={newCurrency.rate} onChange={e => { setNewCurrency(n => ({ ...n, rate: e.target.value })); setCurrencyError(''); }} placeholder="0.92" className={input} />
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                <input type="checkbox" checked={newCurrency.cash} onChange={e => setNewCurrency(n => ({ ...n, cash: e.target.checked }))} /> Accept as cash at the tills
              </label>
              {currencyError && <p role="alert" className="text-xs text-rose-600">{currencyError}</p>}
              <button type="button" onClick={addCurrency} className="text-xs font-bold px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer">Add currency</button>
            </div>
          </fieldset>
          {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
          <div className="flex items-center justify-end gap-3">
            {saved && <span role="status" className="text-xs text-emerald-700 flex items-center gap-1"><CheckCircle2 className="h-4 w-4" /> Saved</span>}
            <button type="submit" disabled={!dirty} className="text-sm font-semibold px-4 py-2 rounded-lg bg-brand-800 hover:bg-brand-900 disabled:opacity-40 disabled:cursor-not-allowed text-gold-100 flex items-center gap-1.5 cursor-pointer">
              <Save className="h-4 w-4" /> Save settings
            </button>
          </div>
        </form>

        <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-2">
          <h3 className="text-xs font-bold text-slate-500">Preview on receipts</h3>
          <div className="border border-dashed border-slate-300 rounded-lg p-3 text-center space-y-1">
            <div className="font-bold text-sm text-slate-900">{form.name || 'Company name'}</div>
            <CompanyDetails company={form} className="text-[11px] text-slate-500 leading-snug break-words" />
          </div>
        </div>
      </div>
    </div>
  );
}
