import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, AlertCircle, Loader2, CheckCircle2, ArrowLeft, Clock } from 'lucide-react';

interface LoginProps {
  onLogin: (email: string, password: string) => Promise<string | null>; // error message, or null on success
  onRequestPasswordReset: (email: string) => Promise<string | null>;
  notice?: string;
}

export default function Login({ onLogin, onRequestPasswordReset, notice }: LoginProps) {
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [requested, setRequested] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const problem = await onLogin(email, password); // the server also rate-limits failed attempts
    if (problem) { setError(problem); setBusy(false); }
  };

  const submitForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError('Enter a valid email address.'); return; }
    setError('');
    const problem = await onRequestPasswordReset(email);
    if (problem) { setError(problem); return; }
    setRequested(true); // same message whether or not the account exists
  };
  const backToLogin = () => { setMode('login'); setRequested(false); setError(''); setPassword(''); };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700">
      <div className="w-full max-w-sm">
        <img src="/crescent_logo.png" alt="The Crescent Lifestyle" className="w-64 mx-auto mb-6 object-contain" />
        {mode === 'forgot' ? (
          <form onSubmit={submitForgot} className="bg-white rounded-2xl shadow-2xl border-b-4 border-gold-300 p-6 space-y-4" aria-label="Forgot password">
            <div>
              <h1 className="text-lg font-bold text-slate-900">Forgot your password?</h1>
              <p className="text-xs text-slate-500">Enter your account email. An administrator will be notified and will set a new password for you.</p>
            </div>
            {requested ? (
              <div role="status" className="flex items-start gap-1.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>If an account exists for <strong>{email.trim()}</strong>, an administrator has been notified. They will contact you with a new password.</span>
              </div>
            ) : (
              <label className="block text-xs font-semibold text-slate-600 space-y-1">
                Email
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    autoComplete="username"
                    autoFocus
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full text-sm pl-9 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-400"
                    placeholder="name@crescent.com"
                  />
                </div>
              </label>
            )}
            {error && (
              <div role="alert" className="flex items-start gap-1.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-px" /> {error}
              </div>
            )}
            {!requested && (
              <button type="submit" className="w-full py-2.5 rounded-lg bg-brand-800 hover:bg-brand-900 text-gold-100 text-sm font-bold cursor-pointer">
                Request password reset
              </button>
            )}
            <button type="button" onClick={backToLogin} className="w-full text-xs font-semibold text-brand-700 hover:text-brand-900 flex items-center justify-center gap-1 cursor-pointer">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
            </button>
          </form>
        ) : (
        <form onSubmit={submit} className="bg-white rounded-2xl shadow-2xl border-b-4 border-gold-300 p-6 space-y-4" aria-label="Sign in">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Sign in</h1>
            <p className="text-xs text-slate-500">Use the credentials issued by your administrator.</p>
          </div>

          {notice && (
            <div role="status" className="flex items-start gap-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
              <Clock className="h-3.5 w-3.5 shrink-0 mt-px" /> {notice}
            </div>
          )}

          <label className="block text-xs font-semibold text-slate-600 space-y-1">
            Email
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                autoComplete="username"
                autoFocus
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full text-sm pl-9 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-400"
                placeholder="name@crescent.com"
              />
            </div>
          </label>

          <label className="block text-xs font-semibold text-slate-600 space-y-1">
            Password
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full text-sm pl-9 pr-10 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-400"
              />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          {error && (
            <div role="alert" className="flex items-start gap-1.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-px" /> {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-lg bg-brand-800 hover:bg-brand-900 text-gold-100 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Sign in
          </button>
          <button type="button" onClick={() => { setMode('forgot'); setError(''); }} className="w-full text-xs font-semibold text-brand-700 hover:text-brand-900 cursor-pointer">
            Forgot password?
          </button>
        </form>
        )}
        <p className="text-center text-[11px] text-gold-200/60 mt-4">The Crescent Lifestyle · Resort ERP</p>
      </div>
    </div>
  );
}
