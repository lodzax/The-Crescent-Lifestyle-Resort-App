import ClientComputers from './ClientComputers';
import React, { useState } from 'react';
import { Activity, Plus, Search, Trash2, UserCheck, UserX, Users, ShieldCheck, X, Eye, EyeOff, KeyRound } from 'lucide-react';
import { AppUser, AuditLog, OperationalRole, PasswordResetRequest } from '../types';
import Pagination, { usePagination } from './Pagination';
import { activityFor } from '../activity';
import { passwordProblem, MIN_PASSWORD_LENGTH } from '../auth';
import { ALL_ROLES, canAccess, needsTerminal } from '../permissions';
import { TERMINALS } from '../sales';

interface Props {
  users: AppUser[];
  currentRole: OperationalRole;
  currentUserId: string;
  audits: AuditLog[];
  onViewActivity: (userId: string) => void;
  resetRequests: PasswordResetRequest[];
  onDismissResetRequest: (userId: string) => void;
  onAddUser: (u: { name: string; email: string; role: OperationalRole; password: string; posTerminals: string[] }) => Promise<string | null>;
  onUpdateUser: (id: string, patch: { role?: OperationalRole; status?: AppUser['status']; password?: string; posTerminals?: string[] }) => Promise<string | null>;
  onDeleteUser: (id: string) => void;
}

const ROLE_STYLE: Record<string, { pill: string; avatar: string }> = {
  Admin: { pill: 'bg-violet-100 text-violet-700 border-violet-200', avatar: 'from-violet-500 to-purple-600' },
  'General Manager': { pill: 'bg-indigo-100 text-indigo-700 border-indigo-200', avatar: 'from-indigo-500 to-blue-600' },
  Receptionist: { pill: 'bg-blue-100 text-blue-700 border-blue-200', avatar: 'from-sky-500 to-blue-600' },
  Cashier: { pill: 'bg-cyan-100 text-cyan-700 border-cyan-200', avatar: 'from-cyan-500 to-sky-600' },
  'Chef/Kitchen': { pill: 'bg-orange-100 text-orange-700 border-orange-200', avatar: 'from-orange-500 to-red-500' },
  'Butler/Events': { pill: 'bg-pink-100 text-pink-700 border-pink-200', avatar: 'from-pink-500 to-rose-500' },
  'Butcher/Cafe': { pill: 'bg-amber-100 text-amber-700 border-amber-200', avatar: 'from-amber-400 to-orange-500' },
  Director: { pill: 'bg-rose-100 text-rose-700 border-rose-200', avatar: 'from-rose-500 to-pink-600' },
  Accountant: { pill: 'bg-teal-100 text-teal-700 border-teal-200', avatar: 'from-teal-500 to-cyan-600' },
  Treasurer: { pill: 'bg-lime-100 text-lime-800 border-lime-200', avatar: 'from-lime-500 to-green-600' },
  'Finance Manager': { pill: 'bg-green-100 text-green-800 border-green-200', avatar: 'from-green-500 to-emerald-700' },
  Finance: { pill: 'bg-emerald-100 text-emerald-700 border-emerald-200', avatar: 'from-emerald-500 to-teal-600' },
};

function TerminalChoices({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {TERMINALS.map(t => (
        <label key={t} className="flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer">
          <input type="checkbox" checked={value.includes(t)} onChange={e => onChange(e.target.checked ? [...value, t] : value.filter(x => x !== t))} />
          {t}
        </label>
      ))}
    </div>
  );
}

const initials = (n: string) => n.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();

