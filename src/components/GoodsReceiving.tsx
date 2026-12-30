import React, { useState } from 'react';
import { lineTotal, totalText, unitCostText } from '../receiving';
import { PackageCheck, Plus, Trash2, Search, ChevronDown, ChevronRight, CheckCircle2 } from 'lucide-react';
import { GoodsReceipt, InventoryItem } from '../types';
import { uid } from '../utils';
import Pagination, { usePagination } from './Pagination';

interface Props {
  inventory: InventoryItem[];
  receipts: GoodsReceipt[];
  onReceive: (receipt: GoodsReceipt) => void;
  registered?: string[]; // active suppliers in the supplier register
}

// Unit cost and total cost move together; `basis` is the one the person typed last, and is kept when the quantity changes
interface Line { key: string; inventoryId: string; quantity: string; unitCost: string; total: string; basis: 'unit' | 'total' }

const newLine = (): Line => ({ key: uid('L'), inventoryId: '', quantity: '', unitCost: '', total: '', basis: 'unit' });
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function GoodsReceiving({ inventory, receipts, onReceive, registered = [] }: Props) {
  const [supplier, setSupplier] = useState('');
  const [reference, setReference] = useState('');
  const [receivedDate, setReceivedDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Line[]>(() => [newLine()]);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState('');

  const items = [...inventory].sort((a, b) => a.name.localeCompare(b.name));
  const suppliers = Array.from(new Set(registered.concat(inventory.map(i => i.supplier), receipts.map(r => r.supplier)).filter(Boolean))).sort();
  const total = lines.reduce((sum, l) => sum + (Number(l.total) || 0), 0);

  const setLine = (key: string, patch: Partial<Line>) => {
    setLines(ls => ls.map(l => l.key === key ? { ...l, ...patch } : l));
    setDone('');
  };
  const chooseItem = (key: string, inventoryId: string) => {
    const item = inventory.find(i => i.id === inventoryId);
    setLines(ls => ls.map(l => {
      if (l.key !== key) return l;
      const unitCost = item ? String(item.unitCostUSD) : '';
      return { ...l, inventoryId, unitCost, total: totalText(l.quantity, unitCost), basis: 'unit' };
    }));
    setDone('');
  };
  const setQuantity = (key: string, quantity: string) => {
    setLines(ls => ls.map(l => l.key !== key ? l : l.basis === 'total'
      ? { ...l, quantity, unitCost: unitCostText(quantity, l.total) }
      : { ...l, quantity, total: totalText(quantity, l.unitCost) }));
    setDone('');
  };
  const setUnitCost = (key: string, unitCost: string) => {
    setLines(ls => ls.map(l => l.key !== key ? l : { ...l, unitCost, total: totalText(l.quantity, unitCost), basis: 'unit' }));
    setDone('');
  };
  const setTotal = (key: string, value: string) => {
    setLines(ls => ls.map(l => l.key !== key ? l : { ...l, total: value, unitCost: unitCostText(l.quantity, value), basis: 'total' }));
    setDone('');
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplier.trim()) return setError('Enter the supplier.');
    if (!receivedDate) return setError('Enter the date the goods were received.');
    const filled = lines.filter(l => l.inventoryId || l.quantity);
    if (filled.length === 0) return setError('Add at least one item.');
    const received: GoodsReceipt['items'] = [];
    for (const [n, l] of filled.entries()) {
      const item = inventory.find(i => i.id === l.inventoryId);
      const quantity = Number(l.quantity);
      const unitCost = Number(l.unitCost || 0);
      if (l.total !== '' && !(Number(l.total) >= 0)) return setError(`Line ${n + 1}: the total cost cannot be negative.`);
      if (!item) return setError(`Line ${n + 1}: choose an item.`);
      if (!(quantity > 0) || Math.abs(quantity * 10 - Math.round(quantity * 10)) > 1e-6) {
        return setError(`Line ${n + 1}: enter a quantity above zero, with at most one decimal place.`);
      }
      if (!(unitCost >= 0)) return setError(`Line ${n + 1}: the unit cost cannot be negative.`);
      received.push({ inventoryId: item.id, name: item.name, sku: item.sku, unit: item.unit, quantity, unitCostUSD: unitCost, totalCostUSD: lineTotal(quantity, unitCost) });
    }
    const receipt: GoodsReceipt = {
      id: uid('GRN'),
      grnNumber: `GRN-${receivedDate.replace(/-/g, '')}-${uid('N').slice(-4)}`,
      supplier: supplier.trim(),
      reference: reference.trim(),
      receivedDate,
      notes: notes.trim(),
      items: received,
      totalCostUSD: Math.round(received.reduce((s, l) => s + (l.totalCostUSD || 0), 0) * 100) / 100,
      receivedBy: '',
      timestamp: new Date().toISOString(),
    };
    if (!window.confirm(`Receive ${received.length} item(s) from ${receipt.supplier}? Stock is updated immediately and the record cannot be edited.`)) return;
    onReceive(receipt);
    setDone(`${receipt.grnNumber} recorded and stock updated.`);
    setError('');
    setSupplier(''); setReference(''); setNotes(''); setLines([newLine()]); setReceivedDate(today());
  };

  const q = search.trim().toLowerCase();
  const history = receipts.filter(r => !q ||
    [r.grnNumber, r.supplier, r.reference, r.receivedBy, ...r.items.flatMap(i => [i.name, i.sku])].some(v => (v || '').toLowerCase().includes(q)));
  const pg = usePagination(history, q, 'crescent_page_receiving');

  const input = 'w-full text-sm p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand-400';
  const label = 'block text-xs font-semibold text-slate-600 space-y-1';

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <h2 className="text-xl font-bold flex items-center gap-2"><PackageCheck className="h-5 w-5" /> Goods Receiving</h2>
        <p className="text-sm text-white/85">Record deliveries. Stock on hand is updated as soon as goods are received.</p>
      </div>

      <form onSubmit={submit} noValidate aria-label="Receive goods" className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className={label}>Supplier
            <input list="grn-suppliers" maxLength={120} value={supplier} onChange={e => { setSupplier(e.target.value); setDone(''); }} className={input} />
          </label>
          <datalist id="grn-suppliers">{suppliers.map(s => <option key={s} value={s} />)}</datalist>
          <label className={label}>Delivery note / invoice no.
            <input maxLength={60} value={reference} onChange={e => setReference(e.target.value)} className={input} />
          </label>
          <label className={label}>Date received
            <input type="date" max={today()} value={receivedDate} onChange={e => setReceivedDate(e.target.value)} className={input} />
          </label>
        </div>

        <div className="space-y-2">
          {lines.map((l, n) => {
            const item = inventory.find(i => i.id === l.inventoryId);
            return (
              <div key={l.key} className="grid grid-cols-12 gap-2 items-end bg-slate-50 border border-slate-200 rounded-lg p-2">
                <label className={`${label} col-span-12 md:col-span-4`}>Item
                  <select value={l.inventoryId} onChange={e => chooseItem(l.key, e.target.value)} aria-label={`Item ${n + 1}`} className={input}>
                    <option value="">Choose an inventory item…</option>
                    {items.map(i => <option key={i.id} value={i.id}>{i.name} ({i.sku}) - {i.stock} {i.unit} on hand</option>)}
                  </select>
                </label>
                <label className={`${label} col-span-5 md:col-span-2`}>Quantity{item ? ` (${item.unit})` : ''}
                  <input type="number" inputMode="decimal" min="0" step="0.1" value={l.quantity} onChange={e => setQuantity(l.key, e.target.value)} aria-label={`Quantity ${n + 1}`} className={input} />
                </label>
                <label className={`${label} col-span-5 md:col-span-2`}>Unit cost (USD)
                  <input type="number" inputMode="decimal" min="0" step="any" value={l.unitCost} onChange={e => setUnitCost(l.key, e.target.value)} aria-label={`Unit cost ${n + 1}`} className={input} />
                </label>
                <label className={`${label} col-span-5 md:col-span-3`}>Total cost (USD)
                  <input type="number" inputMode="decimal" min="0" step="0.01" value={l.total} onChange={e => setTotal(l.key, e.target.value)} aria-label={`Total cost ${n + 1}`} className={input} />
                </label>
                <button type="button" onClick={() => setLines(ls => ls.length > 1 ? ls.filter(x => x.key !== l.key) : [newLine()])} aria-label={`Remove line ${n + 1}`} className="col-span-2 md:col-span-1 justify-self-end p-2 text-slate-400 hover:text-red-600 cursor-pointer">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={() => setLines(ls => [...ls, newLine()])} className="text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer">
              <Plus className="h-3.5 w-3.5" /> Add line
            </button>
            <span className="text-sm">Total cost <strong>{money(total)}</strong></span>
          </div>
          <p className="text-[11px] text-slate-400">An item that is not listed has to be added under Inventory first.</p>
        </div>

        <label className={label}>Notes
          <input maxLength={300} value={notes} onChange={e => setNotes(e.target.value)} className={input} />
        </label>
        {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
        <div className="flex items-center justify-end gap-3">
          {done && <span role="status" className="text-xs text-emerald-700 flex items-center gap-1"><CheckCircle2 className="h-4 w-4" /> {done}</span>}
          <button type="submit" className="text-sm font-semibold px-4 py-2 rounded-lg bg-brand-800 hover:bg-brand-900 text-gold-100 flex items-center gap-1.5 cursor-pointer">
            <PackageCheck className="h-4 w-4" /> Receive goods
          </button>
        </div>
      </form>

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">Received goods</h3>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search GRN, supplier or item" aria-label="Search received goods" className={`${input} pl-8 sm:w-72`} />
          </div>
        </div>

        {history.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">{q ? 'No deliveries match your search.' : 'No goods received yet.'}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {pg.pageItems.map(r => {
              const open = openId === r.id;
              const Chevron = open ? ChevronDown : ChevronRight;
              return (
                <li key={r.id} className="py-2 text-xs">
                  <button type="button" onClick={() => setOpenId(open ? '' : r.id)} aria-expanded={open} className="w-full flex flex-wrap items-center gap-x-4 gap-y-1 text-left cursor-pointer">
                    <Chevron className="h-3.5 w-3.5 text-slate-400" />
                    <span className="font-bold text-slate-900">{r.grnNumber}</span>
                    <span>{r.receivedDate}</span>
                    <span className="flex-1 min-w-[8rem]">{r.supplier}{r.reference && <span className="text-slate-400"> · {r.reference}</span>}</span>
                    <span className="text-slate-500">{r.items.length} item(s){r.receivedBy && ` · ${r.receivedBy}`}</span>
                    <span className="font-bold">{money(r.totalCostUSD)}</span>
                  </button>
                  {open && (
                    <div className="mt-2 ml-6 overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="text-slate-400"><tr><th className="py-1">Item</th><th>SKU</th><th className="text-right">Quantity</th><th className="text-right">Unit cost</th><th className="text-right">Cost</th></tr></thead>
                        <tbody>
                          {r.items.map((i, n) => (
                            <tr key={n} className="border-t border-slate-100">
                              <td className="py-1">{i.name}</td><td>{i.sku}</td>
                              <td className="text-right">{i.quantity} {i.unit}</td>
                              <td className="text-right">{money(i.unitCostUSD)}</td>
                              <td className="text-right">{money(i.totalCostUSD ?? i.quantity * i.unitCostUSD)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {r.notes && <p className="text-slate-500 mt-1">Notes: {r.notes}</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="deliveries" />
      </div>
    </div>
  );
}
