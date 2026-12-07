import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { Upload, FileSpreadsheet, X } from 'lucide-react';
import { InventoryItem } from '../types';
import { buildInventoryTemplate, ImportError, ImportPlan, MAX_FILE_BYTES, planInventoryImport } from '../inventoryImport';

interface Props {
  inventory: InventoryItem[];
  posLinkedIds: Set<string>;
  onImport: (added: InventoryItem[], updated: InventoryItem[], fileName: string) => void;
}

export default function InventoryImport({ inventory, posLinkedIds, onImport }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ file: ArrayBuffer; name: string } | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  // Worked out from the latest stock list each time, so sales made while the dialog is open are respected
  let plan: ImportPlan | null = null;
  let planError = '';
  if (pending) {
    try { plan = planInventoryImport(pending.file, inventory, posLinkedIds); }
    catch (e) { planError = e instanceof ImportError ? e.message : 'This file could not be read as a spreadsheet.'; }
  }
  const changes = plan ? plan.added.length + plan.updated.length : 0;
  const close = () => { setPending(null); setError(''); };

  const choose = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow choosing the same file again
    if (!file) return;
    setDone('');
    setError('');
    if (!/\.xlsx$/i.test(file.name)) return setError('Choose an Excel .xlsx file.');
    if (file.size > MAX_FILE_BYTES) return setError('The file is larger than 2 MB.');
    setPending({ file: await file.arrayBuffer(), name: file.name });
  };

  const confirm = () => {
    if (!pending || !plan) return;
    onImport(plan.added, plan.updated, pending.name);
    setDone(`Imported ${pending.name}: ${plan.added.length} added, ${plan.updated.length} updated.`);
    close();
  };

  const button = 'flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg font-bold whitespace-nowrap cursor-pointer bg-white hover:bg-slate-100 text-slate-900';

  return (
    <>
      <button onClick={() => fileInput.current?.click()} className={button}><Upload className="h-3 w-3" /> Import XLSX</button>
      <button onClick={() => XLSX.writeFile(buildInventoryTemplate(inventory), 'Crescent_Inventory.xlsx')} className={button} title="Download the current stock list in the import layout">
        <FileSpreadsheet className="h-3 w-3" /> Template
      </button>
      <input ref={fileInput} type="file" accept=".xlsx" onChange={choose} className="hidden" aria-label="Inventory spreadsheet" />
      {error && !pending && <p role="alert" className="basis-full text-xs font-semibold text-gold-200">{error}</p>}
      {done && <p role="status" className="basis-full text-xs font-semibold text-gold-200">{done}</p>}

      {pending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 text-slate-800" role="dialog" aria-modal="true" aria-label="Import inventory">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-5 space-y-3 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Import inventory</h3>
                <p className="text-xs text-slate-500 break-all">{pending.name}</p>
              </div>
              <button onClick={close} aria-label="Close" className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="h-4 w-4" /></button>
            </div>

            {planError && <p role="alert" className="text-sm text-rose-600">{planError}</p>}
            {plan && (
              <>
                <p className="text-sm">
                  <strong>{plan.added.length}</strong> new, <strong>{plan.updated.length}</strong> to update, {plan.unchanged} unchanged
                  {plan.errors.length > 0 && <>, <strong className="text-rose-600">{plan.errors.length} skipped</strong></>}.
                </p>
                <p className="text-xs text-slate-500">The Stock column replaces the quantity on hand. Blank cells keep the current value. Items sold on the POS keep their name and department.</p>
                <div className="overflow-y-auto text-xs space-y-1 min-h-0">
                  {plan.errors.slice(0, 50).map(m => <p key={m} className="text-rose-600">{m}</p>)}
                  {[...plan.added.map(i => ({ i, tag: 'New' })), ...plan.updated.map(i => ({ i, tag: 'Update' }))].slice(0, 50).map(({ i, tag }) => (
                    <p key={i.id} className="flex justify-between gap-2 border-b border-slate-100 py-0.5">
                      <span><span className="font-semibold">{tag}</span> {i.sku} · {i.name}</span>
                      <span className="whitespace-nowrap">
                        {tag === 'Update' && `${inventory.find(x => x.id === i.id)?.stock} → `}{i.stock} {i.unit}
                      </span>
                    </p>
                  ))}
                  {changes > 50 && <p className="text-slate-400">…and {changes - 50} more.</p>}
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button onClick={close} className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer">Cancel</button>
              <button onClick={confirm} disabled={changes === 0} className="text-sm px-3 py-1.5 rounded-lg bg-brand-800 hover:bg-brand-900 disabled:opacity-40 text-gold-100 font-semibold cursor-pointer">
                Import {changes} item{changes === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
