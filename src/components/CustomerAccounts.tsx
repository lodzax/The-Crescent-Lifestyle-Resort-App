import React, { useMemo, useRef, useState } from 'react';
import { BookUser, Plus, Pencil, Trash2, Search, Download, Printer, Banknote, X } from 'lucide-react';
import { AccountKind, AccountPayment, AccountStatus, CurrencyType, CustomerAccount, OperationalRole, POSOrder } from '../types';
import { CompanySettings, companyLines } from '../company';
import { currencyRates } from '../data';
import { cents, lineAmount, qtyText } from '../saleMoney';
import { expenseCurrencies, knownCurrencies } from '../currencies';
import { formatAmount } from '../invoiceMoney';
import { today } from '../quotationMoney';
import { canDeleteAccountRecords } from '../permissions';
import {
  ACCOUNT_KINDS, ACCOUNT_STATUSES, ACCOUNT_TERMS, PAYMENT_METHODS, accountProblem, ageingOf, balanceOf, filterAccounts, outstandingCharges, paymentProblem, statementFor, Statement,
} from '../customerAccounts';
import { toUSD, monthLabel } from '../expenses';
import { exportToCSV, uid } from '../utils';
import Pagination, { usePagination } from './Pagination';

interface Props {
  accounts: CustomerAccount[];
  orders: POSOrder[];
  payments: AccountPayment[];
  role: OperationalRole;
  company: CompanySettings;
  onSaveAccount: (account: CustomerAccount, isNew: boolean) => void;
  onDeleteAccount: (account: CustomerAccount) => void;
  onAddPayment: (payment: AccountPayment) => void;
  onDeletePayment: (payment: AccountPayment) => void;
}

const usd = (n: number) => formatAmount(n, 'USD');
const input = 'w-full text-sm p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand-400';
const label = 'block text-xs font-semibold text-slate-600 space-y-1';
const button = 'text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const primary = 'text-xs font-bold flex items-center gap-1 px-3 py-2 rounded-lg bg-brand-800 text-gold-100 hover:bg-brand-900 cursor-pointer';
const STATUS_STYLE: Record<AccountStatus, string> = {
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'On hold': 'bg-amber-50 text-amber-700 border-amber-200',
  Closed: 'bg-slate-100 text-slate-600 border-slate-200',
};

