import React from 'react';
import { Clock } from 'lucide-react';

export default function SessionWarning({ secondsLeft, onStay, onSignOut }: { secondsLeft: number; onStay: () => void; onSignOut: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs" role="alertdialog" aria-modal="true" aria-label="Session about to expire">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 text-center space-y-3 border-b-4 border-gold-300">
        <Clock className="h-9 w-9 text-brand-700 mx-auto" />
        <h3 className="text-sm font-bold text-slate-900">Still there?</h3>
        <p className="text-xs text-slate-600">
          For your security you will be signed out in <strong className="text-slate-900">{secondsLeft}s</strong> due to inactivity.
        </p>
        <div className="flex justify-center gap-2 pt-1">
          <button onClick={onSignOut} className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer">Sign out now</button>
          <button onClick={onStay} autoFocus className="text-sm px-3 py-1.5 rounded-lg bg-brand-800 hover:bg-brand-900 text-gold-100 font-semibold cursor-pointer">Stay signed in</button>
        </div>
      </div>
    </div>
  );
}
