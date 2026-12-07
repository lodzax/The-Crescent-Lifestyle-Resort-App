import React, { useState } from 'react';
import Pagination, { usePagination } from './Pagination';
import { 
  Plus, 
  Calendar, 
  Clock, 
  Phone, 
  DollarSign, 
  Users, 
  CheckCircle2, 
  Smartphone, 
  FolderSync, 
  Briefcase,
  X,
  Search,
  UserCheck
} from 'lucide-react';
import { StaffSchedule, OperationalRole } from '../types';
import { uid } from '../utils';

interface SchedulingProps {
  staff: StaffSchedule[];
  role: OperationalRole;
  isOffline: boolean;
  onAddRoster: (schedule: StaffSchedule) => void;
  onLogHours: (id: string, hours: number) => void;
  onTriggerSyncLogs: () => void;
  onAddMessage: (msg: string) => void;
}

const deptStyle = (d: string) => {
  const k = d.toLowerCase();
  if (k.includes('event')) return { row: 'from-pink-50', edge: 'border-l-pink-400', pill: 'bg-pink-100 text-pink-700 border-pink-200' };
  if (k.includes('reception')) return { row: 'from-blue-50', edge: 'border-l-blue-400', pill: 'bg-blue-100 text-blue-700 border-blue-200' };
  if (k.includes('kitchen')) return { row: 'from-orange-50', edge: 'border-l-orange-400', pill: 'bg-orange-100 text-orange-700 border-orange-200' };
  if (k.includes('market')) return { row: 'from-violet-50', edge: 'border-l-violet-400', pill: 'bg-violet-100 text-violet-700 border-violet-200' };
  if (k.includes('cafe')) return { row: 'from-amber-50', edge: 'border-l-amber-400', pill: 'bg-amber-100 text-amber-700 border-amber-200' };
  if (k.includes('butcher')) return { row: 'from-rose-50', edge: 'border-l-rose-400', pill: 'bg-rose-100 text-rose-700 border-rose-200' };
  return { row: 'from-slate-50', edge: 'border-l-slate-300', pill: 'bg-slate-100 text-slate-600 border-slate-200' };
};

