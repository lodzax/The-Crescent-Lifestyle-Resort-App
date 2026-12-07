import React, { useState } from 'react';
import { X, Eye, EyeOff, Loader2, CheckCircle2 } from 'lucide-react';
import { AppUser } from '../types';
import { passwordProblem, MIN_PASSWORD_LENGTH } from '../auth';

interface Props {
  user: AppUser;
  onClose: () => void;
  onChange: (current: string, next: string) => Promise<string | null>; // error message, or null on success
}

export default function ChangePasswordModal({ user, onClose, onChange }: Props) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    const problem = passwordProblem(next);
    if (problem) return setError(problem);
    if (next !== confirm) return setError('The new passwords do not match.');
    if (next === current) return setError('The new password must be different from the current one.');

    setBusy(true);
    const failed = await onChange(current, next);
    setBusy(false);
    if (failed) return setError(failed);
    setDone(true);
  };

  const input = 'w-full text-sm p-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-400';
  const type = show ? 'text' : 'password';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label="Change my password">
      {done ? (
        <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 text-center space-y-3">
          <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900">Password updated</h3>
          <p className="text-xs text-slate-500">Use your new password the next time you sign in.</p>
          <button onClick={onClose} className="text-sm px-4 py-1.5 rounded-lg bg-brand-800 text-gold-100 font-semibold cursor-pointer">Done</button>
        </div>
      ) : (
        <form onSubmit={submit} className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-5 space-y-3">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Change my password</h3>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="h-4 w-4" /></button>
          </div>

          <label className="block text-xs font-medium text-slate-500 space-y-1">
            Current password
            <input type={type} autoComplete="current-password" autoFocus value={current} onChange={e => setCurrent(e.target.value)} className={input} />
          </label>
          <label className="block text-xs font-medium text-slate-500 space-y-1">
            New password
            <input type={type} autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} placeholder={`Min ${MIN_PASSWORD_LENGTH} characters`} className={input} />
          </label>
          <label className="block text-xs font-medium text-slate-500 space-y-1">
            Confirm new password
            <input type={type} autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} className={input} />
          </label>
          <button type="button" onClick={() => setShow(!show)} className="text-[11px] text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer">
            {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} {show ? 'Hide' : 'Show'} passwords
          </button>

          {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer">Cancel</button>
            <button type="submit" disabled={busy} className="text-sm px-3 py-1.5 rounded-lg bg-brand-800 hover:bg-brand-900 disabled:opacity-60 text-gold-100 font-semibold flex items-center gap-1.5 cursor-pointer">
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Update password
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
