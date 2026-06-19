import React from 'react';
import { 
  Building2, 
  Map, 
  Compass, 
  Calendar, 
  ShoppingBag, 
  Package, 
  Users, 
  Receipt, 
  BarChart3, 
  Fingerprint, 
  Network,
  CloudLightning,
  UserCheck,
  PowerOff,
  Sparkles
} from 'lucide-react';
import { OperationalRole } from '../types';

interface SidebarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  currentRole: OperationalRole;
  onRoleChange: (role: OperationalRole) => void;
  isOffline: boolean;
  onOfflineToggle: () => void;
  onToggleSettings?: () => void;
}

export default function Sidebar({ 
  currentTab, 
  onTabChange, 
  currentRole, 
  onRoleChange, 
  isOffline, 
  onOfflineToggle,
  onToggleSettings
}: SidebarProps) {
  
  // Custom navigation items with relevant access rules
  const menuItems = [
    { id: 'dashboard', label: 'Crescent Cockpit', icon: <Compass className="h-4 w-4" />, roles: ['Admin', 'General Manager', 'Receptionist', 'Chef/Kitchen', 'Business Manager', 'Butler/Events', 'Butcher/Cafe', 'Finance'] },
    { id: 'bookings', label: 'Bookings Registry', icon: <Calendar className="h-4 w-4" />, roles: ['Admin', 'General Manager', 'Receptionist', 'Butler/Events'] },
    { id: 'guestledger', label: 'Guest Ledger Folios', icon: <UserCheck className="h-4 w-4" />, roles: ['Admin', 'General Manager', 'Receptionist', 'Finance'] },
    { id: 'pos', label: 'Point-of-Sale', icon: <ShoppingBag className="h-4 w-4" />, roles: ['Admin', 'Chef/Kitchen', 'Butler/Events', 'Butcher/Cafe', 'General Manager', 'Receptionist', 'Finance'] },
    { id: 'inventory', label: 'Supply Chain SKU', icon: <Package className="h-4 w-4" />, roles: ['Admin', 'General Manager', 'Chef/Kitchen', 'Butcher/Cafe', 'Finance'] },
    { id: 'scheduling', label: 'Staff Roster Logs', icon: <Users className="h-4 w-4" />, roles: ['Admin', 'General Manager', 'Receptionist', 'Finance'] },
    { id: 'billing', label: 'Consolidated Desk', icon: <Receipt className="h-4 w-4" />, roles: ['Admin', 'General Manager', 'Receptionist', 'Finance'] },
    { id: 'analytics', label: 'Executive Metrics', icon: <BarChart3 className="h-4 w-4" />, roles: ['Admin', 'General Manager', 'Finance'] },
    { id: 'auditlogs', label: 'Executive Audits', icon: <Fingerprint className="h-4 w-4" />, roles: ['Admin', 'General Manager'] },
  ];

  const rolesList: OperationalRole[] = [
    'Admin',
    'General Manager',
    'Receptionist',
    'Chef/Kitchen',
    'Butler/Events',
    'Butcher/Cafe',
    'Finance'
  ];

  return (
    <aside className="w-full lg:w-56 bg-slate-900 text-slate-300 flex flex-col justify-between p-4 border-r border-slate-800 lg:min-h-screen">
      
      <div className="space-y-6">
        
        {/* Brand header */}
        <div className="space-y-0.5 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-1.5">
            <Building2 className="h-5 w-5 text-teal-400" />
            <h1 className="text-md font-bold tracking-wider text-teal-400 uppercase leading-none">The Crescent</h1>
          </div>
          <span className="text-[10px] tracking-widest uppercase font-semibold text-slate-550 block text-slate-500">
            LIFESTYLE RESORT ERP
          </span>
        </div>

        {/* Operational Security Module Panel */}
        <div className="bg-slate-950/40 p-2.5 rounded border border-slate-800/80 space-y-2">
          <div className="flex items-center gap-1.5 text-slate-400">
            <Fingerprint className="h-3.5 w-3.5 text-teal-400" />
            <span className="text-[9px] font-mono tracking-wider font-bold uppercase text-slate-400">Security Clearance</span>
          </div>

          <div className="space-y-1">
            <select
              value={currentRole}
              onChange={(e) => onRoleChange(e.target.value as OperationalRole)}
              className="w-full text-xs p-1 px-1.5 text-white bg-slate-800 border border-slate-700/60 rounded focus:outline-none cursor-pointer"
            >
              {rolesList.map(r => (
                <option key={r} value={r}>{r} Clearance</option>
              ))}
            </select>
          </div>
        </div>

        {/* Main tabs list */}
        <nav className="space-y-0.5">
          <div className="text-[9px] text-slate-500 font-mono tracking-widest uppercase pb-1.5">Main Operations</div>
          
          {menuItems.map(item => {
            const hasAccess = item.roles.includes(currentRole);
            const isActive = currentTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => {
                  if (hasAccess) {
                    onTabChange(item.id);
                  } else {
                    alert(`Unauthorised action: Accessing ${item.label} requires ${item.roles.join('/')} security clearance.`);
                  }
                }}
                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-sm text-xs font-mono font-medium relative transition-colors ${
                  !hasAccess 
                    ? 'opacity-35 cursor-not-allowed' 
                    : isActive 
                      ? 'bg-teal-600/10 text-teal-400 border-r-2 border-teal-400' 
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className={isActive ? 'text-teal-400' : 'text-slate-500'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </div>
                {!hasAccess && (
                  <span className="text-[8px] font-bold bg-slate-800 border border-slate-705 text-slate-500 px-1 rounded uppercase">Lock</span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer System Toggle Indicators */}
      <div className="space-y-3 pt-4 border-t border-slate-800 mt-4">
        
        {/* Offline companion mode toggler */}
        <button 
          onClick={onOfflineToggle}
          className={`w-full p-2 rounded border flex items-center justify-between transition-all cursor-pointer ${
            isOffline 
              ? 'bg-teal-600/10 text-teal-400 border-teal-500/20' 
              : 'bg-slate-800/80 text-slate-300 border-slate-800 hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-2 text-left">
            <CloudLightning className={`h-4 w-4 ${isOffline ? 'animate-bounce text-teal-400' : 'text-slate-400'}`} />
            <div className="space-y-0.5">
              <span className="text-[10px] font-mono font-bold block uppercase tracking-wider">Offline Sync</span>
              <span className="text-[9px] text-slate-500 block font-sans">Simulate Offline State</span>
            </div>
          </div>
          <span className={`h-2 w-2 rounded-full ${isOffline ? 'bg-teal-400 animate-pulse' : 'bg-slate-700'}`}></span>
        </button>

        {/* User Accessibility Toggle Option */}
        {onToggleSettings && (
          <button 
            type="button"
            onClick={onToggleSettings}
            className="w-full p-2 rounded border bg-slate-800/80 text-slate-300 border-slate-800 hover:bg-slate-800 flex items-center justify-between transition-all cursor-pointer"
          >
            <div className="flex items-center gap-2 text-left">
              <Sparkles className="h-4 w-4 text-teal-400 font-medium" />
              <div className="space-y-0.5">
                <span className="text-[10px] font-mono font-bold block uppercase tracking-wider">UI Preferences</span>
                <span className="text-[9px] text-slate-500 block font-sans">Themes & Density Toggle</span>
              </div>
            </div>
            <span className="text-[9px] font-mono px-1.5 py-0.5 bg-slate-900 border border-slate-700/60 rounded text-teal-400 font-bold uppercase tracking-wide">Select</span>
          </button>
        )}

        {/* Corporate Status Line */}
        <div className="text-[9px] text-slate-500 font-mono space-y-1">
          <div className="flex justify-between items-center">
            <span>RESORT NETWORK</span>
            <span className={isOffline ? 'text-amber-500 animate-pulse' : 'text-teal-400'}>
              ● {isOffline ? 'OFFLINE_LOCAL' : 'SECURE_CLOUD'}
            </span>
          </div>
          <div className="text-[8px] text-slate-600 select-none text-center pt-1 border-t border-slate-800/40">The Crescent Lifestyle Resort © 2026</div>
        </div>

      </div>

    </aside>
  );
}
