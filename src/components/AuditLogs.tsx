import Pagination, { usePagination } from './Pagination';
import React, { useState } from 'react';
import { 
  ShieldAlert, 
  CheckCircle2, 
  Search, 
  Filter, 
  RefreshCw, 
  Trash2, 
  Fingerprint, 
  BarChart2, 
  Clock, 
  Plus, 
  FileText,
  BookmarkCheck,
  AlertCircle,
  FolderOpen,
  Download,
  X
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip 
} from 'recharts';
import { AuditLog, OperationalRole } from '../types';
import { exportToCSV } from '../utils';

interface AuditLogsProps {
  audits: AuditLog[];
  role: OperationalRole;
  onAddMessage: (msg: string) => void;
  onAddAudit: (action: string, dept: string, details: string) => void;
}

export default function AuditLogs({ 
  audits, 
  role, 
  onAddMessage, 
  onAddAudit 
}: AuditLogsProps) {
  
  // Security clearance verification
  const isAuthorized = role === 'Admin' || role === 'General Manager' || role === 'Director';

  // Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedRole, setSelectedRole] = useState<string>('ALL');
  const [selectedUser, setSelectedUser] = useState<string>('ALL');
  const [selectedAction, setSelectedAction] = useState<string>('ALL');
  
  // Form state for custom logs
  const [showAddModal, setShowAddModal] = useState(false);
  const [customAction, setCustomAction] = useState('');
  const [customDept, setCustomDept] = useState('System');
  const [customDetails, setCustomDetails] = useState('');

  // Handle custom audit insertion
  const handleCreateAudit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customAction || !customDetails) {
      alert('Please fill out all fields before committing to the security ledger.');
      return;
    }
    
    onAddAudit(customAction, customDept, customDetails);
    onAddMessage(`Security Audit Log entry appended: ${customAction}`);
    
    // Reset states
    setCustomAction('');
    setCustomDetails('');
    setShowAddModal(false);
  };

  if (!isAuthorized) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-4 bg-slate-50 border border-slate-200 rounded-lg shadow-xs text-center max-w-xl mx-auto mt-10">
        <div className="p-3 bg-red-100 rounded-full text-red-650 mb-4">
          <ShieldAlert className="h-10 w-10 text-red-600" />
        </div>
        <h3 className="text-base font-bold text-slate-900">Access Restriction</h3>
        <p className="text-xs text-slate-500 font-sans mt-2 max-w-sm">
          Accessing the Crescent Operational Audit Log Ledger requires high-tier **Security Clearance / Management Credentials**.
        </p>
        <p className="text-xs text-red-500 mt-4 bg-red-50 border border-red-100 px-3 py-1 rounded-lg">
          Required Roles: Admin / General Manager / Director. Current Role: {role}
        </p>
      </div>
    );
  }

  // 1. Group actions by department
  const activityByDept = audits.reduce((acc: { [key: string]: number }, log) => {
    const dept = log.department || 'Unspecified';
    acc[dept] = (acc[dept] || 0) + 1;
    return acc;
  }, {});

  const totalLogs = audits.length;
  const deptSummary = Object.keys(activityByDept).map(dept => ({
    name: dept,
    count: activityByDept[dept],
    percentage: totalLogs > 0 ? Math.round((activityByDept[dept] / totalLogs) * 100) : 0
  })).sort((a, b) => b.count - a.count);

  // 2. Group actions by date for daily activity volume
  const activityByDate = audits.reduce((acc: { [key: string]: number }, log) => {
    const rawDate = log.timestamp ? log.timestamp.slice(0, 10) : new Date().toISOString().slice(0, 10);
    acc[rawDate] = (acc[rawDate] || 0) + 1;
    return acc;
  }, {});

  // Convert to array and sort chronologically
  const dailyChartData = Object.keys(activityByDate)
    .sort()
    .map(date => {
      // Format to reader-friendly format, e.g. "Jun 19"
      let formatted = date;
      try {
        const d = new Date(date);
        formatted = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
      } catch (e) {}
      return {
        date,
        formattedDate: formatted,
        volume: activityByDate[date]
      };
    });

  // Live search & filters (same pattern as the Dashboard roster):
  // Department, Action (stands in for Facility/Suite) and Role clearance (stands in for Status)
  const deptOf = (log: AuditLog) => log.department || 'Unspecified';
  const departmentsList = Array.from(new Set(audits.map(deptOf))).sort();
  const actionsList = Array.from(new Set(
    audits.filter(log => selectedDept === 'ALL' || deptOf(log) === selectedDept).map(log => log.action)
  )).sort();
  const rolesList = Array.from(new Set(audits.map(log => log.userRole))).sort();
  const usersList = Array.from(new Set(audits.map(log => log.userName))).sort();
  const isFiltering = searchTerm.trim() !== '' || selectedDept !== 'ALL' || selectedAction !== 'ALL' || selectedRole !== 'ALL' || selectedUser !== 'ALL';
  const clearFilters = () => { setSearchTerm(''); setSelectedDept('ALL'); setSelectedAction('ALL'); setSelectedRole('ALL'); setSelectedUser('ALL'); };
  const selectCls = (active: boolean) =>
    `min-w-0 text-sm py-2 px-2.5 rounded-lg border cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-300 ${active ? 'border-indigo-400 bg-indigo-50 text-indigo-700 font-medium' : 'border-slate-200 bg-white text-slate-700'}`;

  const filteredAudits = audits.filter(log => {
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch = !q || [log.userName, log.userRole, log.action, deptOf(log), log.details, log.id]
      .some(v => (v || '').toLowerCase().includes(q));
    const matchesDept = selectedDept === 'ALL' || deptOf(log) === selectedDept;
    const matchesAction = selectedAction === 'ALL' || log.action === selectedAction;
    const matchesRole = selectedRole === 'ALL' || log.userRole === selectedRole;
    const matchesUser = selectedUser === 'ALL' || log.userName === selectedUser;
    return matchesSearch && matchesDept && matchesAction && matchesRole && matchesUser;
  });

  // Exports every row matching the current filters (all pages), newest first
  const handleExport = () => {
    if (filteredAudits.length === 0) return;
    const rows = [...filteredAudits].sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
    exportToCSV(
      rows.map(l => ({
        'Log ID': l.id,
        Timestamp: l.timestamp,
        User: l.userName,
        'User ID': l.userId,
        Role: l.userRole,
        Department: l.department,
        Action: l.action,
        Details: l.details,
      })),
      `Crescent_Audit_Logs_${new Date().toISOString().slice(0, 10)}`
    );
    onAddAudit('Export Audit Logs', 'Security Admin', `Exported ${rows.length} audit record${rows.length === 1 ? '' : 's'} to CSV${isFiltering ? ' (filtered view)' : ''}`);
    onAddMessage(`Audit ledger exported: ${rows.length} records.`);
  };

  const pg = usePagination(filteredAudits, [searchTerm, selectedDept, selectedAction, selectedRole, selectedUser].join('|'), 'crescent_pagesize_audit');

  return (
    <div className="space-y-4">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-1.5">
            <Fingerprint className="h-4.5 w-4.5 text-white" /> Executive Security Audit Ledger
          </h2>
          <p className="text-sm text-white/85">Immutable operation tracker of personnel alterations, cash adjustments and compliance logs</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleExport}
            disabled={filteredAudits.length === 0}
            title={filteredAudits.length === 0 ? 'Nothing to export' : `Download ${filteredAudits.length} record${filteredAudits.length === 1 ? '' : 's'} as CSV`}
            className="px-2.5 py-1 text-xs font-bold text-white bg-white/20 hover:bg-white/30 disabled:opacity-40 disabled:cursor-not-allowed border border-white/30 rounded-lg flex items-center gap-1 transition-all shadow-xs cursor-pointer"
          >
            <Download className="h-3 w-3" /> Export CSV ({filteredAudits.length})
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-2.5 py-1 text-xs font-bold text-white bg-white/20 hover:bg-white/30 border border-white/30 rounded-lg flex items-center gap-1 transition-all shadow-xs cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Insert Audit Note
          </button>
        </div>
      </div>

      {/* Live search & filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-sm space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-indigo-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search user, action, department, details, log ID..."
            className="w-full text-sm pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-gradient-to-r from-indigo-50/60 to-white focus:outline-none focus:ring-2 focus:ring-indigo-300"
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm('')} className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer" title="Clear search">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <select value={selectedUser} onChange={(e) => setSelectedUser(e.target.value)} className={selectCls(selectedUser !== 'ALL')} title="User">
            <option value="ALL">All users</option>
            {usersList.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
          <select value={selectedDept} onChange={(e) => { setSelectedDept(e.target.value); setSelectedAction('ALL'); }} className={selectCls(selectedDept !== 'ALL')} title="Department">
            <option value="ALL">All departments</option>
            {departmentsList.map(dept => <option key={dept} value={dept}>{dept}</option>)}
          </select>
          <select value={selectedAction} onChange={(e) => setSelectedAction(e.target.value)} className={selectCls(selectedAction !== 'ALL')} title="Action">
            <option value="ALL">All actions</option>
            {actionsList.map(act => <option key={act} value={act}>{act}</option>)}
          </select>
          <select value={selectedRole} onChange={(e) => setSelectedRole(e.target.value)} className={selectCls(selectedRole !== 'ALL')} title="Role clearance">
            <option value="ALL">All roles</option>
            {rolesList.map(uRole => <option key={uRole} value={uRole}>{uRole}</option>)}
          </select>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Showing <strong className="text-slate-800">{filteredAudits.length}</strong> of {audits.length} audit events</span>
          {isFiltering && (
            <button onClick={clearFilters} className="text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer">Clear filters</button>
          )}
        </div>
      </div>

      {/* MAIN DATA TABLE */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse font-sans">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                <th className="p-3 pl-4">ID</th>
                <th className="p-3">Timestamp / Date</th>
                <th className="p-3">Operator User</th>
                <th className="p-3">Department</th>
                <th className="p-3">Action Committed</th>
                <th className="p-3">Security Detail Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {filteredAudits.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-[11px] text-slate-400">
                    <FolderOpen className="h-6 w-6 mx-auto text-slate-300 mb-1.5" />
                    No matching audit trail logs in database index.
                  </td>
                </tr>
              ) : (
                pg.pageItems.map(log => {
                  return (
                    <tr key={log.id} className="hover:bg-slate-55/40 hover:bg-slate-50/50 transition-colors">
                      <td className="p-3 pl-4 text-xs font-bold text-indigo-700">{log.id}</td>
                      <td className="p-3 text-xs text-slate-500">
                        <div className="flex items-center gap-1">
                          <Clock className="h-2.5 w-2.5 text-slate-400" />
                          <span>
                            {log.timestamp ? new Date(log.timestamp).toLocaleString() : 'N/A'}
                          </span>
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="space-y-0.5">
                          <span className="font-semibold block text-slate-900">{log.userName}</span>
                          <span className="text-[11px] font-medium px-1 bg-slate-100 text-slate-550 border border-slate-200/60 rounded-lg">
                            {log.userRole}
                          </span>
                        </div>
                      </td>
                      <td className="p-3">
                        <span className=" text-xs bg-sky-50 text-sky-850 border border-sky-100 px-1.5 py-0.5 rounded-lg">
                          {log.department}
                        </span>
                      </td>
                      <td className="p-3 font-semibold text-slate-900 font-sans">
                        {log.action}
                      </td>
                      <td className="p-3 max-w-xs text-[11px] text-slate-600 break-words leading-normal">
                        {log.details}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="bg-slate-50 border-t border-slate-100 p-2 px-4 flex items-center justify-between text-[13px] text-slate-520 text-slate-500">
          <span>Displaying {filteredAudits.length} of {audits.length} recorded audit events</span>
          <span className="flex items-center gap-1 text-slate-400">
            <AlertCircle className="h-3 w-3" /> System parameters are logged on an operational epoch.
          </span>
        </div>
      </div>

      <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total}
        onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="audit events" />

      {/* CUSTOM INCIDENT LOG FORM MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md rounded-xl border border-slate-200/70 shadow-sm shadow-xl overflow-hidden animate-in fade-in zoom-in duration-100">
            <div className="bg-indigo-600 p-3.5 text-white flex justify-between items-center">
              <div className="flex items-center gap-1.5">
                <Fingerprint className="h-4.5 w-4.5 text-indigo-400" />
                <h3 className="text-xs font-bold">Insert Custom Security Audit Note</h3>
              </div>
              <button 
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-white transition-colors cursor-pointer text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateAudit} className="p-4 space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 block">Action Committed *</label>
                <input
                  type="text"
                  placeholder="e.g. Manual Tax Audit Check"
                  required
                  value={customAction}
                  onChange={(e) => setCustomAction(e.target.value)}
                  className="w-full text-xs p-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 font-sans"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 block">Operator User</label>
                  <input
                    type="text"
                    disabled
                    value={`${role} Clearance`}
                    className="w-full text-xs p-1.5 border border-slate-100 bg-slate-50 text-slate-400 rounded-lg"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 block">Department *</label>
                  <select
                    value={customDept}
                    onChange={(e) => setCustomDept(e.target.value)}
                    className="w-full text-xs p-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white cursor-pointer"
                  >
                    <option value="Reception">Reception</option>
                    <option value="Finance">Finance</option>
                    <option value="Kitchen & Restaurant">Kitchen & Restaurant</option>
                    <option value="Supply Chain">Supply Chain</option>
                    <option value="System">System</option>
                    <option value="Housekeeping">Housekeeping</option>
                    <option value="Administration">Administration</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 block">Audit Details / Verification Notes *</label>
                <textarea
                  placeholder="Insert exact security event description including SKU or Booking codes..."
                  required
                  rows={3}
                  value={customDetails}
                  onChange={(e) => setCustomDetails(e.target.value)}
                  className="w-full text-xs p-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="h-3 w-3" /> Commit Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
