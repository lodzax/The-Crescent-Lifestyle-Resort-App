import React, { useMemo, useRef, useState } from 'react';
import { Wallet, Plus, Pencil, Trash2, Search, Download, CheckCircle2, Save } from 'lucide-react';
import { CurrencyType, Expense, ExpenseStatus, OperationalRole } from '../types';
import { CompanySettings } from '../company';
import { currencyRates } from '../data';
import { cents } from '../saleMoney';
import { expenseCurrencies, knownCurrencies } from '../currencies';
import { formatAmount } from '../invoiceMoney';
import { today } from '../quotationMoney';
import { canDeleteExpense } from '../permissions';
import { EXPENSE_CATEGORIES, EXPENSE_DEPARTMENTS, EXPENSE_PAYMENT_METHODS, EXPENSE_STATUSES, expenseProblem, filterExpenses, monthLabel, summarise, toUSD, Slice } from '../expenses';
import { exportToCSV, uid } from '../utils';
import Pagination, { usePagination } from './Pagination';

interface Props {
  expenses: Expense[];
  role: OperationalRole;
  company: CompanySettings;
  onSave: (expense: Expense, isNew: boolean) => void;
  onDelete: (expense: Expense) => void;
}

const usd = (n: number) => formatAmount(n, 'USD');
const input = 'w-full text-sm p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand-400';
const label = 'block text-xs font-semibold text-slate-600 space-y-1';
const button = 'text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const STATUS_STYLE: Record<ExpenseStatus, string> = {
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Approved: 'bg-sky-50 text-sky-700 border-sky-200',
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const blank = () => ({ id: '', date: today(), category: '', department: '', payee: '', description: '', amount: '', currency: 'USD' as CurrencyType, paymentMethod: 'Bank Transfer', reference: '', status: 'Pending' as ExpenseStatus, notes: '' });

const day = (offset = 0) => new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + offset * 86_400_000).toISOString().slice(0, 10);
const monthStart = () => today().slice(0, 8) + '01';
const yearStart = () => today().slice(0, 5) + '01-01';

