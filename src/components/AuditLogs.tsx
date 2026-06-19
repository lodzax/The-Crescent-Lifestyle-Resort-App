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
  FolderOpen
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
  const isAuthorized = role === 'Admin' || role === 'General Manager';

  // Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedRole, setSelectedRole] = useState<string>('ALL');
  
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
        <h3 className="text-base font-bold text-slate-900 uppercase tracking-widest font-mono">Access Restriction</h3>
        <p className="text-xs text-slate-500 font-sans mt-2 max-w-sm">
          Accessing the Crescent Operational Audit Log Ledger requires high-tier **Security Clearance / Management Credentials**.
        </p>
        <p className="text-[10px] text-red-500 font-mono mt-4 bg-red-50 border border-red-100 px-3 py-1 rounded">
          Required Roles: Admin / General Manager. Current Role: {role}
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

  // Extract list of departments and roles for the filter dropdowns dynamically
  const departmentsList = Array.from(new Set(audits.map(log => log.department || 'Unspecified')));
  const rolesList = Array.from(new Set(audits.map(log => log.userRole)));

  // Filter logs based on search term and dropdown selections
  const filteredAudits = audits.filter(log => {
    const matchesSearch = 
      log.userName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.details.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.id.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesDept = selectedDept === 'ALL' || log.department === selectedDept;
    const matchesRole = selectedRole === 'ALL' || log.userRole === selectedRole;

    return matchesSearch && matchesDept && matchesRole;
  });

  return (
    <div className="space-y-4">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
            <Fingerprint className="h-4.5 w-4.5 text-teal-600" /> Executive Security Audit Ledger
          </h2>
          <p className="text-[10px] text-slate-500 font-mono">Immutable operation tracker of personnel alterations, cash adjustments and compliance logs</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowAddModal(true)}
            className="px-2.5 py-1 text-[10px] font-mono font-bold text-white bg-slate-900 hover:bg-slate-800 rounded flex items-center gap-1 transition-all shadow-xs cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Insert Audit Note
          </button>
        </div>
      </div>

      {/* SUMMARY VIEWS SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        
        {/* Department Action Groups */}
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-700 mb-3 flex items-center gap-1.5 font-mono">
              <BookmarkCheck className="h-3.5 w-3.5 text-teal-600" /> Grouped By Department
            </h3>
            
            {deptSummary.length === 0 ? (
              <div className="py-8 text-center text-[11px] text-slate-400 font-mono border border-dashed border-slate-100 rounded">
                No departmental summary records analyzed yet.
              </div>
            ) : (
              <div className="space-y-3.5 max-h-[150px] overflow-y-auto pr-1">
                {deptSummary.map(dept => (
                  <div key={dept.name} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="font-semibold text-slate-800">{dept.name}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-500">({dept.count} logs)</span>
                        <span className="bg-slate-100 text-slate-700 px-1 py-0.2 rounded font-bold">{dept.percentage}%</span>
                      </div>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-1.5">
                      <div 
                        className="bg-teal-600 h-1.5 rounded-full transition-all duration-500" 
                        style={{ width: `${dept.percentage}%` }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-550 font-mono">
            <span>Total Logged Incidents: <strong className="text-slate-900 font-mono">{totalLogs}</strong></span>
            <span className="text-emerald-600 flex items-center gap-0.5">🔒 SECURE ENCRYPTED</span>
          </div>
        </div>

        {/* Daily Activity Volume Bar Chart */}
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-700 mb-3 flex items-center gap-1.5 font-mono">
            <BarChart2 className="h-3.5 w-3.5 text-teal-600" /> Daily Activity Volume
          </h3>
          
          {dailyChartData.length === 0 ? (
            <div className="h-[142px] flex items-center justify-center text-[11px] text-slate-400 font-mono border border-dashed border-slate-100 rounded">
              No daily audit trend points generated.
            </div>
          ) : (
            <div className="h-[142px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyChartData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis 
                    dataKey="formattedDate" 
                    tick={{ fontSize: 9, fontFamily: 'monospace', fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis 
                    tick={{ fontSize: 9, fontFamily: 'monospace', fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      fontSize: '10px', 
                      fontFamily: 'monospace', 
                      backgroundColor: '#1e293b', 
                      color: '#fff', 
                      borderRadius: '4px',
                      border: 'none',
                      padding: '4px 8px'
                    }}
                    labelStyle={{ color: '#94a3b8', fontWeight: 'bold' }}
                    itemStyle={{ color: '#2dd4bf' }}
                    cursor={{ fill: '#f8fafc' }}
                  />
                  <Bar dataKey="volume" fill="#0d9488" radius={[2, 2, 0, 0]} barSize={25} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

      </div>

      {/* FILTER & TRAISE TOOLBAR */}
      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col md:flex-row items-center gap-2">
        {/* Search Input */}
        <div className="relative w-full md:w-72">
          <span className="absolute inset-y-0 left-0 flex items-center pl-2.5">
            <Search className="h-3.5 w-3.5 text-slate-400" />
          </span>
          <input
            type="text"
            placeholder="Search by action, user or details..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full text-xs pl-8 pr-2.5 py-1.5 bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-teal-500 focus:border-teal-500 font-sans"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto md:ml-auto">
          {/* Department Filter */}
          <div className="flex items-center gap-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 font-mono">Dept:</span>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="text-xs p-1 px-1.5 bg-white border border-slate-200 rounded focus:outline-none cursor-pointer font-mono"
            >
              <option value="ALL">All Departments</option>
              {departmentsList.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* Role Filter */}
          <div className="flex items-center gap-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 font-mono">Access:</span>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="text-xs p-1 px-1.5 bg-white border border-slate-200 rounded focus:outline-none cursor-pointer font-mono"
            >
              <option value="ALL">All Clearances</option>
              {rolesList.map(uRole => (
                <option key={uRole} value={uRole}>{uRole}</option>
              ))}
            </select>
          </div>

          {/* Reset Filters */}
          {(searchTerm || selectedDept !== 'ALL' || selectedRole !== 'ALL') && (
            <button
              onClick={() => {
                setSearchTerm('');
                setSelectedDept('ALL');
                setSelectedRole('ALL');
              }}
              className="px-2 py-1 text-[10px] bg-slate-200 hover:bg-slate-300 rounded font-mono font-medium flex items-center gap-1 text-slate-700 cursor-pointer"
            >
              <RefreshCw className="h-2.5 w-2.5" /> Clear
            </button>
          )}
        </div>
      </div>

      {/* MAIN DATA TABLE */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse font-sans">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-mono tracking-wider uppercase font-bold text-slate-600">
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
                  <td colSpan={6} className="p-8 text-center text-[11px] font-mono text-slate-400">
                    <FolderOpen className="h-6 w-6 mx-auto text-slate-300 mb-1.5" />
                    No matching audit trail logs in database index.
                  </td>
                </tr>
              ) : (
                filteredAudits.map(log => {
                  return (
                    <tr key={log.id} className="hover:bg-slate-55/40 hover:bg-slate-50/50 transition-colors">
                      <td className="p-3 pl-4 font-mono text-[10px] font-bold text-teal-700">{log.id}</td>
                      <td className="p-3 font-mono text-[10px] text-slate-500">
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
                          <span className="text-[9px] font-mono font-medium px-1 bg-slate-100 text-slate-550 border border-slate-200/60 rounded uppercase">
                            {log.userRole}
                          </span>
                        </div>
                      </td>
                      <td className="p-3">
                        <span className="font-mono text-[10px] bg-sky-50 text-sky-850 border border-sky-100 px-1.5 py-0.5 rounded">
                          {log.department}
                        </span>
                      </td>
                      <td className="p-3 font-semibold text-slate-900 font-sans">
                        {log.action}
                      </td>
                      <td className="p-3 max-w-xs text-[11px] text-slate-600 font-mono break-words leading-normal">
                        {log.details}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="bg-slate-50 border-t border-slate-100 p-2 px-4 flex items-center justify-between text-[10.5px] font-mono text-slate-520 text-slate-500">
          <span>Displaying {filteredAudits.length} of {audits.length} recorded audit events</span>
          <span className="flex items-center gap-1 text-slate-400">
            <AlertCircle className="h-3 w-3" /> System parameters are logged on an operational epoch.
          </span>
        </div>
      </div>

      {/* CUSTOM INCIDENT LOG FORM MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md rounded-lg border border-slate-200 shadow-xl overflow-hidden animate-in fade-in zoom-in duration-100">
            <div className="bg-slate-900 p-3.5 text-white flex justify-between items-center">
              <div className="flex items-center gap-1.5">
                <Fingerprint className="h-4.5 w-4.5 text-teal-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider font-mono">Insert Custom Security Audit Note</h3>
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
                <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">Action Committed *</label>
                <input
                  type="text"
                  placeholder="e.g. Manual Tax Audit Check"
                  required
                  value={customAction}
                  onChange={(e) => setCustomAction(e.target.value)}
                  className="w-full text-xs p-1.5 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-teal-500 font-sans"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">Operator User</label>
                  <input
                    type="text"
                    disabled
                    value={`${role} Clearance`}
                    className="w-full text-xs p-1.5 border border-slate-100 bg-slate-50 text-slate-400 rounded font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">Department *</label>
                  <select
                    value={customDept}
                    onChange={(e) => setCustomDept(e.target.value)}
                    className="w-full text-xs p-1.5 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-teal-500 font-mono bg-white cursor-pointer"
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
                <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">Audit Details / Verification Notes *</label>
                <textarea
                  placeholder="Insert exact security event description including SKU or Booking codes..."
                  required
                  rows={3}
                  value={customDetails}
                  onChange={(e) => setCustomDetails(e.target.value)}
                  className="w-full text-xs p-1.5 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-teal-500 font-mono"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2 text-xs font-mono font-medium">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded flex items-center gap-1 cursor-pointer"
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