const blankAccount = () => ({ id: '', name: '', kind: 'Company' as AccountKind, contactPerson: '', phone: '', email: '', address: '', taxNumber: '', creditLimit: '', paymentTerms: 'Month end', status: 'Active' as AccountStatus, notes: '' });
const blankPayment = () => ({ date: today(), amount: '', currency: 'USD' as CurrencyType, method: 'Bank Transfer', reference: '', notes: '' });

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const shiftMonth = (ym: string, by: number) => {
  const d = new Date(`${ym}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
};

// A statement as a page of its own, printed from a new window so it has none of the app around it
function printStatement(account: CustomerAccount, st: Statement, company: CompanySettings) {
  const rows = st.lines.map(l => `<tr><td>${esc(l.day)}</td><td>${esc(l.ref)}</td><td>${esc(l.text)}</td><td class="n">${l.amountUSD > 0 ? esc(l.amountUSD.toFixed(2)) : ''}</td><td class="n">${l.amountUSD < 0 ? esc((-l.amountUSD).toFixed(2)) : ''}</td></tr>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Statement ${esc(account.accountNumber)} ${esc(st.month)}</title><style>
    body{font:13px/1.45 Arial,Helvetica,sans-serif;color:#111;margin:24px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 4px}
    table{border-collapse:collapse;width:100%;margin-top:8px}th,td{border-bottom:1px solid #ddd;padding:5px 6px;text-align:left;vertical-align:top}th{background:#f3f3f3}
    .n{text-align:right;white-space:nowrap}.box{display:flex;gap:24px;margin:10px 0}.box div{border:1px solid #ccc;padding:6px 12px;border-radius:4px}.small{color:#555;font-size:12px}
  </style></head><body>
    <h1>Statement of account</h1>
    <p class="small">${companyLines(company).map(esc).join('<br>')}</p>
    <h2>${esc(account.name)} (${esc(account.accountNumber)})</h2>
    <p class="small">${[account.contactPerson, account.address, account.email, account.phone, account.taxNumber && `Tax no ${account.taxNumber}`].filter(Boolean).map(v => esc(String(v))).join('<br>')}</p>
    <p><strong>${esc(monthLabel(st.month))}</strong> · Terms: ${esc(account.paymentTerms)} · All amounts in USD</p>
    <div class="box"><div>Opening balance<br><strong>${st.openingUSD.toFixed(2)}</strong></div><div>Charges<br><strong>${st.chargesUSD.toFixed(2)}</strong></div><div>Payments and credits<br><strong>${st.creditsUSD.toFixed(2)}</strong></div><div>Balance due<br><strong>${st.closingUSD.toFixed(2)}</strong></div></div>
    <table><thead><tr><th>Date</th><th>Reference</th><th>Details</th><th class="n">Charges</th><th class="n">Payments</th></tr></thead><tbody>${rows || '<tr><td colspan="5">No activity this month.</td></tr>'}</tbody></table>
    <p class="small" style="margin-top:20px">Please pay ${esc(usd(Math.max(0, st.closingUSD)))} ${esc(account.paymentTerms.toLowerCase() === 'month end' ? 'by the end of the month' : `within ${account.paymentTerms}`)} and quote ${esc(account.accountNumber)}.</p>
  </body></html>`;
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) { window.alert('Allow pop-ups to print the statement.'); return; }
  w.document.open(); w.document.write(html); w.document.close();
  w.focus();
  setTimeout(() => w.print(), 250);
}

export default function CustomerAccounts({ accounts, orders, payments, role, company, onSaveAccount, onDeleteAccount, onAddPayment, onDeletePayment }: Props) {
  const [view, setView] = useState<'accounts' | 'month'>('accounts');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [owingOnly, setOwingOnly] = useState(false);
  const [openId, setOpenId] = useState('');
  const [month, setMonth] = useState(today().slice(0, 7));
  const [form, setForm] = useState<ReturnType<typeof blankAccount> | null>(null);
  const [pay, setPay] = useState<ReturnType<typeof blankPayment> | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);

  const rates = currencyRates(company);
  const asAt = today();

  const rows = useMemo(() => accounts.map(a => ({
    account: a,
    balance: balanceOf(a.id, orders, payments),
    age: ageingOf(a.id, orders, payments, asAt),
  })), [accounts, orders, payments, asAt]);

  const filtered = useMemo(() => {
    const ok = new Set(filterAccounts(accounts, search, status).map(a => a.id));
    return rows.filter(r => ok.has(r.account.id) && (!owingOnly || r.balance > 0)).sort((a, b) => b.balance - a.balance || a.account.name.localeCompare(b.account.name));
  }, [rows, accounts, search, status, owingOnly]);
  const pg = usePagination<(typeof rows)[number]>(filtered, `${search}|${status}|${owingOnly}`, 'crescent_page_accounts');

  const totalOwing = cents(rows.reduce((s, r) => s + Math.max(0, r.balance), 0));
  const over30 = cents(rows.reduce((s, r) => s + r.age.d30USD + r.age.d60USD + r.age.d90USD, 0));
  const owingCount = rows.filter(r => r.balance > 0).length;
  const overLimit = rows.filter(r => r.account.creditLimitUSD > 0 && r.balance > r.account.creditLimitUSD).length;

  const current = rows.find(r => r.account.id === openId);
  const statement = useMemo(() => current ? statementFor(current.account.id, orders, payments, month) : null, [current, orders, payments, month]);
  const monthTable = useMemo(() => rows.map(r => ({ ...r, st: statementFor(r.account.id, orders, payments, month) }))
    .filter(r => r.st.openingUSD !== 0 || r.st.lines.length > 0).sort((a, b) => b.st.closingUSD - a.st.closingUSD), [rows, orders, payments, month]);

  const flash = (m: string) => { setDone(m); setError(''); };
  const focusPanel = () => setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);

  const startNew = () => { setForm(blankAccount()); setPay(null); setError(''); setDone(''); focusPanel(); };
  const startEdit = (a: CustomerAccount) => {
    setForm({ id: a.id, name: a.name, kind: a.kind, contactPerson: a.contactPerson, phone: a.phone, email: a.email, address: a.address, taxNumber: a.taxNumber, creditLimit: a.creditLimitUSD ? String(a.creditLimitUSD) : '', paymentTerms: a.paymentTerms, status: a.status, notes: a.notes || '' });
    setPay(null); setError(''); setDone(''); focusPanel();
  };

  const submitAccount = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!form) return;
    const existing = accounts.find(a => a.id === form.id);
    const account: CustomerAccount = {
      id: existing?.id || uid('CA'),
      accountNumber: existing?.accountNumber || '',
      name: form.name.trim(), kind: form.kind, contactPerson: form.contactPerson.trim(), phone: form.phone.trim(), email: form.email.trim(),
      address: form.address.trim(), taxNumber: form.taxNumber.trim(), creditLimitUSD: form.creditLimit.trim() === '' ? 0 : cents(Number(form.creditLimit)),
      paymentTerms: form.paymentTerms, status: form.status, notes: form.notes.trim(),
      createdBy: existing?.createdBy || '', timestamp: existing?.timestamp || new Date().toISOString(),
    };
    const problem = accountProblem(account);
    if (problem) return setError(problem);
    if (accounts.some(a => a.id !== account.id && a.name.trim().toLowerCase() === account.name.toLowerCase())) return setError(`There is already an account named "${account.name}".`);
    onSaveAccount(account, !existing);
    flash(`${existing ? 'Changes to' : 'Account for'} ${account.name} saved.`);
    setForm(null);
    if (!existing) setOpenId(account.id);
  };

  const remove = (a: CustomerAccount) => {
    const used = orders.some(o => o.customerAccountId === a.id) || payments.some(p => p.accountId === a.id);
    if (used) return window.alert(`${a.name} has charges or payments, so it cannot be deleted. Set its status to Closed instead.`);
    if (!window.confirm(`Delete the account for ${a.name} (${a.accountNumber})? The deletion is recorded in the audit log. This cannot be undone.`)) return;
    if (openId === a.id) setOpenId('');
    onDeleteAccount(a);
  };

  const startPayment = (a: CustomerAccount, balance: number) => {
    setPay({ ...blankPayment(), amount: balance > 0 ? String(balance.toFixed(2)) : '' });
    setOpenId(a.id); setForm(null); setError(''); setDone(''); focusPanel();
  };
  const currencies = expenseCurrencies(company).filter(c => rates.some(r => r.code === c));
  const payRate = pay ? (pay.currency === 'USD' ? 1 : rates.find(r => r.code === pay.currency)?.rate || 0) : 0;
  const tendered = pay ? Number(pay.amount) : 0;
  const due = useMemo(() => current ? outstandingCharges(current.account.id, orders, payments) : [], [current, orders, payments]);
  // Only what is owed is taken: anything tendered above the balance is change
  const tenderedUSD = payRate > 0 && tendered > 0 ? toUSD(tendered, payRate) : 0;
  const appliedUSD = current ? Math.min(tenderedUSD, Math.max(0, current.balance)) : 0;
  const clears = !!current && appliedUSD > 0 && cents(current.balance - appliedUSD) <= 0.005;
  const appliedCur = appliedUSD <= 0 ? 0 : clears && tenderedUSD > appliedUSD ? cents(appliedUSD * payRate) : cents(Math.min(tendered, appliedUSD * payRate));
  const changeCur = tendered > 0 && tenderedUSD > appliedUSD ? cents(tendered - appliedCur) : 0;
  const balanceInCur = current && payRate > 0 ? cents(Math.max(0, current.balance) * payRate) : 0;

  const submitPayment = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!pay || !current) return;
    if (!(payRate > 0)) return setError(`There is no ${pay.currency} rate. An administrator can set it in Settings.`);
    if (!(current.balance > 0)) return setError('This account owes nothing.');
    if (!(appliedUSD > 0)) return setError('Enter the amount tendered.');
    const payment: AccountPayment = {
      id: uid('AP'), receiptNumber: '', accountId: current.account.id, date: pay.date, amount: appliedCur, currency: pay.currency, exchangeRate: payRate,
      amountUSD: clears ? cents(current.balance) : toUSD(appliedCur, payRate), method: pay.method, reference: pay.reference.trim(), notes: pay.notes.trim(), receivedBy: '', timestamp: new Date().toISOString(),
    };
    const problem = paymentProblem(payment, knownCurrencies(company));
    if (problem) return setError(problem);
    onAddPayment(payment);
    flash(`Payment of ${formatAmount(payment.amount, payment.currency)} from ${current.account.name} recorded.${clears ? ' The account is cleared.' : ''}${changeCur > 0 ? ` Change due: ${formatAmount(changeCur, pay.currency)}.` : ''}`);
    setPay(null);
  };

  const removePayment = (p: AccountPayment) => {
    if (!window.confirm(`Delete payment ${p.receiptNumber || ''} of ${formatAmount(p.amount, p.currency)} received ${p.date}? The balance goes back up. The deletion is recorded in the audit log.`)) return;
    onDeletePayment(p);
  };

  const exportAccounts = () => exportToCSV(filtered.map(r => ({
    Account: r.account.accountNumber, Name: r.account.name, Type: r.account.kind, Terms: r.account.paymentTerms, 'Credit limit (USD)': r.account.creditLimitUSD || 'None',
    Status: r.account.status, 'Balance (USD)': r.balance, 'Current (0-30)': r.age.currentUSD, '31-60 days': r.age.d30USD, '61-90 days': r.age.d60USD, 'Over 90 days': r.age.d90USD,
  })), `customer-accounts-${asAt}`);
  const exportMonth = () => exportToCSV(monthTable.map(r => ({
    Account: r.account.accountNumber, Name: r.account.name, 'Opening (USD)': r.st.openingUSD, 'Charges (USD)': r.st.chargesUSD, 'Payments and credits (USD)': r.st.creditsUSD, 'Closing (USD)': r.st.closingUSD,
  })), `account-statements-${month}`);
  const exportStatement = () => current && statement && exportToCSV(statement.lines.map(l => ({
    Date: l.day, Reference: l.ref, Details: l.text, 'Charge (USD)': l.amountUSD > 0 ? l.amountUSD : '', 'Payment (USD)': l.amountUSD < 0 ? -l.amountUSD : '',
  })), `statement-${current.account.accountNumber}-${month}`);

  const tab = (id: typeof view, text: string) => (
    <button type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
      className={`text-xs font-bold px-3 py-2 rounded-lg border cursor-pointer ${view === id ? 'bg-brand-800 text-gold-100 border-brand-800' : 'border-slate-200 hover:bg-slate-100'}`}>{text}</button>
  );
  const tile = (name: string, value: string, note: string) => (
    <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-3"><p className="text-[11px] font-semibold text-slate-500">{name}</p><p className="text-lg font-bold text-slate-900">{value}</p><p className="text-[11px] text-slate-400">{note}</p></div>
  );

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <h2 className="text-xl font-bold flex items-center gap-2"><BookUser className="h-5 w-5" /> Customer Accounts</h2>
        <p className="text-sm text-white/85">Customers who charge meals and drinks to an account at the tills and settle it later, usually at month end. Amounts are in US dollars.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tile('Total owed to us', usd(totalOwing), `${owingCount} account${owingCount === 1 ? '' : 's'} owing`)}
        {tile('Older than 30 days', usd(over30), 'overdue under month-end terms')}
        {tile('Over credit limit', String(overLimit), 'no further charges allowed')}
        {tile('Accounts', String(accounts.length), `${accounts.filter(a => a.status === 'Active').length} active`)}
      </div>

      {done && <p role="status" className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{done}</p>}

      <div ref={panelRef}>
        {form && (
          <form onSubmit={submitAccount} aria-label="Customer account" className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">{form.id ? `Edit ${accounts.find(a => a.id === form.id)?.accountNumber}` : 'Open a customer account'}</h3>
              <button type="button" onClick={() => { setForm(null); setError(''); }} aria-label="Close form" className="text-slate-400 hover:text-slate-800 cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className={`${label} sm:col-span-2`}>Customer or company name
                <input required maxLength={120} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className={input} />
              </label>
              <label className={label}>Type
                <select value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value as AccountKind })} className={input}>{ACCOUNT_KINDS.map(k => <option key={k}>{k}</option>)}</select>
              </label>
              <label className={label}>Status
                <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value as AccountStatus })} className={input}>{ACCOUNT_STATUSES.map(k => <option key={k}>{k}</option>)}</select>
              </label>
              <label className={label}>Contact person
                <input maxLength={120} value={form.contactPerson} onChange={e => setForm({ ...form, contactPerson: e.target.value })} className={input} />
              </label>
              <label className={label}>Phone
                <input maxLength={40} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} className={input} />
              </label>
              <label className={label}>Email
                <input type="email" maxLength={120} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className={input} />
              </label>
              <label className={label}>Tax number
                <input maxLength={60} value={form.taxNumber} onChange={e => setForm({ ...form, taxNumber: e.target.value })} className={input} />
              </label>
              <label className={`${label} sm:col-span-2`}>Address
                <input maxLength={300} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className={input} />
              </label>
              <label className={label}>Credit limit (USD, blank for none)
                <input type="number" inputMode="decimal" min="0" step="0.01" value={form.creditLimit} onChange={e => setForm({ ...form, creditLimit: e.target.value })} className={input} />
              </label>
              <label className={label}>Payment terms
                <select value={form.paymentTerms} onChange={e => setForm({ ...form, paymentTerms: e.target.value })} className={input}>
                  {[...new Set([...ACCOUNT_TERMS, form.paymentTerms])].map(t => <option key={t}>{t}</option>)}
                </select>
              </label>
              <label className={`${label} sm:col-span-4`}>Notes
                <textarea maxLength={1000} rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} className={input} />
              </label>
            </div>
            {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
            <div className="flex gap-2">
              <button type="submit" className={primary}>{form.id ? 'Save changes' : 'Open account'}</button>
              <button type="button" onClick={() => { setForm(null); setError(''); }} className={button}>Cancel</button>
            </div>
          </form>
        )}

        {pay && current && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-start justify-center overflow-y-auto p-4" onMouseDown={e => { if (e.target === e.currentTarget) { setPay(null); setError(''); } }}
            onKeyDown={e => { if (e.key === 'Escape') { setPay(null); setError(''); } }}>
            <div role="dialog" aria-modal="true" aria-label={`Payment from ${current.account.name}`} className="bg-white rounded-xl shadow-xl w-full max-w-3xl my-6 p-5 space-y-4">
              <div className="flex justify-between items-start gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Payment from {current.account.name}</h3>
                  <p className="text-xs text-slate-500">{current.account.accountNumber} · Terms: {current.account.paymentTerms}</p>
                </div>
                <button type="button" onClick={() => { setPay(null); setError(''); }} aria-label="Close payment" className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"><X className="h-4 w-4" /></button>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-700 mb-1">Orders due ({due.length})</h4>
                {due.length === 0 ? <p className="text-xs text-slate-500">No orders are owing on this account.</p> : (
                  <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100" role="list" aria-label="Orders due">
                    {due.map(d => (
                      <div key={d.order.id} role="listitem" className="p-2.5 text-xs space-y-1.5">
                        <div className="flex justify-between gap-3">
                          <div>
                            <span className="font-bold text-slate-900">{d.order.orderNumber}</span>{' '}
                            <span className="text-slate-500">{new Date(d.order.timestamp).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} · {d.order.department}{d.order.tableOrRoom ? ` (${d.order.tableOrRoom})` : ''}</span>
                            {(d.order.customerName || d.order.soldBy) && <div className="text-slate-500">{d.order.customerName ? `For ${d.order.customerName}` : ''}{d.order.customerName && d.order.soldBy ? ' · ' : ''}{d.order.soldBy ? `Rung up by ${d.order.soldBy}` : ''}</div>}
                          </div>
                          <div className="text-right whitespace-nowrap">
                            <div className="font-bold text-slate-900">{usd(d.dueUSD)} due</div>
                            {d.paidUSD > 0 && <div className="text-slate-500">of {usd(d.netUSD)}, {usd(d.paidUSD)} paid</div>}
                          </div>
                        </div>
                        <table className="w-full text-[11px] text-slate-600">
                          <tbody>
                            {d.order.items.map((i, n) => (
                              <tr key={n}>
                                <td className="py-0.5">{i.posItem.name}{i.notes ? <span className="text-slate-400"> [{i.notes}]</span> : null}</td>
                                <td className="text-right whitespace-nowrap">{qtyText(i)} x {usd(i.posItem.priceUSD)}</td>
                                <td className="text-right whitespace-nowrap w-20">{usd(lineAmount(i.posItem.priceUSD, i.quantity, 1))}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {(d.order.returns || []).length > 0 && <p className="text-[11px] text-slate-500">Returns credited: {usd(cents((d.order.returns || []).reduce((s, r) => s + r.amountUSD, 0)))}</p>}
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-sm font-bold text-slate-900 text-right mt-1.5">Balance due {usd(current.balance)}</p>
              </div>

              <form onSubmit={submitPayment} aria-label="Account payment" className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className={label}>Payment method
                    <select value={pay.method} onChange={e => setPay({ ...pay, method: e.target.value })} className={input}>{PAYMENT_METHODS.map(m => <option key={m}>{m}</option>)}</select>
                  </label>
                  <label className={label}>Currency
                    <select value={pay.currency} onChange={e => {
                      const code = e.target.value as CurrencyType;
                      const rate = code === 'USD' ? 1 : rates.find(r => r.code === code)?.rate || 0;
                      setPay({ ...pay, currency: code, amount: current.balance > 0 && rate > 0 ? cents(current.balance * rate).toFixed(2) : '' });
                    }} className={input}>{currencies.map(c => <option key={c}>{c}</option>)}</select>
                  </label>
                  <label className={label}>Amount tendered
                    <input type="number" required inputMode="decimal" min="0.01" step="0.01" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} className={input} />
                  </label>
                  <label className={label}>Date received
                    <input type="date" required value={pay.date} max={today()} onChange={e => setPay({ ...pay, date: e.target.value })} className={input} />
                  </label>
                  <label className={label}>Reference (slip, transfer no, cheque no)
                    <input maxLength={60} value={pay.reference} onChange={e => setPay({ ...pay, reference: e.target.value })} className={input} />
                  </label>
                  <label className={`${label} sm:col-span-2`}>Notes
                    <input maxLength={500} value={pay.notes} onChange={e => setPay({ ...pay, notes: e.target.value })} className={input} />
                  </label>
                  <div className="self-end pb-1">
                    <button type="button" onClick={() => setPay({ ...pay, amount: balanceInCur > 0 ? balanceInCur.toFixed(2) : '' })} className={button}>Pay in full</button>
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-0.5" aria-live="polite">
                  <div className="flex justify-between"><span>Applied to the account</span><strong>{appliedUSD > 0 ? `${usd(appliedUSD)}${pay.currency !== 'USD' ? ` (${formatAmount(appliedCur, pay.currency)} at ${payRate} per USD)` : ''}` : '-'}</strong></div>
                  <div className="flex justify-between"><span>Balance after payment</span><strong>{usd(cents(Math.max(0, current.balance) - appliedUSD))}{clears ? ' (cleared)' : ''}</strong></div>
                  {changeCur > 0 && <div className="flex justify-between text-amber-700"><span>Change to give back</span><strong>{formatAmount(changeCur, pay.currency)}</strong></div>}
                </div>
                {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
                <div className="flex gap-2">
                  <button type="submit" disabled={!(current.balance > 0)} className={`${primary} disabled:opacity-40 disabled:cursor-not-allowed`}>Record payment</button>
                  <button type="button" onClick={() => { setPay(null); setError(''); }} className={button}>Cancel</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      <div role="tablist" aria-label="Customer accounts views" className="flex gap-2">
        {tab('accounts', 'Accounts')}{tab('month', 'Month-end statements')}
      </div>

      {view === 'accounts' && (
        <section aria-label="Accounts" className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <span className="sr-only">Search accounts</span>
              <Search className="h-3.5 w-3.5 absolute left-2 top-2.5 text-slate-400" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, number, contact" className="text-xs p-2 pl-7 border border-slate-200 rounded-lg w-64" />
            </label>
            <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">Status
              <select value={status} onChange={e => setStatus(e.target.value)} className="text-xs p-2 border border-slate-200 rounded-lg bg-white"><option>All</option>{ACCOUNT_STATUSES.map(s => <option key={s}>{s}</option>)}</select>
            </label>
            <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5"><input type="checkbox" checked={owingOnly} onChange={e => setOwingOnly(e.target.checked)} /> Owing only</label>
            <div className="flex-1" />
            <button type="button" onClick={exportAccounts} className={button}><Download className="h-3.5 w-3.5" /> Export CSV</button>
            <button type="button" onClick={startNew} className={primary}><Plus className="h-3.5 w-3.5" /> New account</button>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">{accounts.length === 0 ? 'No customer accounts yet. Open one to let a customer charge meals and drinks.' : 'No accounts match.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <caption className="sr-only">Customer accounts</caption>
                <thead className="text-slate-400"><tr>
                  <th scope="col" className="py-1.5 font-semibold">Account</th><th scope="col" className="font-semibold">Name</th><th scope="col" className="font-semibold">Terms</th>
                  <th scope="col" className="font-semibold text-right">Credit limit</th><th scope="col" className="font-semibold text-right">Balance</th><th scope="col" className="font-semibold text-right">Over 30 days</th>
                  <th scope="col" className="font-semibold">Status</th><th scope="col" className="font-semibold text-right">Actions</th>
                </tr></thead>
                <tbody>
                  {pg.pageItems.map(r => {
                    const a = r.account;
                    const over = a.creditLimitUSD > 0 && r.balance > a.creditLimitUSD;
                    return (
                      <tr key={a.id} className={`border-t border-slate-100 align-middle ${openId === a.id ? 'bg-brand-50/50' : ''}`}>
                        <td className="py-2 font-mono text-slate-500">{a.accountNumber}</td>
                        <th scope="row" className="text-left font-semibold text-slate-900">{a.name}<span className="block font-normal text-slate-400">{a.kind}{a.contactPerson ? ` · ${a.contactPerson}` : ''}</span></th>
                        <td>{a.paymentTerms}</td>
                        <td className="text-right">{a.creditLimitUSD > 0 ? usd(a.creditLimitUSD) : 'None'}</td>
                        <td className={`text-right font-bold ${over ? 'text-rose-700' : r.balance > 0 ? 'text-slate-900' : 'text-slate-500'}`}>{usd(r.balance)}{over && <span className="block text-[10px] font-semibold">over limit</span>}</td>
                        <td className={`text-right ${r.age.d30USD + r.age.d60USD + r.age.d90USD > 0 ? 'text-amber-700 font-semibold' : 'text-slate-400'}`}>{usd(cents(r.age.d30USD + r.age.d60USD + r.age.d90USD))}</td>
                        <td><span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-lg border ${STATUS_STYLE[a.status]}`}>{a.status}</span></td>
                        <td className="text-right whitespace-nowrap">
                          <button type="button" onClick={() => { setOpenId(openId === a.id ? '' : a.id); setPay(null); }} aria-expanded={openId === a.id} aria-label={`${openId === a.id ? 'Hide' : 'Open'} ${a.name}`} className={`${button} inline-flex`}>{openId === a.id ? 'Hide' : 'Open'}</button>{' '}
                          <button type="button" onClick={() => startPayment(a, r.balance)} aria-label={`Record a payment from ${a.name}`} className={`${button} inline-flex`}><Banknote className="h-3.5 w-3.5" /> Payment</button>{' '}
                          <button type="button" onClick={() => startEdit(a)} aria-label={`Edit ${a.name}`} className={`${button} inline-flex`}><Pencil className="h-3.5 w-3.5" /></button>
                          {canDeleteAccountRecords(role) && <>{' '}<button type="button" onClick={() => remove(a)} aria-label={`Delete ${a.name}`} className={`${button} inline-flex text-red-600 border-red-200 hover:bg-red-50`}><Trash2 className="h-3.5 w-3.5" /></button></>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="accounts" />
        </section>
      )}

      {view === 'accounts' && current && statement && (
        <section aria-label={`Statement for ${current.account.name}`} className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex-1">{current.account.name} <span className="font-normal text-slate-500">· {current.account.accountNumber}</span></h3>
            <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month" className={button}>‹</button>
            <input type="month" aria-label="Statement month" value={month} max={today().slice(0, 7)} onChange={e => e.target.value && setMonth(e.target.value)} className="text-xs p-1.5 border border-slate-200 rounded-lg" />
            <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= today().slice(0, 7)} aria-label="Next month" className={button}>›</button>
            <button type="button" onClick={exportStatement} className={button}><Download className="h-3.5 w-3.5" /> CSV</button>
            <button type="button" onClick={() => printStatement(current.account, statement, company)} className={button}><Printer className="h-3.5 w-3.5" /> Print statement</button>
          </div>
          <dl className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            {[['Opening balance', statement.openingUSD], ['Charges', statement.chargesUSD], ['Payments and credits', statement.creditsUSD], ['Balance due', statement.closingUSD]].map(([k, v]) => (
              <div key={k as string} className="rounded-lg bg-slate-50 border border-slate-200 p-2"><dt className="text-slate-500">{k as string}</dt><dd className="font-bold text-slate-900 text-sm">{usd(v as number)}</dd></div>
            ))}
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2"><dt className="text-slate-500">Balance now</dt><dd className="font-bold text-slate-900 text-sm">{usd(current.balance)}{current.account.creditLimitUSD > 0 && <span className="block text-[11px] font-normal text-slate-500">{usd(Math.max(0, cents(current.account.creditLimitUSD - current.balance)))} of {usd(current.account.creditLimitUSD)} limit left</span>}</dd></div>
          </dl>
          {statement.lines.length === 0 ? <p className="text-xs text-slate-400 text-center py-4">No activity in {monthLabel(month)}.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <caption className="sr-only">Movements in {monthLabel(month)}</caption>
                <thead className="text-slate-400"><tr><th scope="col" className="py-1.5 font-semibold">Date</th><th scope="col" className="font-semibold">Reference</th><th scope="col" className="font-semibold">Details</th><th scope="col" className="font-semibold text-right">Charges</th><th scope="col" className="font-semibold text-right">Payments</th><th scope="col" /></tr></thead>
                <tbody>
                  {statement.lines.map((l, i) => (
                    <tr key={i} className="border-t border-slate-100 align-top">
                      <td className="py-1.5 whitespace-nowrap">{l.day}</td><td className="font-mono text-slate-500">{l.ref}</td><td className="text-slate-700">{l.text}</td>
                      <td className="text-right">{l.amountUSD > 0 ? usd(l.amountUSD) : ''}</td><td className="text-right text-emerald-700">{l.amountUSD < 0 ? usd(-l.amountUSD) : ''}</td>
                      <td className="text-right">{l.kind === 'payment' && canDeleteAccountRecords(role) && (
                        <button type="button" aria-label={`Delete payment ${l.ref}`} onClick={() => { const p = payments.find(x => x.id === (l as { paymentId: string }).paymentId); if (p) removePayment(p); }} className="text-[11px] text-red-600 hover:underline cursor-pointer">Delete</button>
                      )}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {current.account.notes && <p className="text-xs text-slate-500">Notes: {current.account.notes}</p>}
        </section>
      )}

      {view === 'month' && (
        <section aria-label="Month-end statements" className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex-1">Statements for {monthLabel(month)}</h3>
            <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month" className={button}>‹</button>
            <input type="month" aria-label="Statement month" value={month} max={today().slice(0, 7)} onChange={e => e.target.value && setMonth(e.target.value)} className="text-xs p-1.5 border border-slate-200 rounded-lg" />
            <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= today().slice(0, 7)} aria-label="Next month" className={button}>›</button>
            <button type="button" onClick={exportMonth} className={button}><Download className="h-3.5 w-3.5" /> Export CSV</button>
          </div>
          {monthTable.length === 0 ? <p className="text-xs text-slate-400 text-center py-6">No account had a balance or any activity in {monthLabel(month)}.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <caption className="sr-only">Account statements for {monthLabel(month)}</caption>
                <thead className="text-slate-400"><tr><th scope="col" className="py-1.5 font-semibold">Account</th><th scope="col" className="font-semibold">Name</th><th scope="col" className="font-semibold text-right">Opening</th><th scope="col" className="font-semibold text-right">Charges</th><th scope="col" className="font-semibold text-right">Payments and credits</th><th scope="col" className="font-semibold text-right">Balance due</th><th scope="col" /></tr></thead>
                <tbody>
                  {monthTable.map(r => (
                    <tr key={r.account.id} className="border-t border-slate-100">
                      <td className="py-2 font-mono text-slate-500">{r.account.accountNumber}</td><th scope="row" className="text-left font-semibold text-slate-900">{r.account.name}</th>
                      <td className="text-right">{usd(r.st.openingUSD)}</td><td className="text-right">{usd(r.st.chargesUSD)}</td><td className="text-right text-emerald-700">{usd(r.st.creditsUSD)}</td>
                      <td className="text-right font-bold">{usd(r.st.closingUSD)}</td>
                      <td className="text-right whitespace-nowrap">
                        <button type="button" onClick={() => printStatement(r.account, r.st, company)} aria-label={`Print statement for ${r.account.name}`} className={`${button} inline-flex`}><Printer className="h-3.5 w-3.5" /> Print</button>{' '}
                        <button type="button" onClick={() => { setView('accounts'); setOpenId(r.account.id); }} aria-label={`Open ${r.account.name}`} className={`${button} inline-flex`}>Open</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="border-t-2 border-slate-200 font-bold">
                  <td colSpan={2} className="py-2">Total</td>
                  <td className="text-right">{usd(cents(monthTable.reduce((s, r) => s + r.st.openingUSD, 0)))}</td>
                  <td className="text-right">{usd(cents(monthTable.reduce((s, r) => s + r.st.chargesUSD, 0)))}</td>
                  <td className="text-right">{usd(cents(monthTable.reduce((s, r) => s + r.st.creditsUSD, 0)))}</td>
                  <td className="text-right">{usd(cents(monthTable.reduce((s, r) => s + r.st.closingUSD, 0)))}</td><td />
                </tr></tfoot>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
