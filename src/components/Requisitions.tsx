import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, Plus, Trash2, CheckCircle2, XCircle, Ban, Send, ChevronDown, ChevronUp, Flag, Download, ShieldCheck } from 'lucide-react';
import { OperationalRole } from '../types';
import { CompanySettings } from '../company';
import { buildRequisitionPdf, qrDataUrl, verifyUrl } from '../requisitionPdf';
import { EXPENSE_DEPARTMENTS } from '../expenses';
import { formatAmount } from '../invoiceMoney';
import { today } from '../quotationMoney';
import { REQUISITION_PRIORITIES, REQUISITION_UNITS, Requisition, RequisitionStatus, STAGES, canCancel, canClarify, canDecide, canFlag, decisionAt, isOpen, lineTotal, requisitionProblem, totalOf, canSeeAll } from '../requisitions';
import { uid } from '../utils';
import Pagination, { usePagination } from './Pagination';

interface Props {
  requisitions: Requisition[];
  company: CompanySettings;
  user: { id: string; name: string; role: OperationalRole };
  onSubmit: (doc: Omit<Requisition, 'number' | 'totalUSD' | 'requestedBy' | 'createdAt' | 'status' | 'steps' | 'updatedAt'>) => Promise<void>;
  onDecide: (r: Requisition, decision: 'approve' | 'reject', note: string) => Promise<void>;
  onCancel: (r: Requisition) => Promise<void>;
  onFlag: (r: Requisition, note: string) => Promise<void>;
  onClarify: (r: Requisition, note: string) => Promise<void>;
}

const usd = (n: number) => formatAmount(n, 'USD');
const input = 'w-full text-sm p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand-400';
const label = 'block text-xs font-semibold text-slate-600 space-y-1';
const button = 'text-xs font-bold flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const STATUS_STYLE: Record<RequisitionStatus, string> = {
  'Awaiting General Manager': 'bg-amber-50 text-amber-700 border-amber-200',
  'Awaiting Finance': 'bg-sky-50 text-sky-700 border-sky-200',
  'Awaiting Accountant or Director': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Flagged for clarification': 'bg-orange-50 text-orange-700 border-orange-300',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  Cancelled: 'bg-slate-100 text-slate-500 border-slate-200',
};
const when = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

interface DraftLine { description: string; quantity: string; unit: string; cost: string }
const blankLine = (): DraftLine => ({ description: '', quantity: '1', unit: 'each', cost: '' });

// The three approval steps, drawn as a trail: who has signed, and where it is waiting now
function Trail({ r }: { r: Requisition }) {
  const current = STAGES.findIndex(s => s.status === r.status);
  return (
    <ol className="flex flex-wrap items-center gap-2 text-xs" aria-label="Approval steps">
      {STAGES.map((s, i) => {
        const step = decisionAt(r, s.stage);
        const flagged = r.flaggedAt === s.stage;
        const done = step?.decision === 'Approved' || step?.decision === 'Not needed';
        const rejected = step?.decision === 'Rejected';
        const waiting = i === current || flagged;
        const cls = done ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : rejected ? 'bg-rose-50 border-rose-200 text-rose-700' : flagged ? 'bg-orange-50 border-orange-300 text-orange-800' : waiting ? 'bg-amber-50 border-amber-300 text-amber-800' : 'bg-slate-50 border-slate-200 text-slate-400';
        return (
          <li key={s.stage} className={`px-2.5 py-1.5 rounded-lg border font-semibold ${cls}`}>
            {i + 1}. {s.label}
            <span className="font-normal"> · {step ? `${step.decision === 'Not needed' ? 'not needed' : step.decision.toLowerCase()} by ${step.byName}` : flagged ? 'flagged, waiting for the requester' : waiting ? 'waiting' : r.status === 'Cancelled' || r.status === 'Rejected' ? 'not reached' : 'to come'}</span>
          </li>
        );
      })}
    </ol>
  );
}

