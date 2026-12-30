import React, { useMemo, useRef, useState } from 'react';
import { Truck, Plus, Pencil, Trash2, Search, Download, Eye, X, Save, Ban, CheckCircle2, UserPlus } from 'lucide-react';
import { GoodsReceipt, InventoryItem, OperationalRole, Supplier } from '../types';
import { formatAmount } from '../invoiceMoney';
import { canDeleteSupplier, canManageSuppliers } from '../permissions';
import { PAYMENT_TERMS, SUPPLIER_CATEGORIES, filterSuppliers, nameTaken, supplierFigures, supplierProblem, unregistered } from '../suppliers';
import { exportToCSV, uid } from '../utils';
import Pagination, { usePagination } from './Pagination';

interface Props {
  suppliers: Supplier[];
  inventory: InventoryItem[];
  receipts: GoodsReceipt[];
  role: OperationalRole;
  onSave: (supplier: Supplier, isNew: boolean) => void;
  onDelete: (supplier: Supplier) => void;
}

const usd = (n: number) => formatAmount(n, 'USD');
const input = 'w-full text-sm p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand-400';
const select = 'text-sm p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand-400';
const label = 'block text-xs font-semibold text-slate-600 space-y-1';
const button = 'text-[11px] font-bold inline-flex items-center gap-1 px-1.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const th = 'px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap';
const day = (d: string) => d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const blank = () => ({ id: '', name: '', category: '', contactPerson: '', phone: '', email: '', address: '', taxNumber: '', paymentTerms: '30 days', notes: '', status: 'Active' as Supplier['status'] });

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); before?.focus?.(); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-start justify-center overflow-y-auto p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="bg-white rounded-xl shadow-xl w-full max-w-3xl my-8 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function Suppliers({ suppliers, inventory, receipts, role, onSave, onDelete }: Props) {
  const canManage = canManageSuppliers(role);
  const canDelete = canDeleteSupplier(role);
  const [form, setForm] = useState(blank());
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [viewing, setViewing] = useState<Supplier | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [category, setCategory] = useState('All');
  const formRef = useRef<HTMLFormElement>(null);

  const set = (patch: Partial<ReturnType<typeof blank>>) => { setForm(f => ({ ...f, ...patch })); setError(''); setDone(''); };
  const reset = () => { setForm(blank()); setEditing(null); setError(''); };

  const rows = useMemo(() => suppliers.map(s => ({ s, f: supplierFigures(s, inventory, receipts) })), [suppliers, inventory, receipts]);
  const missing = useMemo(() => unregistered(suppliers, inventory, receipts), [suppliers, inventory, receipts]);
  const filtered = useMemo(() => {
    const keep = new Set(filterSuppliers(suppliers, { search, status, category }).map(s => s.id));
    return rows.filter(r => keep.has(r.s.id)).sort((a, b) => a.s.name.localeCompare(b.s.name));
  }, [rows, suppliers, search, status, category]);
  const pg = usePagination<{ s: Supplier; f: ReturnType<typeof supplierFigures> }>(filtered, `${search}|${status}|${category}`, 'crescent_page_suppliers');
  const filtersActive = search.trim() !== '' || status !== 'All' || category !== 'All';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const doc = { ...form, name: form.name.trim() };
    const problem = supplierProblem(doc);
    if (problem) return setError(problem);
    if (nameTaken(suppliers, doc.name, editing?.id)) return setError(`A supplier called "${doc.name}" is already registered.`);
    if (editing) onSave({ ...editing, ...doc, id: editing.id }, false);
    else onSave({ ...doc, id: uid('SUP'), createdBy: '', timestamp: new Date().toISOString() } as Supplier, true);
    setDone(editing ? `${doc.name} updated.` : `${doc.name} registered.`);
    reset();
  };

  const edit = (s: Supplier) => {
    setEditing(s);
    setForm({ id: s.id, name: s.name, category: s.category, contactPerson: s.contactPerson || '', phone: s.phone || '', email: s.email || '', address: s.address || '', taxNumber: s.taxNumber || '', paymentTerms: s.paymentTerms, notes: s.notes || '', status: s.status });
    setViewing(null); setError(''); setDone('');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    formRef.current?.querySelector<HTMLInputElement>('input')?.focus();
  };

  const register = (name: string) => {
    setEditing(null);
    setForm({ ...blank(), name });
    setError(''); setDone('');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    formRef.current?.querySelector<HTMLSelectElement>('select')?.focus();
  };

  const toggle = (s: Supplier) => {
    const next = s.status === 'Active' ? 'Inactive' : 'Active';
    if (next === 'Inactive' && !window.confirm(`Mark ${s.name} as Inactive? Its stock items and history stay as they are.`)) return;
    onSave({ ...s, status: next }, false);
  };

  const remove = (s: Supplier) => {
    if (!window.confirm(`Delete ${s.name}? This cannot be undone.`)) return;
    onDelete(s);
  };

  const exportCsv = () => exportToCSV(filtered.map(({ s, f }) => ({
    Supplier: s.name, Category: s.category, Status: s.status, Contact: s.contactPerson, Phone: s.phone, Email: s.email, Address: s.address,
    'Tax number': s.taxNumber, 'Payment terms': s.paymentTerms, 'Stock items': f.items.length, Deliveries: f.deliveries.length,
    'Received (USD)': f.receivedUSD, 'Last delivery': f.lastDelivery, Notes: s.notes,
  })), `suppliers-${new Date().toISOString().slice(0, 10)}`);

  const active = suppliers.filter(s => s.status === 'Active').length;
  const itemsSupplied = new Set(rows.flatMap(r => r.f.items.map(i => i.id))).size;
  const received = Math.round(rows.reduce((t, r) => t + r.f.receivedUSD, 0) * 100) / 100;
  const kpi = (name: string, value: string) => <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-3"><p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">{name}</p><p className="text-lg font-bold text-slate-900">{value}</p></div>;

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <h2 className="text-xl font-bold flex items-center gap-2"><Truck className="h-5 w-5" /> Supplier Management</h2>
        <p className="text-sm text-white/85">Keep the contact details and payment terms of the companies that supply the resort, and see what each one supplies and has delivered.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Supplier summary">
        {kpi('Suppliers', String(suppliers.length))}
        {kpi('Active', String(active))}
        {kpi('Stock items supplied', String(itemsSupplied))}
        {kpi('Received from suppliers', usd(received))}
      </div>

      {canManage && missing.length > 0 && (
        <section aria-label="Suppliers not yet registered" className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
          <h3 className="text-sm font-bold text-amber-900">Not yet registered ({missing.length})</h3>
          <p className="text-xs text-amber-800">These names are used on stock items or deliveries but are not in the register. Register them to keep their contact details and terms.</p>
          <ul className="flex flex-wrap gap-2">
            {missing.map(m => (
              <li key={m.name} className="flex items-center gap-2 bg-white border border-amber-200 rounded-lg px-2 py-1 text-xs">
                <span className="font-semibold text-slate-800">{m.name}</span>
                <span className="text-slate-500">{m.items} item{m.items === 1 ? '' : 's'}, {m.deliveries} deliver{m.deliveries === 1 ? 'y' : 'ies'}</span>
                <button type="button" onClick={() => register(m.name)} aria-label={`Register ${m.name}`} className={button}><UserPlus className="h-3 w-3" /> Register</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {canManage ? (
        <form ref={formRef} onSubmit={submit} noValidate aria-label="Supplier" className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{editing ? `Edit ${editing.name}` : 'Register a supplier'}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className={`${label} sm:col-span-2`}>Supplier name
              <input required maxLength={120} value={form.name} onChange={e => set({ name: e.target.value })} className={input} />
            </label>
            <label className={label}>Supplies
              <select required value={form.category} onChange={e => set({ category: e.target.value })} className={input}>
                <option value="">Choose…</option>
                {SUPPLIER_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className={label}>Payment terms
              <select value={form.paymentTerms} onChange={e => set({ paymentTerms: e.target.value })} className={input}>
                {PAYMENT_TERMS.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label className={label}>Contact person
              <input maxLength={120} value={form.contactPerson} onChange={e => set({ contactPerson: e.target.value })} className={input} />
            </label>
            <label className={label}>Phone
              <input type="tel" maxLength={40} value={form.phone} onChange={e => set({ phone: e.target.value })} className={input} />
            </label>
            <label className={label}>Email
              <input type="email" maxLength={120} value={form.email} onChange={e => set({ email: e.target.value })} className={input} />
            </label>
            <label className={label}>Tax / VAT number
              <input maxLength={60} value={form.taxNumber} onChange={e => set({ taxNumber: e.target.value })} className={input} />
            </label>
            <label className={`${label} sm:col-span-2`}>Address
              <input maxLength={300} value={form.address} onChange={e => set({ address: e.target.value })} className={input} />
            </label>
            <label className={label}>Status
              <select value={form.status} onChange={e => set({ status: e.target.value as Supplier['status'] })} className={input}>
                <option value="Active">Active</option><option value="Inactive">Inactive</option>
              </select>
            </label>
            <label className={`${label} sm:col-span-2 lg:col-span-4`}>Notes
              <input maxLength={1000} value={form.notes} onChange={e => set({ notes: e.target.value })} className={input} />
            </label>
          </div>
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          {done && <p role="status" className="text-sm text-emerald-700 flex items-center gap-1"><CheckCircle2 className="h-4 w-4" /> {done}</p>}
          <div className="flex gap-2">
            <button type="submit" className="text-xs font-bold flex items-center gap-1 px-3 py-2 rounded-lg bg-brand-800 text-gold-100 hover:bg-brand-700 cursor-pointer">
              {editing ? <><Save className="h-3.5 w-3.5" /> Save changes</> : <><Plus className="h-3.5 w-3.5" /> Register supplier</>}
            </button>
            {(editing || form.name) && <button type="button" onClick={reset} className="text-xs font-bold px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer">Cancel</button>}
          </div>
        </form>
      ) : (
        <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">Your role can look suppliers up but not change the register.</p>
      )}

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[12rem]">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, contact, phone or email" aria-label="Search suppliers" className={`${input} pl-8`} />
          </div>
          <select value={category} onChange={e => setCategory(e.target.value)} aria-label="Category" className={select}>
            <option value="All">All categories</option>
            {SUPPLIER_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Status filter" className={select}>
            <option value="All">All statuses</option><option value="Active">Active</option><option value="Inactive">Inactive</option>
          </select>
          {filtersActive && <button type="button" onClick={() => { setSearch(''); setStatus('All'); setCategory('All'); }} className={button}>Clear filters</button>}
          <button type="button" onClick={exportCsv} disabled={!filtered.length} className={button}><Download className="h-3.5 w-3.5" /> Export CSV</button>
        </div>
        <p className="text-xs text-slate-500">Showing <b>{filtered.length}</b> of {suppliers.length} suppliers</p>

        {filtered.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">{suppliers.length === 0 ? 'No suppliers registered yet.' : 'No suppliers match these filters.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <caption className="sr-only">Suppliers</caption>
              <thead className="bg-slate-50"><tr>
                <th scope="col" className={th}>Supplier</th><th scope="col" className={th}>Supplies</th><th scope="col" className={th}>Contact</th><th scope="col" className={th}>Terms</th>
                <th scope="col" className={`${th} text-right`}>Items</th><th scope="col" className={`${th} text-right`}>Deliveries</th><th scope="col" className={`${th} text-right`}>Received</th>
                <th scope="col" className={th}>Status</th><th scope="col" className={th}>Actions</th>
              </tr></thead>
              <tbody>
                {pg.pageItems.map(({ s, f }) => (
                  <tr key={s.id} className="border-t border-slate-100 align-top">
                    <th scope="row" className="px-3 py-2 font-semibold text-slate-900 text-left">{s.name}</th>
                    <td className="px-3 py-2 text-slate-600">{s.category}</td>
                    <td className="px-3 py-2 text-slate-600">{s.contactPerson || '—'}{s.phone && <span className="block text-slate-400">{s.phone}</span>}</td>
                    <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{s.paymentTerms}</td>
                    <td className="px-3 py-2 text-right">{f.items.length}{f.lowItems > 0 && <span className="block text-rose-600 font-semibold">{f.lowItems} low</span>}</td>
                    <td className="px-3 py-2 text-right">{f.deliveries.length}</td>
                    <td className="px-3 py-2 text-right font-semibold">{usd(f.receivedUSD)}</td>
                    <td className="px-3 py-2"><span className={`px-1.5 py-0.5 rounded border font-bold ${s.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>{s.status}</span></td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        <button type="button" onClick={() => setViewing(s)} aria-label={`View ${s.name}`} className={button}><Eye className="h-3 w-3" /> View</button>
                        {canManage && <button type="button" onClick={() => edit(s)} aria-label={`Edit ${s.name}`} className={button}><Pencil className="h-3 w-3" /> Edit</button>}
                        {canManage && (
                          <button type="button" onClick={() => toggle(s)} aria-label={`${s.status === 'Active' ? 'Deactivate' : 'Activate'} ${s.name}`} className={button}>
                            {s.status === 'Active' ? <><Ban className="h-3 w-3" /> Deactivate</> : <><CheckCircle2 className="h-3 w-3" /> Activate</>}
                          </button>
                        )}
                        {canDelete && (
                          <button type="button" onClick={() => remove(s)} disabled={f.items.length > 0 || f.deliveries.length > 0} aria-label={`Delete ${s.name}`}
                            title={f.items.length || f.deliveries.length ? 'Has stock items or deliveries on record. Mark it Inactive instead.' : 'Delete'} className={`${button} text-rose-700`}>
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="suppliers" />
          </div>
        )}
      </div>

      {viewing && (() => {
        const s = suppliers.find(x => x.id === viewing.id) || viewing;
        const f = supplierFigures(s, inventory, receipts);
        const line = (k: string, v?: string) => <div><dt className="text-[11px] font-bold text-slate-500 uppercase">{k}</dt><dd className="text-slate-800">{v || '—'}</dd></div>;
        return (
          <Modal title={`Supplier: ${s.name}`} onClose={() => setViewing(null)}>
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              {line('Supplies', s.category)}{line('Status', s.status)}{line('Payment terms', s.paymentTerms)}
              {line('Contact', s.contactPerson)}{line('Phone', s.phone)}{line('Email', s.email)}
              {line('Tax / VAT number', s.taxNumber)}{line('Address', s.address)}{line('Registered by', `${s.createdBy} on ${day(s.timestamp.slice(0, 10))}`)}
              {s.formerNames?.length ? line('Formerly', s.formerNames.join(', ')) : null}
              {s.notes ? <div className="col-span-2 sm:col-span-3">{line('Notes', s.notes)}</div> : null}
            </dl>
            <section aria-label="Stock items supplied">
              <h4 className="text-xs font-bold text-slate-700 mb-1">Stock items supplied ({f.items.length})</h4>
              {f.items.length === 0 ? <p className="text-xs text-slate-400">None yet.</p> : (
                <table className="w-full text-xs"><thead className="text-slate-400 text-left"><tr><th scope="col" className="py-1">Item</th><th scope="col">Code</th><th scope="col" className="text-right">In stock</th><th scope="col" className="text-right">Cost</th></tr></thead>
                  <tbody>{f.items.map(i => <tr key={i.id} className="border-t border-slate-100"><td className="py-1">{i.name}</td><td>{i.sku}</td><td className={`text-right ${i.stock <= i.minStockLevel ? 'text-rose-600 font-bold' : ''}`}>{i.stock} {i.unit}</td><td className="text-right">{usd(i.unitCostUSD)}</td></tr>)}</tbody></table>
              )}
            </section>
            <section aria-label="Deliveries">
              <h4 className="text-xs font-bold text-slate-700 mb-1">Deliveries ({f.deliveries.length}, {usd(f.receivedUSD)})</h4>
              {f.deliveries.length === 0 ? <p className="text-xs text-slate-400">No deliveries received yet.</p> : (
                <table className="w-full text-xs"><thead className="text-slate-400 text-left"><tr><th scope="col" className="py-1">Date</th><th scope="col">GRN</th><th scope="col">Reference</th><th scope="col" className="text-right">Cost</th></tr></thead>
                  <tbody>{f.deliveries.slice(0, 15).map(r => <tr key={r.id} className="border-t border-slate-100"><td className="py-1">{day(r.receivedDate)}</td><td>{r.grnNumber}</td><td>{r.reference || '—'}</td><td className="text-right">{usd(r.totalCostUSD)}</td></tr>)}</tbody></table>
              )}
              {f.deliveries.length > 15 && <p className="text-[11px] text-slate-400 mt-1">The latest 15 of {f.deliveries.length} are shown.</p>}
            </section>
          </Modal>
        );
      })()}
    </div>
  );
}