export default function UserManagement({ users, currentRole, currentUserId, audits, onViewActivity, resetRequests, onDismissResetRequest, onAddUser, onUpdateUser, onDeleteUser }: Props) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('All');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'Receptionist' as OperationalRole, posTerminals: [] as string[] });
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [resetUser, setResetUser] = useState<AppUser | null>(null);
  const [resetPw, setResetPw] = useState('');
  const [resetError, setResetError] = useState('');
  const [saving, setSaving] = useState(false);
  const [assignUser, setAssignUser] = useState<AppUser | null>(null);
  const [assigned, setAssigned] = useState<string[]>([]);
  const [assignError, setAssignError] = useState('');

  const filtered = users.filter(u =>
    (roleFilter === 'All' || u.role === roleFilter) &&
    (u.name + u.email).toLowerCase().includes(search.toLowerCase())
  );
  const pg = usePagination(filtered, [search, roleFilter].join('|'), 'crescent_pagesize_users');

  if (currentRole !== 'Admin') {
    return <div className="bg-white rounded-xl p-10 text-center text-slate-500">Only Admins can manage users.</div>;
  }

  const stats = [
    { label: 'Total users', value: users.length, icon: Users, grad: 'from-violet-500 to-purple-600' },
    { label: 'Active', value: users.filter(u => u.status === 'Active').length, icon: UserCheck, grad: 'from-emerald-500 to-teal-600' },
    { label: 'Suspended', value: users.filter(u => u.status === 'Suspended').length, icon: UserX, grad: 'from-rose-500 to-pink-600' },
    { label: 'Admins', value: users.filter(u => u.role === 'Admin').length, icon: ShieldCheck, grad: 'from-amber-400 to-orange-500' },
  ];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !/^\S+@\S+\.\S+$/.test(form.email)) {
      setError('Enter a name and a valid email address.');
      return;
    }
    if (users.some(u => u.email.toLowerCase() === form.email.toLowerCase())) {
      setError('A user with this email already exists.');
      return;
    }
    const pwProblem = passwordProblem(form.password);
    if (pwProblem) {
      setError(pwProblem);
      return;
    }
    setSaving(true);
    const failed = await onAddUser({ name: form.name.trim(), email: form.email.trim(), role: form.role, password: form.password, posTerminals: needsTerminal(form.role) ? form.posTerminals : [] });
    setSaving(false);
    if (failed) { setError(failed); return; }
    setForm({ name: '', email: '', password: '', role: 'Receptionist', posTerminals: [] });
    setShowPw(false);
    setError('');
    setShowForm(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <div>
          <h2 className="text-xl font-bold">User Management</h2>
          <p className="text-sm text-white/85">Create staff accounts, assign roles and control access</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 border border-white/30 text-white text-sm px-3 py-1.5 rounded-lg font-semibold cursor-pointer self-start sm:self-auto"
        >
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showForm ? 'Cancel' : 'Add user'}
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map(s => {
          const Icon = s.icon;
          return (
            <div key={s.label} className={`bg-gradient-to-br ${s.grad} text-white rounded-2xl p-4 shadow-md flex items-center justify-between`}>
              <div>
                <p className="text-xs text-white/80">{s.label}</p>
                <p className="text-2xl font-bold">{s.value}</p>
              </div>
              <div className="p-2 bg-white/20 rounded-xl"><Icon className="h-5 w-5" /></div>
            </div>
          );
        })}
      </div>

      {resetRequests.length > 0 && (
        <div className="bg-gold-50 border border-gold-300 rounded-xl p-3 space-y-2" role="region" aria-label="Password reset requests">
          <h3 className="text-sm font-bold text-brand-900 flex items-center gap-1.5">
            <KeyRound className="h-4 w-4" /> Password reset requests ({resetRequests.length})
          </h3>
          <ul className="divide-y divide-gold-200">
            {resetRequests.map(r => {
              const user = users.find(u => u.id === r.userId);
              if (!user) return null;
              return (
                <li key={r.userId} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{user.name}</span>
                    <span className="text-slate-500"> · {r.email} · requested {new Date(r.requestedAt).toLocaleString()}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setResetUser(user); setResetPw(''); setResetError(''); }}
                      className="font-semibold px-2.5 py-1 rounded-lg bg-brand-800 text-gold-100 hover:bg-brand-900 cursor-pointer"
                    >Set new password</button>
                    <button
                      onClick={() => onDismissResetRequest(r.userId)}
                      className="font-semibold px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >Dismiss</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {showForm && (
        <form onSubmit={submit} className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <label className="text-xs font-medium text-slate-500 space-y-1 block">
            Full name
            <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full text-sm p-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500" />
          </label>
          <label className="text-xs font-medium text-slate-500 space-y-1 block">
            Email
            <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="w-full text-sm p-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500" />
          </label>
          <label className="text-xs font-medium text-slate-500 space-y-1 block">
            Password
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                autoComplete="new-password"
                value={form.password}
                onChange={e => setForm({ ...form, password: e.target.value })}
                placeholder={`Min ${MIN_PASSWORD_LENGTH} characters`}
                className="w-full text-sm p-2 pr-8 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <button type="button" onClick={() => setShowPw(!showPw)} aria-label={showPw ? 'Hide password' : 'Show password'} className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>
          <label className="text-xs font-medium text-slate-500 space-y-1 block">
            Role
            <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value as OperationalRole })} className="w-full text-sm p-2 border border-slate-200 rounded-lg bg-white focus:outline-none">
              {ALL_ROLES.map(r => <option key={r}>{r}</option>)}
            </select>
          </label>
          <button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold py-2 rounded-lg cursor-pointer">Create user</button>
          {needsTerminal(form.role) && (
            <fieldset className="md:col-span-5 space-y-1.5">
              <legend className="text-xs font-medium text-slate-500">POS terminals (a {form.role} can only sell on the ones ticked)</legend>
              <TerminalChoices value={form.posTerminals} onChange={posTerminals => setForm({ ...form, posTerminals })} />
            </fieldset>
          )}
          {error && <p role="alert" className="md:col-span-5 text-xs text-rose-600">{error}</p>}
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-3 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name or email..." className="w-full text-sm pl-9 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500" />
        </div>
        <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)} className="text-sm p-2 border border-slate-200 rounded-lg bg-white">
          <option>All</option>
          {ALL_ROLES.map(r => <option key={r}>{r}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <th className="p-3 font-semibold">User</th>
              <th className="p-3 font-semibold">Role</th>
              <th className="p-3 font-semibold">POS terminals</th>
              <th className="p-3 font-semibold">Password</th>
              <th className="p-3 font-semibold">Last login</th>
              <th className="p-3 font-semibold text-center">Status</th>
              <th className="p-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 && (
              <tr><td colSpan={7} className="p-8 text-center text-slate-400">No users match your filters.</td></tr>
            )}
            {pg.pageItems.map(u => {
              const st = ROLE_STYLE[u.role];
              const active = u.status === 'Active';
              const isSelf = u.id === currentUserId;
              return (
                <tr key={u.id} className={`bg-gradient-to-r ${active ? 'from-white' : 'from-rose-50'} to-white`}>
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      <div className={`h-9 w-9 rounded-full bg-gradient-to-br ${st.avatar} text-white text-xs font-bold flex items-center justify-center ${active ? '' : 'opacity-50'}`}>{initials(u.name)}</div>
                      <div>
                        <div className="font-semibold text-slate-900">{u.name}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-3">
                    <select
                      value={u.role}
                      onChange={e => onUpdateUser(u.id, { role: e.target.value as OperationalRole })}
                      className={`text-xs font-semibold border rounded-lg px-2 py-1 cursor-pointer focus:outline-none ${st.pill}`}
                    >
                      {ALL_ROLES.map(r => <option key={r}>{r}</option>)}
                    </select>
                  </td>
                  <td className="p-3 text-xs">
                    {needsTerminal(u.role) ? (
                      <div className="flex items-center gap-2">
                        {u.posTerminals?.length
                          ? <span className="text-slate-700">{u.posTerminals.join(', ')}</span>
                          : <span className="font-semibold text-amber-700">None assigned</span>}
                        <button
                          onClick={() => { setAssignUser(u); setAssigned(u.posTerminals || []); setAssignError(''); }}
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          aria-label={`Assign terminals to ${u.name}`}
                        >Assign</button>
                      </div>
                    ) : <span className="text-slate-400">{canAccess(u.role, 'pos') ? 'All' : '-'}</span>}
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm tracking-widest text-slate-600" aria-label="Password hidden">••••••••</span>
                      {resetRequests.some(r => r.userId === u.id) && <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-gold-100 text-brand-900 border border-gold-300">Reset requested</span>}
                      <button
                        onClick={() => { setResetUser(u); setResetPw(''); setResetError(''); }}
                        className="text-[11px] font-semibold flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        title={u.passwordUpdated ? `Last changed ${new Date(u.passwordUpdated).toLocaleString()}` : 'Set a password'}
                        aria-label={`Reset password for ${u.name}`}
                      >
                        <KeyRound className="h-3 w-3" /> Reset
                      </button>
                    </div>
                  </td>
                  <td className="p-3 text-xs text-slate-500">{u.lastLogin}</td>
                  <td className="p-3 text-center">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{u.status}</span>
                  </td>
                  <td className="p-3">
                    <div className="flex justify-end gap-1.5">
                      <button
                        onClick={() => onViewActivity(u.id)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg cursor-pointer border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center gap-1"
                        aria-label={`View activity for ${u.name}`}
                      >
                        <Activity className="h-3 w-3" /> Activity
                        <span className="text-[11px] text-slate-400">({activityFor(audits, u).length})</span>
                      </button>
                      <button
                        onClick={() => onUpdateUser(u.id, { status: active ? 'Suspended' : 'Active' })}
                        disabled={isSelf}
                        title={isSelf ? 'You cannot suspend your own account' : undefined}
                        className={`disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold px-2.5 py-1 rounded-lg cursor-pointer border ${active ? 'border-amber-200 text-amber-700 hover:bg-amber-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'}`}
                      >
                        {active ? 'Suspend' : 'Activate'}
                      </button>
                      <button
                        onClick={() => { if (window.confirm(`Delete ${u.name}? This cannot be undone.`)) onDeleteUser(u.id); }}
                        disabled={isSelf}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        title={isSelf ? 'You cannot delete your own account' : 'Delete user'}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total}
        onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="users" />

      {assignUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label="Assign POS terminals">
          <form
            onSubmit={async e => {
              e.preventDefault();
              setSaving(true);
              const failed = await onUpdateUser(assignUser.id, { posTerminals: assigned });
              setSaving(false);
              if (failed) { setAssignError(failed); return; }
              setAssignUser(null);
            }}
            className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-5 space-y-3"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Assign POS terminals</h3>
                <p className="text-xs text-slate-500">{assignUser.name} · {assignUser.role}</p>
              </div>
              <button type="button" onClick={() => setAssignUser(null)} aria-label="Close" className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <TerminalChoices value={assigned} onChange={setAssigned} />
            {assignError && <p role="alert" className="text-xs text-rose-600">{assignError}</p>}
            <p className="text-[11px] text-slate-400">With nothing ticked, this user cannot sell.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAssignUser(null)} className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="text-sm px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold cursor-pointer">Save terminals</button>
            </div>
          </form>
        </div>
      )}

      {resetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label="Reset password">
          <form
            onSubmit={async e => {
              e.preventDefault();
              const problem = passwordProblem(resetPw);
              if (problem) { setResetError(problem); return; }
              setSaving(true);
              const failed = await onUpdateUser(resetUser.id, { password: resetPw });
              setSaving(false);
              if (failed) { setResetError(failed); return; }
              setResetUser(null);
              setResetPw('');
            }}
            className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-5 space-y-3"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Reset password</h3>
                <p className="text-xs text-slate-500">{resetUser.name} · {resetUser.email}</p>
              </div>
              <button type="button" onClick={() => setResetUser(null)} aria-label="Close" className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <label className="block text-xs font-medium text-slate-500 space-y-1">
              New password
              <input
                type="password"
                autoComplete="new-password"
                autoFocus
                value={resetPw}
                onChange={e => setResetPw(e.target.value)}
                placeholder={`Min ${MIN_PASSWORD_LENGTH} characters`}
                className="w-full text-sm p-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </label>
            {resetError && <p role="alert" className="text-xs text-rose-600">{resetError}</p>}
            <p className="text-[11px] text-slate-400">Passwords are stored hashed, so existing ones cannot be displayed, only replaced.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResetUser(null)} className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="text-sm px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold cursor-pointer">Save password</button>
            </div>
          </form>
        </div>
      )}

      {currentRole === 'Admin' && <ClientComputers />}
    </div>
  );
}