export default function Scheduling({ 
  staff, 
  role, 
  isOffline, 
  onAddRoster, 
  onLogHours, 
  onTriggerSyncLogs, 
  onAddMessage 
}: SchedulingProps) {
  // State
  const [showAddForm, setShowAddForm] = useState(false);
  const [activeSegment, setActiveSegment] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [shiftFilter, setShiftFilter] = useState('All');
  const [syncFilter, setSyncFilter] = useState('All');

  // Form Fields
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('');
  const [dept, setDept] = useState('Kitchen & Restaurant');
  const [shiftType, setShiftType] = useState<'Morning (06:00 - 14:00)' | 'Afternoon (14:00 - 22:00)' | 'Night (22:00 - 06:00)' | 'Off'>('Morning (06:00 - 14:00)');
  const [phone, setPhone] = useState('');
  const [rate, setRate] = useState('');

  // Handle addition
  const handleCreateRoster = (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName || !staffRole || !rate) {
      alert("Please execute all mandatory fields.");
      return;
    }

    const newRoster: StaffSchedule = {
      id: uid('S'),
      staffName,
      role: staffRole,
      department: dept,
      shiftDate: new Date().toISOString().split('T')[0],
      shiftType: shiftType as any,
      phoneNumber: phone || '+1 (555) 999-9999',
      hourlyRateUSD: parseFloat(rate),
      hoursLogged: 8,
      syncStatus: isOffline ? 'PendingOffline' : 'Synced'
    };

    onAddRoster(newRoster);

    if (isOffline) {
      onAddMessage(`Roster logged offline! Queued internally inside browser cache.`);
    } else {
      onAddMessage(`Roster successfully synchronized to global staffing ledger.`);
    }

    // Reset fields
    setStaffName('');
    setStaffRole('');
    setPhone('');
    setRate('');
    setShowAddForm(false);
  };

  const handleLoggedHoursChange = (id: string, hoursValue: string) => {
    const parsed = parseInt(hoursValue);
    if (!isNaN(parsed) && parsed >= 0) {
      onLogHours(id, parsed);
    }
  };

  // Live search & filters (same pattern as the Dashboard roster):
  // Department, Shift (stands in for Facility/Suite) and Sync status
  const departments = Array.from(new Set([
    'Reception', 'Kitchen & Restaurant', 'Events & Weddings', 'Cafe & Lounge', 'The Crescent Butchery',
    ...staff.map(s => s.department)
  ])).sort();
  const shiftOptions = Array.from(new Set(
    staff.filter(s => activeSegment === 'ALL' || s.department === activeSegment).map(s => s.shiftType)
  )).sort();
  const isFiltering = searchTerm.trim() !== '' || activeSegment !== 'ALL' || shiftFilter !== 'All' || syncFilter !== 'All';
  const clearFilters = () => { setSearchTerm(''); setActiveSegment('ALL'); setShiftFilter('All'); setSyncFilter('All'); };
  const selectCls = (active: boolean) =>
    `min-w-0 text-sm py-2 px-2.5 rounded-lg border cursor-pointer focus:outline-none focus:ring-2 focus:ring-violet-300 ${active ? 'border-violet-400 bg-violet-50 text-violet-700 font-medium' : 'border-slate-200 bg-white text-slate-700'}`;

  const filteredStaff = staff.filter(s => {
    const q = searchTerm.trim().toLowerCase();
    return (activeSegment === 'ALL' || s.department === activeSegment) &&
      (shiftFilter === 'All' || s.shiftType === shiftFilter) &&
      (syncFilter === 'All' || s.syncStatus === syncFilter) &&
      (!q || [s.staffName, s.role, s.department, s.shiftType, s.phoneNumber, s.id].some(v => (v || '').toLowerCase().includes(q)));
  });

  const pg = usePagination(filteredStaff, [activeSegment, shiftFilter, syncFilter, searchTerm].join('|'), 'crescent_pagesize_staff');

  // Pending offline sync count
  const pendingOfflineActions = staff.filter(s => s.syncStatus === 'PendingOffline').length;

  return (
    <div className="space-y-4 animate-fade-in">
      
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white">Staff Schedules & Rotations</h2>
          <p className="text-sm text-white/85">Log duties, manage clock-in events and live timesheets</p>
        </div>

        <div className="flex items-center gap-1.5 self-start sm:self-auto">
          {pendingOfflineActions > 0 && !isOffline && (
            <button
              onClick={onTriggerSyncLogs}
              className="flex items-center gap-1 bg-amber-550 text-slate-950 text-[11px] font-bold px-2 py-1 rounded-lg cursor-pointer border border-amber-600/30"
            >
              <FolderSync className="h-3 w-3" />
              Sync {pendingOfflineActions} Offline Roster{pendingOfflineActions > 1 ? 's' : ''} NOW
            </button>
          )}

          {role === 'Admin' || role === 'General Manager' ? (
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="flex items-center gap-1 bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg cursor-pointer border border-slate-950 shadow-xs"
            >
              {showAddForm ? <X className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              {showAddForm ? 'Cancel Row' : 'Log Shift'}
            </button>
          ) : null}
        </div>
      </div>

      {/* New Roster Form */}
      {showAddForm && (
        <form onSubmit={handleCreateRoster} className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-6 animate-fade-in">
          <div className="flex items-center gap-2 pb-3 border-b border-slim border-slate-100 animate-fade-in">
            <Calendar className="h-5 w-5 text-amber-600" />
            <h3 className="text-md font-serif font-bold text-slate-900">Roster Scheduling Form</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Name */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500 block">Staff Legal Name <span className="text-red-500">*</span></label>
              <input 
                type="text" 
                value={staffName} 
                onChange={e => setStaffName(e.target.value)}
                placeholder="e.g. Liam Sterling" 
                className="w-full text-sm px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                required
              />
            </div>

            {/* Role */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500 block">Duty / Desig Role <span className="text-red-500">*</span></label>
              <input 
                type="text" 
                value={staffRole} 
                onChange={e => setStaffRole(e.target.value)}
                placeholder="e.g. Chef de Cuisine" 
                className="w-full text-sm px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                required
              />
            </div>

            {/* Department */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500 block">Operational Wing</label>
              <select 
                value={dept}
                onChange={e => setDept(e.target.value)}
                className="w-full text-sm px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:outline-none"
              >
                <option value="Reception">Reception (Check-Ins)</option>
                <option value="Kitchen & Restaurant">Kitchen & Restaurant (Dining Room)</option>
                <option value="Events & Weddings">Events & Weddings Team</option>
                <option value="Cafe & Lounge">Cafe & Lounge (Brewing)</option>
                <option value="The Crescent Butchery">The Crescent Butchery Retail</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Shift Type */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500 block">Shift Segment</label>
              <select 
                value={shiftType}
                onChange={e => setShiftType(e.target.value as any)}
                className="w-full text-sm px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:outline-none"
              >
                <option value="Morning (06:00 - 14:00)">Morning Segment (06:00 - 14:00)</option>
                <option value="Afternoon (14:00 - 22:00)">Afternoon Segment (14:00 - 22:00)</option>
                <option value="Night (22:00 - 06:00)">Midnight Segment (22:00 - 06:00)</option>
                <option value="Off">Scheduled Vacation / Off</option>
              </select>
            </div>

            {/* Phone */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500 block">Emergency Mobile</label>
              <div className="relative">
                <Phone className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                <input 
                  type="text" 
                  value={phone} 
                  onChange={e => setPhone(e.target.value)}
                  placeholder="+1 (555) 700-1122" 
                  className="w-full text-sm pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                />
              </div>
            </div>

            {/* Hourly Payout Base rate */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500 block">Base Hourly Rate (USD) <span className="text-red-500">*</span></label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                <input 
                  type="number" 
                  step="0.5"
                  value={rate} 
                  onChange={e => setRate(e.target.value)}
                  placeholder="25.00" 
                  className="w-full text-sm pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                  required
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-medium px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50"
            >
              Dismiss
            </button>
            <button
              type="submit"
              className="text-xs font-medium bg-violet-600 border border-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl flex items-center gap-1"
            >
              <UserCheck className="h-4 w-4 text-amber-500" /> Commit Roster Row
            </button>
          </div>
        </form>
      )}

      {/* Live search & filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-sm space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-violet-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search name, duty, department, phone..."
            className="w-full text-sm pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-gradient-to-r from-violet-50/60 to-white focus:outline-none focus:ring-2 focus:ring-violet-300"
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm('')} className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer" title="Clear search">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select value={activeSegment} onChange={e => { setActiveSegment(e.target.value); setShiftFilter('All'); }} className={selectCls(activeSegment !== 'ALL')} title="Department">
            <option value="ALL">All departments</option>
            {departments.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={shiftFilter} onChange={e => setShiftFilter(e.target.value)} className={selectCls(shiftFilter !== 'All')} title="Shift">
            <option value="All">All shifts</option>
            {shiftOptions.map(sh => <option key={sh} value={sh}>{sh}</option>)}
          </select>
          <select value={syncFilter} onChange={e => setSyncFilter(e.target.value)} className={selectCls(syncFilter !== 'All')} title="Sync status">
            <option value="All">All sync states</option>
            <option value="Synced">Synced</option>
            <option value="PendingOffline">Pending offline sync</option>
          </select>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Showing <strong className="text-slate-800">{filteredStaff.length}</strong> of {staff.length} staff</span>
          {isFiltering && (
            <button onClick={clearFilters} className="text-violet-600 hover:text-violet-800 font-semibold cursor-pointer">Clear filters</button>
          )}
        </div>
      </div>

      {/* Live staff spreadsheet grid */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-150 bg-slate-55/70 text-xs text-slate-450">
              <th className="p-4 py-3 font-semibold">Staff Officer</th>
              <th className="p-4 py-3 font-semibold">Wing / Department</th>
              <th className="p-4 py-3 font-semibold">Duty Desig</th>
              <th className="p-4 py-3 font-semibold">Roster Segment</th>
              <th className="p-4 py-3 font-semibold">Mobile Node</th>
              <th className="p-4 py-3 font-semibold text-center">Hrs Registered</th>
              <th className="p-4 py-3 font-semibold text-right text-slate-950">Estimated Pay</th>
              <th className="p-4 py-3 font-semibold text-center">Sync State</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filteredStaff.length === 0 && (
              <tr><td colSpan={8} className="p-10 text-center text-slate-400">No staff match your search or filters.</td></tr>
            )}
            {pg.pageItems.map(st => {
              const totalEstPay = st.hoursLogged * st.hourlyRateUSD;
              const isPending = st.syncStatus === 'PendingOffline';

              return (
                <tr key={st.id} className={`transition-all hover:brightness-95 bg-gradient-to-r ${deptStyle(st.department).row} to-white`}>
                  <td className={`p-4 font-serif text-slate-950 font-bold border-l-4 ${deptStyle(st.department).edge}`}>{st.staffName}</td>
                  <td className="p-4">
                    <span className={`inline-flex text-xs font-semibold border px-2 py-0.5 rounded-lg ${deptStyle(st.department).pill}`}>
                      {st.department}
                    </span>
                  </td>
                  <td className="p-4 text-slate-550 font-medium">{st.role}</td>
                  <td className="p-4">
                    <span className="flex items-center gap-1.5 text-xs text-slate-700">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {st.shiftType}
                    </span>
                  </td>
                  <td className="p-4 text-xs text-slate-400 select-all">{st.phoneNumber}</td>
                  
                  {/* Hours tool increment */}
                  <td className="p-4 text-center">
                    <div className="inline-flex items-center gap-1.5 bg-slate-50/70 py-1 px-2 rounded-lg border border-slate-150">
                      <input 
                        type="number"
                        min="0"
                        max="24"
                        value={st.hoursLogged}
                        onChange={(e) => handleLoggedHoursChange(st.id, e.target.value)}
                        className="w-10 text-center text-xs font-bold bg-transparent focus:outline-none border-b border-transparent focus:border-slate-500"
                        disabled={role !== 'Admin' && role !== 'General Manager'}
                      />
                      <span className="text-xs text-slate-450 font-sans">hrs</span>
                    </div>
                  </td>

                  {/* Wage calculation */}
                  <td className="p-4 text-right font-bold text-slate-900">
                    ${totalEstPay.toFixed(2)}
                    <span className="text-xs font-normal text-slate-400 block">${st.hourlyRateUSD}/hr</span>
                  </td>

                  {/* Sync status identifier */}
                  <td className="p-4 text-center">
                    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-bold justify-center ${
                      isPending 
                        ? 'bg-amber-50 text-amber-700 border border-amber-100' 
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                    }`}>
                      {isPending ? (
                        <>
                          <Smartphone className="h-3 w-3" /> Offline Cached
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Cloud Sync
                        </>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total}
        onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="staff" />

    </div>
  );
}