function Breakdown({ title, rows, total }: { title: string; rows: Slice[]; total: number }) {
  return (
    <section aria-label={title} className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4">
      <h3 className="text-sm font-bold text-slate-900 mb-2">{title}</h3>
      {rows.length === 0 ? <p className="text-xs text-slate-400 py-4 text-center">No expenses in this period.</p> : (
        <table className="w-full text-xs">
          <caption className="sr-only">{title}</caption>
          <thead className="text-slate-400 text-left"><tr><th scope="col" className="py-1 font-semibold">Name</th><th scope="col" className="font-semibold text-right">Count</th><th scope="col" className="font-semibold text-right">Total (USD)</th><th scope="col" className="font-semibold text-right w-12">Share</th></tr></thead>
          <tbody>
            {rows.map(r => {
              const share = total > 0 ? Math.round((r.totalUSD / total) * 100) : 0;
              return (
                <tr key={r.name} className="border-t border-slate-100 align-middle">
                  <th scope="row" className="py-1.5 pr-2 font-medium text-slate-800 text-left">
                    {title.includes('month') ? monthLabel(r.name) : r.name}
                    <div className="h-1.5 mt-1 rounded bg-slate-100" aria-hidden="true"><div className="h-1.5 rounded bg-brand-600" style={{ width: `${share}%` }} /></div>
                  </th>
                  <td className="text-right text-slate-500">{r.count}</td>
                  <td className="text-right font-semibold">{usd(r.totalUSD)}</td>
                  <td className="text-right text-slate-500">{share}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default function Expenses({ expenses, role, company, onSave, onDelete }: Props) {
  const [form, setForm] = useState(blank);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState('');
  const [category, setCategory] = useState('All');
  const [department, setDepartment] = useState('All');
  const [status, setStatus] = useState('All');
  const [search, setSearch] = useState('');

  const rates = currencyRates(company);
  const editing = expenses.find(e => e.id === form.id);
  const currencies = expenseCurrencies(company).filter(c => rates.some(r => r.code === c) || c === form.currency);
  // The rate is fixed when an expense is captured; changing the currency of an edit uses today's rate
  const rateFor = (c: CurrencyType) => c === 'USD' ? 1 : editing && editing.currency === c ? editing.exchangeRate : rates.find(r => r.code === c)?.rate || 0;
  const rate = rateFor(form.currency);
  const amountNum = Number(form.amount);
  const preview = amountNum > 0 && rate > 0 ? toUSD(amountNum, rate) : 0;

  const set = (patch: Partial<ReturnType<typeof blank>>) => { setForm(f => ({ ...f, ...patch })); setDone(''); };
  const reset = () => { setForm(blank()); setError(''); };

  const filtered: Expense[] = useMemo(() => filterExpenses(expenses, { from, to, category, department, status, q: search }), [expenses, from, to, category, department, status, search]);
  const summary = useMemo(() => summarise(filtered), [filtered]);
  const filterKey = `${from}|${to}|${category}|${department}|${status}|${search}`;
  const pg = usePagination(filtered, filterKey, 'crescent_page_expenses');

  const startEdit = (e: Expense) => {
    setForm({ id: e.id, date: e.date, category: e.category, department: e.department, payee: e.payee, description: e.description, amount: String(e.amount), currency: e.currency, paymentMethod: e.paymentMethod, reference: e.reference, status: e.status, notes: e.notes || '' });
    setError(''); setDone('');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    formRef.current?.querySelector<HTMLElement>('select, input')?.focus();
  };

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!(amountNum > 0)) return setError('Enter an amount above zero.');
    if (!(rate > 0)) return setError(`There is no ${form.currency} rate. An administrator can set it in Settings.`);
    const expense: Expense = {
      id: editing?.id || uid('EX'),
      expenseNumber: editing?.expenseNumber || '',
      date: form.date,
      category: form.category,
      department: form.department,
      payee: form.payee.trim(),
      description: form.description.trim(),
      amount: cents(amountNum),
      currency: form.currency,
      exchangeRate: rate,
      amountUSD: toUSD(cents(amountNum), rate),
      paymentMethod: form.paymentMethod,
      reference: form.reference.trim(),
      status: form.status,
      notes: form.notes.trim(),
      capturedBy: editing?.capturedBy || '',
      timestamp: editing?.timestamp || new Date().toISOString(),
    };
    const problem = expenseProblem(expense, knownCurrencies(company));
    if (problem) return setError(problem);
    onSave(expense, !editing);
    setDone(`${editing ? 'Changes to the expense for' : 'Expense for'} ${expense.payee} (${formatAmount(expense.amount, expense.currency)}) saved.`);
    reset();
  };

  const remove = (e: Expense) => {
    if (!window.confirm(`Delete expense ${e.expenseNumber} (${e.payee}, ${formatAmount(e.amount, e.currency)})? The deletion is recorded in the audit log. This cannot be undone.`)) return;
    if (form.id === e.id) reset();
    onDelete(e);
  };

  const setStatusOf = (e: Expense, s: ExpenseStatus) => onSave({ ...e, status: s }, false);

  const exportCsv = () => exportToCSV(filtered.map(e => ({
    Number: e.expenseNumber, Date: e.date, Category: e.category, Department: e.department, Payee: e.payee, Description: e.description,
    Currency: e.currency, Amount: e.amount, 'Rate (per USD)': e.exchangeRate, 'Amount (USD)': e.amountUSD, 'Payment method': e.paymentMethod,
    Reference: e.reference, Status: e.status, 'Captured by': e.capturedBy,
  })), `expenses-${today()}`);

  const preset = (name: string, start: string, end: string) => {
    const on = from === start && to === end;
    return (
      <button type="button" onClick={() => { setFrom(start); setTo(end); }} aria-pressed={on}
        className={`text-xs font-bold px-2.5 py-2 rounded-lg border cursor-pointer ${on ? 'bg-brand-800 text-gold-100 border-brand-800' : 'border-slate-200 hover:bg-slate-100'}`}>{name}</button>
    );
  };
  const filterLabel = 'flex items-center gap-1.5 text-xs font-semibold text-slate-600';
  const filtersActive = category !== 'All' || department !== 'All' || status !== 'All' || search.trim() !== '' || from !== '' || to !== '';

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <h2 className="text-xl font-bold flex items-center gap-2"><Wallet className="h-5 w-5" /> Expenses</h2>
        <p className="text-sm text-white/85">Capture what the resort spends and keep track of company-wide expenditure. Totals are in US dollars.</p>
      </div>

      <form ref={formRef} onSubmit={submit} aria-label="Expense" className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">{editing ? `Edit ${editing.expenseNumber}` : 'Capture an expense'}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className={label}>Date
            <input type="date" required value={form.date} onChange={e => set({ date: e.target.value })} className={input} />
          </label>
          <label className={label}>Category
            <select required value={form.category} onChange={e => set({ category: e.target.value })} className={input}>
              <option value="">Choose…</option>
              {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className={label}>Department / cost centre
            <select required value={form.department} onChange={e => set({ department: e.target.value })} className={input}>
              <option value="">Choose…</option>
              {EXPENSE_DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className={label}>Supplier / payee
            <input required maxLength={120} value={form.payee} onChange={e => set({ payee: e.target.value })} className={input} />
          </label>
          <label className={`${label} sm:col-span-2`}>Description
            <input required maxLength={300} value={form.description} onChange={e => set({ description: e.target.value })} className={input} />
          </label>
          <label className={label}>Amount
            <input type="number" required inputMode="decimal" min="0.01" step="0.01" value={form.amount} onChange={e => set({ amount: e.target.value })} className={input} />
          </label>
          <label className={label}>Currency
            <select value={form.currency} onChange={e => set({ currency: e.target.value as CurrencyType })} className={input}>
              {currencies.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className={label}>Payment method
            <select value={form.paymentMethod} onChange={e => set({ paymentMethod: e.target.value })} className={input}>
              {EXPENSE_PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <label className={label}>Invoice / reference no.
            <input maxLength={60} value={form.reference} onChange={e => set({ reference: e.target.value })} className={input} />
          </label>
          <label className={label}>Status
            <select value={form.status} onChange={e => set({ status: e.target.value as ExpenseStatus })} className={input}>
              {EXPENSE_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className={`${label} sm:col-span-2`}>Notes (optional)
            <input maxLength={1000} value={form.notes} onChange={e => set({ notes: e.target.value })} className={input} />
          </label>
        </div>
        <p className="text-xs text-slate-500" aria-live="polite">
          {form.currency !== 'USD' && rate > 0 && <>At {rate} {form.currency} per USD. </>}
          {preview > 0 && <>Recorded as <strong>{usd(preview)}</strong>.</>}
        </p>
        {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {done && <span role="status" className="text-xs text-emerald-700 flex items-center gap-1"><CheckCircle2 className="h-4 w-4" /> {done}</span>}
          {editing && <button type="button" onClick={reset} className={button}>Cancel editing</button>}
          <button type="submit" className="text-sm font-semibold px-4 py-2 rounded-lg bg-brand-800 hover:bg-brand-900 text-gold-100 flex items-center gap-1.5 cursor-pointer">
            {editing ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />} {editing ? 'Save changes' : 'Save expense'}
          </button>
        </div>
      </form>

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Find expenses</h3>
        <div className="flex flex-wrap items-center gap-2">
          {preset('This month', monthStart(), '')}
          {preset('Last 30 days', day(-29), today())}
          {preset('This year', yearStart(), '')}
          {preset('All time', '', '')}
          <label className={filterLabel}>From <input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} className={`${input} !w-auto`} /></label>
          <label className={filterLabel}>To <input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} className={`${input} !w-auto`} /></label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={category} onChange={e => setCategory(e.target.value)} aria-label="Filter by category" className={`${input} !w-auto`}>
            <option value="All">All categories</option>
            {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={department} onChange={e => setDepartment(e.target.value)} aria-label="Filter by department" className={`${input} !w-auto`}>
            <option value="All">All departments</option>
            {EXPENSE_DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Filter by status" className={`${input} !w-auto`}>
            <option value="All">All statuses</option>
            {EXPENSE_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <div className="relative flex-1 min-w-[14rem]">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search payee, description, reference or number" aria-label="Search expenses" className={`${input} pl-8`} />
          </div>
          <button type="button" onClick={() => { setCategory('All'); setDepartment('All'); setStatus('All'); setSearch(''); setFrom(monthStart()); setTo(''); }} className={button}>Reset filters</button>
        </div>
      </div>

      <section aria-label="Spending summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ['Total spend', usd(summary.totalUSD), `${summary.count} expense${summary.count === 1 ? '' : 's'}`],
          ['Paid', usd(summary.paidUSD), 'Money paid out'],
          ['Still to pay', usd(summary.outstandingUSD), 'Pending and approved'],
          ['Average expense', usd(summary.count ? cents(summary.totalUSD / summary.count) : 0), 'Per expense in this period'],
        ].map(([title, value, note]) => (
          <div key={title} className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4">
            <div className="text-xs font-semibold text-slate-500">{title}</div>
            <div className="text-xl font-bold text-slate-900" data-testid={`summary-${title.toLowerCase().replace(/ /g, '-')}`}>{value}</div>
            <div className="text-xs text-slate-400">{note}</div>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <Breakdown title="Spend by category" rows={summary.byCategory} total={summary.totalUSD} />
        <Breakdown title="Spend by department" rows={summary.byDepartment} total={summary.totalUSD} />
        <Breakdown title="Spend by month" rows={summary.byMonth} total={summary.totalUSD} />
      </div>

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">Expense register <span className="font-normal text-slate-400">({filtered.length}{filtered.length !== expenses.length && ` of ${expenses.length}`})</span></h3>
          <button type="button" onClick={exportCsv} disabled={filtered.length === 0} className={button}><Download className="h-3.5 w-3.5" /> Export CSV</button>
        </div>
        {filtered.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">{expenses.length === 0 ? 'No expenses captured yet.' : filtersActive ? 'No expenses match these filters.' : 'No expenses.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left [&_th]:pr-3 [&_td]:pr-3">
              <caption className="sr-only">Expenses</caption>
              <thead className="text-slate-400">
                <tr>
                  <th scope="col" className="py-1.5 font-semibold">Date</th><th scope="col" className="font-semibold">Number</th><th scope="col" className="font-semibold">Payee and description</th>
                  <th scope="col" className="font-semibold">Category</th><th scope="col" className="font-semibold">Department</th><th scope="col" className="font-semibold text-right">Amount</th>
                  <th scope="col" className="font-semibold text-right">USD</th><th scope="col" className="font-semibold pl-3">Status</th><th scope="col" className="font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pg.pageItems.map(e => {
                  const saving = !e.expenseNumber; // the number arrives once the server has saved it
                  return (
                    <tr key={e.id} className="border-t border-slate-100 align-top">
                      <td className="py-2 whitespace-nowrap">{e.date}</td>
                      <td className="whitespace-nowrap font-semibold text-slate-700">{e.expenseNumber || 'Saving…'}</td>
                      <td className="pr-2">
                        <div className="font-semibold text-slate-900">{e.payee}</div>
                        <div className="text-slate-500">{e.description}{e.reference && ` · Ref ${e.reference}`}</div>
                        <div className="text-slate-400">{e.paymentMethod}{e.capturedBy && ` · captured by ${e.capturedBy}`}{e.updatedBy && ` · edited by ${e.updatedBy}`}</div>
                      </td>
                      <td className="pr-2">{e.category}</td>
                      <td className="pr-2">{e.department}</td>
                      <td className="text-right whitespace-nowrap">{formatAmount(e.amount, e.currency)}</td>
                      <td className="text-right whitespace-nowrap font-bold">{usd(e.amountUSD)}</td>
                      <td className="pl-3">
                        <label className="sr-only" htmlFor={`status-${e.id}`}>Status of {e.expenseNumber || e.payee}</label>
                        <select id={`status-${e.id}`} value={e.status} disabled={saving} onChange={ev => setStatusOf(e, ev.target.value as ExpenseStatus)}
                          className={`p-1 rounded-lg border cursor-pointer font-semibold ${STATUS_STYLE[e.status]}`}>
                          {EXPENSE_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          <button type="button" disabled={saving} onClick={() => startEdit(e)} aria-label={`Edit ${e.expenseNumber}`} className={button}><Pencil className="h-3.5 w-3.5" /> Edit</button>
                          {canDeleteExpense(role) && (
                            <button type="button" disabled={saving} onClick={() => remove(e)} aria-label={`Delete ${e.expenseNumber}`} className={`${button} text-rose-700 hover:!bg-rose-50`}><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="expenses" />
      </div>
    </div>
  );
}