// The QR that proves an approval: it opens the server's own check of the signature
function SignatureQr({ r, stage, signature }: { r: Requisition; stage: string; signature: string }) {
  const url = verifyUrl(window.location.origin, r, stage, signature);
  const [src, setSrc] = useState('');
  useEffect(() => { let live = true; qrDataUrl(url, 160).then(d => { if (live) setSrc(d); }); return () => { live = false; }; }, [url]);
  return src ? <img src={src} alt={`Signature QR for the ${stage} approval`} className="w-20 h-20 border border-slate-200 rounded" /> : <div className="w-20 h-20 bg-slate-100 rounded" />;
}

export default function Requisitions({ requisitions, company, user, onSubmit, onDecide, onCancel, onFlag, onClarify }: Props) {
  const approver = canSeeAll(user.role) && STAGES.some(s => (s.roles as string[]).includes(user.role));
  const needsMe = (r: Requisition) => canDecide(user, r) || canClarify(user, r);
  const [view, setView] = useState<'action' | 'mine' | 'all'>(approver || requisitions.some(needsMe) ? 'action' : 'mine');
  const [composing, setComposing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [neededBy, setNeededBy] = useState(today());
  const [priority, setPriority] = useState<(typeof REQUISITION_PRIORITIES)[number]>('Normal');
  const [justification, setJustification] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([blankLine()]);

  const numbers = lines.map(l => ({ quantity: Number(l.quantity), unitCostUSD: Number(l.cost) }));
  const draftTotal = totalOf(numbers.map(n => ({ quantity: Number.isFinite(n.quantity) ? n.quantity : 0, unitCostUSD: Number.isFinite(n.unitCostUSD) ? n.unitCostUSD : 0 })));

  const counts = useMemo(() => ({
    action: requisitions.filter(needsMe).length,
    mine: requisitions.filter(r => r.requestedBy.id === user.id).length,
    all: requisitions.length,
  }), [requisitions, user]);

  const shown = useMemo(() => {
    const list = view === 'action' ? requisitions.filter(needsMe) : view === 'mine' ? requisitions.filter(r => r.requestedBy.id === user.id) : requisitions;
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [requisitions, view, user]);
  const pg = usePagination<Requisition>(shown, view, 'crescent_page_requisitions');

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true); setMessage(null);
    try { await fn(); setMessage({ kind: 'ok', text: ok }); return true; }
    catch (e) { setMessage({ kind: 'error', text: (e as Error).message }); return false; }
    finally { setBusy(false); }
  };

  const download = async (r: Requisition) => {
    setBusy(true); setMessage(null);
    try { (await buildRequisitionPdf(r, company, window.location.origin)).save(`Crescent_${r.number}.pdf`); }
    catch (e) { setMessage({ kind: 'error', text: `The PDF could not be made: ${(e as Error).message}` }); }
    finally { setBusy(false); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = lines.map(l => ({ description: l.description.trim(), quantity: Number(l.quantity), unit: l.unit, unitCostUSD: Number(l.cost) }));
    const doc = { id: uid('RQ'), title: title.trim(), department, neededBy, priority, justification: justification.trim(), items };
    const problem = requisitionProblem(doc);
    if (problem) { setMessage({ kind: 'error', text: problem }); return; }
    const ok = await run(() => onSubmit(doc), 'Requisition submitted. It is now with the General Manager.');
    if (ok) { setComposing(false); setTitle(''); setDepartment(''); setJustification(''); setPriority('Normal'); setLines([blankLine()]); setView('mine'); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2"><ClipboardCheck className="w-5 h-5 text-brand-600" /> Requisitions</h2>
          <p className="text-xs text-slate-500 mt-0.5">Ask for something to be bought. Each request is approved by the General Manager, then Finance, then an Accountant or a Director.</p>
        </div>
        <button type="button" onClick={() => { setComposing(v => !v); setMessage(null); }} className="text-sm font-bold flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700 cursor-pointer">
          <Plus className="w-4 h-4" /> New requisition
        </button>
      </div>

      {message && <div role={message.kind === 'error' ? 'alert' : 'status'} className={`text-sm rounded-lg border px-3 py-2 ${message.kind === 'error' ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`}>{message.text}</div>}

      {composing && (
        <form aria-label="New requisition" onSubmit={submit} className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <label className={`${label} md:col-span-2`}>Title<input className={input} value={title} maxLength={120} onChange={e => setTitle(e.target.value)} placeholder="e.g. Replacement deep fryer" /></label>
            <label className={label}>Department
              <select className={input} value={department} onChange={e => setDepartment(e.target.value)}>
                <option value="">Choose…</option>
                {EXPENSE_DEPARTMENTS.map(d => <option key={d}>{d}</option>)}
              </select>
            </label>
            <label className={label}>Needed by<input type="date" className={input} value={neededBy} min={today()} onChange={e => setNeededBy(e.target.value)} /></label>
            <label className={label}>Priority
              <select className={input} value={priority} onChange={e => setPriority(e.target.value as typeof priority)}>{REQUISITION_PRIORITIES.map(p => <option key={p}>{p}</option>)}</select>
            </label>
            <label className={`${label} md:col-span-3`}>Why is it needed?<input className={input} value={justification} maxLength={1000} onChange={e => setJustification(e.target.value)} placeholder="The reason, in a sentence or two" /></label>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-slate-600 mb-1">Items</legend>
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-end">
                <label className={`${label} col-span-12 md:col-span-5`}>{i === 0 ? 'Description' : <span className="sr-only">Description</span>}<input aria-label={`Item ${i + 1} description`} className={input} value={l.description} maxLength={200} onChange={e => setLines(lines.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} /></label>
                <label className={`${label} col-span-4 md:col-span-2`}>{i === 0 ? 'Quantity' : <span className="sr-only">Quantity</span>}<input aria-label={`Item ${i + 1} quantity`} inputMode="decimal" className={input} value={l.quantity} onChange={e => setLines(lines.map((x, j) => j === i ? { ...x, quantity: e.target.value } : x))} /></label>
                <label className={`${label} col-span-4 md:col-span-2`}>{i === 0 ? 'Unit' : <span className="sr-only">Unit</span>}
                  <select aria-label={`Item ${i + 1} unit`} className={input} value={l.unit} onChange={e => setLines(lines.map((x, j) => j === i ? { ...x, unit: e.target.value } : x))}>{REQUISITION_UNITS.map(u => <option key={u}>{u}</option>)}</select>
                </label>
                <label className={`${label} col-span-4 md:col-span-2`}>{i === 0 ? 'Estimated cost each (USD)' : <span className="sr-only">Estimated cost each</span>}<input aria-label={`Item ${i + 1} estimated cost each`} inputMode="decimal" className={input} value={l.cost} onChange={e => setLines(lines.map((x, j) => j === i ? { ...x, cost: e.target.value } : x))} /></label>
                <button type="button" aria-label={`Remove item ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))} className={`${button} col-span-12 md:col-span-1 justify-center`}><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
            <button type="button" onClick={() => setLines([...lines, blankLine()])} className={button}><Plus className="w-3.5 h-3.5" /> Add item</button>
          </fieldset>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-bold text-slate-800">Estimated total <span data-testid="draft-total">{usd(draftTotal)}</span></p>
            <div className="flex gap-2">
              <button type="button" className={button} onClick={() => setComposing(false)}>Cancel</button>
              <button type="submit" disabled={busy} className="text-sm font-bold flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700 cursor-pointer disabled:opacity-50"><Send className="w-4 h-4" /> Submit for approval</button>
            </div>
          </div>
        </form>
      )}

      <div role="tablist" aria-label="Show requisitions" className="flex flex-wrap gap-2">
        {([['action', 'Needs my action', counts.action], ['mine', 'My requisitions', counts.mine], ['all', 'All requisitions', counts.all]] as const)
          .filter(([id]) => id === 'mine' || (id === 'action' && (approver || counts.action > 0)) || (id === 'all' && canSeeAll(user.role)))
          .map(([id, text, n]) => (
            <button key={id} role="tab" aria-selected={view === id} onClick={() => setView(id)} className={`text-xs font-bold px-3 py-1.5 rounded-lg border cursor-pointer ${view === id ? 'bg-brand-600 text-white border-brand-600' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
              {text} <span className="opacity-70">({n})</span>
            </button>
          ))}
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-slate-400 text-center py-10 bg-white rounded-xl border border-slate-200/70">
          {view === 'action' ? 'Nothing is waiting for you.' : view === 'mine' ? 'You have not raised a requisition yet.' : 'No requisitions yet.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {pg.pageItems.map(r => {
            const expanded = open === r.id;
            const mine = r.requestedBy.id === user.id;
            const stage = STAGES.find(s => s.status === r.status);
            return (
              <li key={r.id} aria-label={`Requisition ${r.number}`} className="bg-white rounded-xl border border-slate-200/70 shadow-sm">
                <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : r.id)} className="w-full text-left p-4 flex flex-wrap items-center gap-x-4 gap-y-2 cursor-pointer">
                  <span className="text-xs font-mono font-bold text-slate-500">{r.number}</span>
                  <span className="font-bold text-slate-900 text-sm flex-1 min-w-[10rem]">{r.title}</span>
                  {r.priority === 'Urgent' && <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">Urgent</span>}
                  <span className="text-xs text-slate-500">{r.department} · by {r.requestedBy.name}</span>
                  <span className="text-sm font-bold text-slate-800">{usd(r.totalUSD)}</span>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                  {expanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                </button>
                {expanded && (
                  <div className="border-t border-slate-100 p-4 space-y-4">
                    <Trail r={r} />
                    <dl className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                      <div><dt className="text-slate-400">Raised</dt><dd className="font-semibold text-slate-700">{when(r.createdAt)} by {r.requestedBy.name} ({r.requestedBy.role})</dd></div>
                      <div><dt className="text-slate-400">Needed by</dt><dd className="font-semibold text-slate-700">{r.neededBy}</dd></div>
                      <div><dt className="text-slate-400">Department</dt><dd className="font-semibold text-slate-700">{r.department}</dd></div>
                      <div><dt className="text-slate-400">Priority</dt><dd className="font-semibold text-slate-700">{r.priority}</dd></div>
                    </dl>
                    <p className="text-sm text-slate-700"><span className="text-xs text-slate-400 block">Reason</span>{r.justification}</p>
                    <table className="w-full text-xs">
                      <caption className="sr-only">Items on {r.number}</caption>
                      <thead className="text-slate-400 text-left"><tr><th scope="col" className="py-1 font-semibold">Item</th><th scope="col" className="font-semibold text-right">Quantity</th><th scope="col" className="font-semibold text-right">Cost each</th><th scope="col" className="font-semibold text-right">Total</th></tr></thead>
                      <tbody>
                        {r.items.map((l, i) => (
                          <tr key={i} className="border-t border-slate-100"><th scope="row" className="py-1.5 text-left font-medium text-slate-800">{l.description}</th><td className="text-right">{l.quantity} {l.unit}</td><td className="text-right">{usd(l.unitCostUSD)}</td><td className="text-right font-semibold">{usd(lineTotal(l))}</td></tr>
                        ))}
                      </tbody>
                      <tfoot><tr className="border-t border-slate-200"><th scope="row" colSpan={3} className="py-1.5 text-right font-bold">Total</th><td className="text-right font-bold">{usd(r.totalUSD)}</td></tr></tfoot>
                    </table>
                    {r.steps.some(s => s.note) && (
                      <ul className="text-xs space-y-1" aria-label="Notes">
                        {r.steps.filter(s => s.note).map((s, i) => <li key={i} className={s.decision === 'Flagged' ? 'text-orange-700' : 'text-slate-600'}><span className="font-semibold">{s.byName}</span> ({s.byRole}, {s.decision.toLowerCase()} {when(s.at)}): {s.note}</li>)}
                      </ul>
                    )}
                    {r.steps.some(s => s.signature) && (
                      <div aria-label="Approval signatures" className="space-y-2">
                        <p className="text-xs font-bold text-slate-700 flex items-center gap-1"><ShieldCheck className="w-4 h-4 text-emerald-600" /> Digital signatures</p>
                        <div className="flex flex-wrap gap-4">
                          {r.steps.filter(s => s.signature).map(s => (
                            <div key={s.stage} className="flex items-center gap-2 text-[11px] text-slate-600">
                              <SignatureQr r={r} stage={s.stage} signature={s.signature!} />
                              <div><p className="font-bold text-slate-800">{STAGES.find(x => x.stage === s.stage)?.label}</p><p>{s.byName}</p><p>{when(s.at)}</p><p className="font-mono text-[10px] text-slate-400">{s.signature!.slice(0, 12)}…</p></div>
                            </div>
                          ))}
                        </div>
                        <p className="text-[11px] text-slate-400">Scan a code with a phone to check it against the Crescent system.</p>
                      </div>
                    )}
                    {canClarify(user, r) && (
                      <div className="rounded-lg bg-orange-50 border border-orange-200 p-3 space-y-2">
                        <p className="text-xs font-bold text-orange-800">An approver needs more information</p>
                        <p className="text-sm text-slate-700">{[...r.steps].reverse().find(x => x.decision === 'Flagged')?.note}</p>
                        <label className={label}>Your answer
                          <input aria-label={`Answer for ${r.number}`} className={input} value={notes[r.id] || ''} maxLength={500} onChange={e => setNotes({ ...notes, [r.id]: e.target.value })} />
                        </label>
                        <button type="button" disabled={busy} className={`${button} bg-orange-600 text-white border-orange-600 hover:bg-orange-700`} onClick={() => run(() => onClarify(r, (notes[r.id] || '').trim()), `Your answer on ${r.number} was sent.`)}><Send className="w-4 h-4" /> Send answer</button>
                      </div>
                    )}
                    {canDecide(user, r) && (
                      <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-2">
                        <p className="text-xs font-bold text-amber-800">Your decision as {stage?.label}</p>
                        {r.steps.some(x => x.decision === 'Clarified' && x.stage === stage?.stage) && <p className="text-xs text-slate-600">The requester has answered your question (see the notes above).</p>}
                        <label className={label}>Note (required to reject or to flag)
                          <input aria-label={`Note for ${r.number}`} className={input} value={notes[r.id] || ''} maxLength={500} onChange={e => setNotes({ ...notes, [r.id]: e.target.value })} />
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" disabled={busy} className={`${button} bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700`} onClick={() => run(() => onDecide(r, 'approve', (notes[r.id] || '').trim()), `${r.number} approved and signed.`)}><CheckCircle2 className="w-4 h-4" /> Approve</button>
                          <button type="button" disabled={busy} className={`${button} text-orange-700 border-orange-200 hover:bg-orange-50`} onClick={() => run(() => onFlag(r, (notes[r.id] || '').trim()), `${r.number} flagged. The requester has been asked.`)}><Flag className="w-4 h-4" /> Flag for clarification</button>
                          <button type="button" disabled={busy} className={`${button} text-rose-700 border-rose-200 hover:bg-rose-50`} onClick={() => run(() => onDecide(r, 'reject', (notes[r.id] || '').trim()), `${r.number} rejected.`)}><XCircle className="w-4 h-4" /> Reject</button>
                        </div>
                      </div>
                    )}
                    {r.status === 'Approved' && <button type="button" disabled={busy} className={`${button} bg-slate-800 text-white border-slate-800 hover:bg-slate-900`} onClick={() => download(r)}><Download className="w-4 h-4" /> Download PDF</button>}
                    {isOpen(r.status) && mine && !canDecide(user, r) && !canClarify(user, r) && <p className="text-xs text-slate-500">{stage ? `Waiting for the ${stage.label}.` : 'Waiting for your answer to the flag.'}</p>}
                    {canCancel(user, r) && <button type="button" disabled={busy} className={button} onClick={() => run(() => onCancel(r), `${r.number} cancelled.`)}><Ban className="w-4 h-4" /> Cancel this requisition</button>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total} onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="requisitions" />
    </div>
  );
}
