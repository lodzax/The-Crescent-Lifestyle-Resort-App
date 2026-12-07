import React, { useState } from 'react';
import { LayoutGrid, List } from 'lucide-react';

export type ViewMode = 'cards' | 'list';

// Remembers the chosen layout per screen in localStorage
export function useViewMode(storageKey: string): [ViewMode, (m: ViewMode) => void] {
  const [mode, setMode] = useState<ViewMode>(() => {
    try { return localStorage.getItem(storageKey) === 'list' ? 'list' : 'cards'; } catch { return 'cards'; }
  });
  const update = (m: ViewMode) => {
    setMode(m);
    try { localStorage.setItem(storageKey, m); } catch { /* storage unavailable */ }
  };
  return [mode, update];
}

export default function ViewToggle({ mode, onChange }: { mode: ViewMode; onChange: (m: ViewMode) => void }) {
  const btn = (m: ViewMode, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => onChange(m)}
      aria-pressed={mode === m}
      aria-label={label}
      title={label}
      className={`p-1.5 cursor-pointer ${mode === m ? 'bg-slate-800 text-white' : 'bg-white text-slate-500 hover:bg-slate-100'}`}
    >
      {icon}
    </button>
  );
  return (
    <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden" role="group" aria-label="View mode">
      {btn('cards', 'Card view', <LayoutGrid className="h-3.5 w-3.5" />)}
      {btn('list', 'List view', <List className="h-3.5 w-3.5" />)}
    </div>
  );
}
