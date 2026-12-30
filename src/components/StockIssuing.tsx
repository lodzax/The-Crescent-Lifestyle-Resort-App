import React, { useMemo, useState } from 'react';
import { PackageMinus, Plus, Trash2, Search, ChevronDown, ChevronRight, CheckCircle2, Download, Lock } from 'lucide-react';
import { InventoryItem, IssueDestination, IssuePurpose, OperationalRole, StockIssue } from '../types';
import { canIssueStock } from '../permissions';
import { ISSUE_DESTINATIONS, ISSUE_PURPOSES, closeProblem, defaultPurpose, filterIssues, isStep, issueFigures, issueProblem, summariseIssues, tenths, usedQuantity } from '../stockIssues';
import { today } from '../quotationMoney';
import { exportToCSV, uid } from '../utils';
import Pagination, { usePagination } from './Pagination';

interface Props {
  inventory: InventoryItem[];
  issues: StockIssue[];
  role: OperationalRole;
  onIssue: (issue: StockIssue) => void;
  onClose: (issue: StockIssue) => void;
}

interface Line { key: string; inventoryId: string; quantity: string }
const newLine = (): Line => ({ key: uid('L'), inventoryId: '', quantity: '' });
const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const input = 'w-full text-sm p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand-400';
const label = 'block text-xs font-semibold text-slate-600 space-y-1';
const button = 'text-xs font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const monthStart = () => today().slice(0, 8) + '01';

