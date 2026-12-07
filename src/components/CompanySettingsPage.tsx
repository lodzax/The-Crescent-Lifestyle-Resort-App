import React, { useEffect, useState } from 'react';
import { Settings, Save, CheckCircle2 } from 'lucide-react';
import { COMPANY_FIELD_LIMITS, COMPANY_RATE_LIMITS, CompanyRateField, CompanySettings, CompanyTextField, isValidRate } from '../company';
import CompanyDetails from './CompanyDetails';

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

export default function CompanySettingsPage({ company, onSave }: Props) {
  const [form, setForm] = useState(company);
  const [rateInput, setRateInput] = useState(() => rateText(company));
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  // Follow changes made on another computer, unless this form has unsaved edits
  useEffect(() => { if (!dirty) { setForm(company); setRateInput(rateText(company)); } }, [company, dirty]);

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