export default function StockIssuing({ inventory, issues, role, onIssue, onClose }: Props) {
  const canIssue = canIssueStock(role);
  const [destination, setDestination] = useState<IssueDestination>('Kitchen');
  const [purpose, setPurpose] = useState<IssuePurpose>('Meal production');
  const [date, setDate] = useState(today);
  const [collectedBy, setCollectedBy] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Line[]>(() => [newLine()]);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [dest, setDest] = useState('All');
  const [status, setStatus] = useState('All');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState('');

  const items = useMemo(() => [...inventory].sort((a, b) => a.name.localeCompare(b.name)), [inventory]);
  const setLine = (key: string, patch: Partial<Line>) => { setLines(ls => ls.map(l => l.key === key ? { ...l, ...patch } : l)); setDone(''); setError(''); };
  const lineCost = (l: Line) => (Number(l.quantity) || 0) * (inventory.find(i => i.id === l.inventoryId)?.unitCostUSD || 0);
  const total = lines.reduce((s, l) => s + lineCost(l), 0);

  const chooseDestination = (d: IssueDestination) => { setDestination(d); setPurpose(defaultPurpose(d)); setDone(''); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const filled = lines.filter(l => l.inventoryId || l.quantity);
    const draft = {
      date, destination, purpose, collectedBy: collectedBy.trim(), notes: notes.trim(),
      items: filled.map(l => ({ inventoryId: l.inventoryId, quantity: Number(l.quantity) })),
    };
    const problem = issueProblem(draft);
    if (problem) return setError(problem);
    for (const [n, l] of draft.items.entries()) {
      const item = inventory.find(i => i.id === l.inventoryId);
      if (!item) return setError(`Line ${n + 1}: choose an item.`);
      if (l.quantity > item.stock) return setError(`Line ${n + 1}: only ${item.stock} ${item.unit} of ${item.name} in stock.`);
    }
    const issue: StockIssue = {
      id: uid('ISS'), issueNumber: '', date, destination, purpose, collectedBy: draft.collectedBy, notes: draft.notes,
      items: draft.items.map(l => {
        const item = inventory.find(i => i.id === l.inventoryId)!;
        return { inventoryId: item.id, name: item.name, sku: item.sku, unit: item.unit, quantity: l.quantity, unitCostUSD: item.unitCostUSD, returned: 0, wasted: 0 };
      }),
      totalCostUSD: 0, status: 'Open', issuedBy: '', timestamp: new Date().toISOString(),
    };
    if (!window.confirm(`Issue ${issue.items.length} item(s) to the ${destination}? Stock is taken off the shelf now.`)) return;
    onIssue(issue);
    setDone(`Issued to the ${destination}. The number appears once the server has saved it.`);
    setError('');
    setCollectedBy(''); setNotes(''); setLines([newLine()]); setDate(today());
  };

  const filtered: StockIssue[] = useMemo(() => filterIssues(issues, { from, to, destination: dest, status, q: search }), [issues, from, to, dest, status, search]);
  const summary = useMemo(() => summariseIssues(filtered), [filtered]);
  const pg = usePagination(filtered, `${from}|${to}|${dest}|${status}|${search}`, 'crescent_page_issuing');

  const preset = (name: string, start: string, end: string) => {
    const on = from === start && to === end;
    return <button type="button" onClick={() => { setFrom(start); setTo(end); }} aria-pressed={on}
      className={`text-xs font-bold px-2.5 py-2 rounded-lg border cursor-pointer ${on ? 'bg-brand-800 text-gold-100 border-brand-800' : 'border-slate-200 hover:bg-slate-100'}`}>{name}</button>;
  };

  const exportCsv = () => exportToCSV(filtered.flatMap(i => i.items.map(l => ({
    Issue: i.issueNumber, Date: i.date, Destination: i.destination, Purpose: i.purpose, 'Collected by': i.collectedBy, 'Issued by': i.issuedBy, Status: i.status,
    Item: l.name, SKU: l.sku, Unit: l.unit, Issued: l.quantity, Returned: i.status === 'Closed' ? l.returned : '', Wasted: i.status === 'Closed' ? l.wasted : '',
    Used: i.status === 'Closed' ? usedQuantity(l) : '', 'Unit cost (USD)': l.unitCostUSD,
  }))), `stock-issues-${today()}`);

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <h2 className="text-xl font-bold flex items-center gap-2"><PackageMinus className="h-5 w-5" /> Stock Issuing</h2>
        <p className="text-sm text-white/85">Issue stock from the store to the Kitchen and Cafe Bar to make meals and drinks, then close each issue to record what came back and what was wasted.</p>
      </div>

      {canIssue ? (
        <form onSubmit={submit} noValidate aria-label="Issue stock" className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Issue stock</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className={label}>Issue to
              <select value={destination} onChange={e => chooseDestination(e.target.value as IssueDestination)} className={input}>{ISSUE_DESTINATIONS.map(d => <option key={d} value={d}>{d}</option>)}</select>
            </label>
            <label className={label}>For
              <select value={purpose} onChange={e => setPurpose(e.target.value as IssuePurpose)} className={input}>{ISSUE_PURPOSES.map(p => <option key={p} value={p}>{p}</option>)}</select>
            </label>
            <label className={label}>Date
              <input type="date" max={today()} value={date} onChange={e => setDate(e.target.value)} className={input} />
            </label>
            <label className={label}>Collected by
              <input maxLength={120} value={collectedBy} onChange={e => { setCollectedBy(e.target.value); setDone(''); setError(''); }} className={input} />
            </label>
          </div>

          <div className="space-y-2">
            {lines.map((l, n) => {
              const item = inventory.find(i => i.id === l.inventoryId);
              return (
                <div key={l.key} className="grid grid-cols-12 gap-2 items-end bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <label className={`${label} col-span-12 md:col-span-7`}>Item
                    <select value={l.inventoryId} onChange={e => setLine(l.key, { inventoryId: e.target.value })} aria-label={`Item ${n + 1}`} className={input}>
                      <option value="">Choose an inventory item…</option>
                      {items.map(i => <option key={i.id} value={i.id} disabled={i.stock <= 0}>{i.name} ({i.sku}) - {i.stock} {i.unit} in stock</option>)}
                    </select>
                  </label>
                  <label className={`${label} col-span-6 md:col-span-2`}>Quantity{item ? ` (${item.unit})` : ''}
                    <input type="number" inputMode="decimal" min="0" step="0.1" max={item?.stock} value={l.quantity} onChange={e => setLine(l.key, { quantity: e.target.value })} aria-label={`Quantity ${n + 1}`} className={input} />
                  </label>
                  <div className="col-span-4 md:col-span-2 text-right text-sm font-bold pb-2" aria-label={`Cost ${n + 1}`}>{money(lineCost(l))}</div>
                  <button type="button" onClick={() => setLines(ls => ls.length > 1 ? ls.filter(x => x.key !== l.key) : [newLine()])} aria-label={`Remove line ${n + 1}`} className="col-span-2 md:col-span-1 justify-self-end p-2 text-slate-400 hover:text-red-600 cursor-pointer"><Trash2 className="h-4 w-4" /></button>
                </div>
              );
            })}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={() => setLines(ls => [...ls, newLine()])} className={button}><Plus className="h-3.5 w-3.5" /> Add line</button>
              <span className="text-sm">Cost of stock issued <strong>{money(total)}</strong></span>
            </div>
          </div>
          <label className={label}>Notes (optional)
            <input maxLength={300} value={notes} onChange={e => setNotes(e.target.value)} className={input} />
          </label>
          {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
          <div className="flex items-center justify-end gap-3">
            {done && <span role="status" className="text-xs text-emerald-700 flex items-center gap-1"><CheckCircle2 className="h-4 w-4" /> {done}</span>}
            <button type="submit" className="text-sm font-semibold px-4 py-2 rounded-lg bg-brand-800 hover:bg-brand-900 text-gold-100 flex items-center gap-1.5 cursor-pointer"><PackageMinus className="h-4 w-4" /> Issue stock</button>
          </div>
        </form>
      ) : (
        <p className="text-xs text-slate-500 bg-white rounded-xl border border-slate-200/70 p-3 flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" /> Your role can view issues but not make or close them.</p>
      )}

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Find issues</h3>
        <div className="flex flex-wrap items-center gap-2">
          {preset('This month', monthStart(), '')}{preset('All time', '', '')}
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">From <input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} className={`${input} !w-auto`} /></label>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">To <input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} className={`${input} !w-auto`} /></label>
          <select value={dest} onChange={e => setDest(e.target.value)} aria-label="Filter by destination" className={`${input} !w-auto`}><option value="All">All destinations</option>{ISSUE_DESTINATIONS.map(d => <option key={d} value={d}>{d}</option>)}</select>
          <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Filter by status" className={`${input} !w-auto`}><option value="All">Open and closed</option><option value="Open">Open</option><option value="Closed">Closed</option></select>
          <div className="relative flex-1 min-w-[14rem]">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search number, item, person" aria-label="Search issues" className={`${input} pl-8`} />
          </div>
        </div>
      </div>

      <section aria-label="Issue summary" className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {summary.byDestination.map(d => (
          <div key={d.destination} className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4" data-testid={`summary-${d.destination.toLowerCase().replace(' ', '-')}`}>
            <h3 className="text-sm font-bold text-slate-900">{d.destination}</h3>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 text-xs">
              <div><dt className="text-slate-400 font-semibold">Issues</dt><dd className="font-bold">{d.count} ({d.open} open)</dd></div>
              <div><dt className="text-slate-400 font-semibold">Issued</dt><dd className="font-bold">{money(d.issuedUSD)}</dd></div>
              <div><dt className="text-slate-400 font-semibold">Used (closed)</dt><dd className="font-bold">{money(d.usedUSD)}</dd></div>
              <div><dt className="text-slate-400 font-semibold">Wasted (closed)</dt><dd className="font-bold text-rose-700">{money(d.wastedUSD)}</dd></div>
            </dl>
          </div>
        ))}
      </section>

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">Issues <span className="font-normal text-slate-400">({filtered.length}{filtered.length !== issues.length && ` of ${issues.length}`})</span></h3>
          <button type="button" onClick={exportCsv} disabled={filtered.length === 0} className={button}><Download className="h-3.5 w-3.5" /> Export CSV</button>
        </div>
        {filtered.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">{issues.length === 0 ? 'Nothing has been issued yet.' : 'No issues match these filters.'}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {pg.pageItems.map(i => {
              const open = openId === i.id;
              const Chevron = open ? ChevronDown : ChevronRight;
              return (
                <li key={i.id} className="py-2 text-xs">
                  <button type="button" onClick={() => setOpenId(open ? '' : i.id)} aria-expanded={open} className="w-full flex flex-wrap items-center gap-x-4 gap-y-1 text-left cursor-pointer">
                    <Chevron className="h-3.5 w-3.5 text-slate-400" />
                    <span className="font-bold text-slate-900">{i.issueNumber || 'Saving…'}</span>
                    <span>{i.date}</span>
                    <span className="font-semibold">{i.destination}</span>
                    <span className="flex-1 min-w-[8rem] text-slate-500">{i.purpose} · {i.items.length} item(s) · collected by {i.collectedBy}</span>
                    <span className={`px-1.5 py-0.5 rounded-lg border font-bold ${i.status === 'Open' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>{i.status}</span>
                    <span className="font-bold">{money(i.totalCostUSD)}</span>
                  </button>
                  {open && <IssueDetail issue={i} canClose={canIssue} onClose={onClose} />}
                </li>
              );
            })}
          </ul>
        )}
        <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="issues" />
      </div>
    </div>
  );
}

function IssueDetail({ issue, canClose, onClose }: { issue: StockIssue; canClose: boolean; onClose: (issue: StockIssue) => void }) {
  const [closing, setClosing] = useState(false);
  const [qty, setQty] = useState(() => issue.items.map(() => ({ returned: '', wasted: '' })));
  const [closeNotes, setCloseNotes] = useState('');
  const [error, setError] = useState('');
  const closed = issue.status === 'Closed';
  const f = issueFigures(issue);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = qty.map(q => ({ returned: Number(q.returned || 0), wasted: Number(q.wasted || 0) }));
    const problem = closeProblem(issue, lines, closeNotes.trim());
    if (problem) return setError(problem);
    const used = issue.items.map((l, n) => tenths(l.quantity - lines[n].returned - lines[n].wasted));
    if (!window.confirm(`Close ${issue.issueNumber}? Returned stock goes back on the shelf. The rest is recorded as used (${used.reduce((s, u) => s + u, 0)} in total) or wasted. This cannot be changed afterwards.`)) return;
    onClose({ ...issue, items: issue.items.map((l, n) => ({ ...l, ...lines[n] })), closeNotes: closeNotes.trim() });
    setClosing(false);
  };

  return (
    <div className="mt-2 ml-6 space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <caption className="sr-only">Items on {issue.issueNumber}</caption>
          <thead className="text-slate-400"><tr><th scope="col" className="py-1">Item</th><th scope="col">SKU</th><th scope="col" className="text-right">Issued</th><th scope="col" className="text-right">Returned</th><th scope="col" className="text-right">Wasted</th><th scope="col" className="text-right">Used</th><th scope="col" className="text-right">Cost issued</th></tr></thead>
          <tbody>
            {issue.items.map((l, n) => (
              <tr key={n} className="border-t border-slate-100">
                <td className="py-1">{l.name}</td><td>{l.sku}</td>
                <td className="text-right">{l.quantity} {l.unit}</td>
                <td className="text-right">{closed ? l.returned : '—'}</td><td className="text-right">{closed ? l.wasted : '—'}</td><td className="text-right">{closed ? usedQuantity(l) : '—'}</td>
                <td className="text-right">{money(l.quantity * l.unitCostUSD)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-slate-500">Issued by {issue.issuedBy}{issue.notes && ` · ${issue.notes}`}</p>
      {closed && <p className="text-slate-500">Closed by {issue.closedBy}: used {money(f.usedUSD)}, returned {money(f.returnedUSD)}, wasted {money(f.wastedUSD)}.{issue.closeNotes && ` ${issue.closeNotes}`}</p>}
      {!closed && canClose && !closing && <button type="button" onClick={() => setClosing(true)} disabled={!issue.issueNumber} className={button}>Close this issue</button>}
      {!closed && closing && (
        <form onSubmit={submit} aria-label={`Close ${issue.issueNumber}`} className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
          <p className="font-semibold text-slate-700">Enter what came back and what was wasted. The rest counts as used.</p>
          {issue.items.map((l, n) => (
            <div key={n} className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-12 md:col-span-6 font-semibold">{l.name} <span className="text-slate-400 font-normal">({l.quantity} {l.unit} issued)</span></div>
              <label className="col-span-6 md:col-span-3 text-slate-600">Returned
                <input type="number" min="0" step="0.1" max={l.quantity} value={qty[n].returned} onChange={e => { setQty(q => q.map((x, i) => i === n ? { ...x, returned: e.target.value } : x)); setError(''); }} aria-label={`Returned ${l.name}`} className={input} />
              </label>
              <label className="col-span-6 md:col-span-3 text-slate-600">Wasted
                <input type="number" min="0" step="0.1" max={l.quantity} value={qty[n].wasted} onChange={e => { setQty(q => q.map((x, i) => i === n ? { ...x, wasted: e.target.value } : x)); setError(''); }} aria-label={`Wasted ${l.name}`} className={input} />
              </label>
            </div>
          ))}
          <label className="block text-slate-600">Notes (optional)
            <input maxLength={300} value={closeNotes} onChange={e => setCloseNotes(e.target.value)} className={input} />
          </label>
          {error && <p role="alert" className="text-rose-600">{error}</p>}
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setClosing(false)} className={button}>Cancel</button>
            <button type="submit" className="text-xs font-bold px-3 py-1.5 rounded-lg bg-brand-800 hover:bg-brand-900 text-gold-100 cursor-pointer">Close issue</button>
          </div>
        </form>
      )}
    </div>
  );
}
