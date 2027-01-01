import React, { useState } from 'react';
import { ChefHat, Calendar, ShoppingBag, Package, Users, Receipt, BarChart3, Fingerprint, LayoutDashboard, UserCheck, UserCog, Settings, PackageCheck, FileText, FileChartColumn, TrendingUp, ArrowLeftRight, ClipboardList, PanelLeftClose, PanelLeftOpen, BookOpen, Wallet, PackageMinus, Truck, BookUser, ClipboardCheck } from 'lucide-react';
import { OperationalRole } from '../types';
import { PAGES } from '../permissions';

interface SidebarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  currentRole: OperationalRole;
}

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard, bookings: Calendar, guestledger: UserCheck, pos: ShoppingBag, kitchen: ChefHat, inventory: Package, receiving: PackageCheck,
  scheduling: Users, billing: Receipt, quotations: FileText, sales: TrendingUp, transactions: ArrowLeftRight, zreports: ClipboardList, analytics: BarChart3, reports: FileChartColumn, auditlogs: Fingerprint, users: UserCog, settings: Settings, training: BookOpen, expenses: Wallet, accounts: BookUser, issuing: PackageMinus, suppliers: Truck, requisitions: ClipboardCheck,
};

// Group the permitted pages in sidebar order
const groups = PAGES.reduce<{ title: string | null; items: { id: string; label: string; icon: React.ComponentType<{ className?: string }>; roles: OperationalRole[] }[] }[]>((acc, p) => {
  let g = acc.find(x => x.title === p.group);
  if (!g) { g = { title: p.group, items: [] }; acc.push(g); }
  g.items.push({ id: p.id, label: p.label, icon: ICONS[p.id], roles: p.roles });
  return acc;
}, []);

const COLLAPSE_KEY = 'crescent_sidebar_collapsed';

export default function Sidebar({ currentTab, onTabChange, currentRole }: SidebarProps) {
  // Remembered on each computer. On wide screens the menu shrinks to icons; on narrow screens it hides.
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { return false; }
  });
  const toggle = () => {
    setCollapsed(!collapsed);
    try { localStorage.setItem(COLLAPSE_KEY, collapsed ? '0' : '1'); } catch { /* storage unavailable */ }
  };
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside className={`w-full ${collapsed ? 'lg:w-16' : 'lg:w-60'} shrink-0 bg-gradient-to-b from-brand-900 via-brand-900 to-brand-950 text-white flex flex-col lg:sticky lg:top-0 lg:self-start lg:h-screen transition-[width]`}>
      <div className={`${collapsed ? 'lg:px-2' : 'px-4'} max-lg:px-4 pt-4 pb-3 border-b border-gold-200/20 flex lg:block items-center justify-between gap-3`}>
        <img src="/crescent_logo.png" alt="The Crescent Lifestyle" className={`h-16 lg:h-auto lg:w-full max-w-[200px] lg:mx-auto object-contain ${collapsed ? 'max-lg:h-10' : ''}`} />
        {!collapsed && <div className="hidden lg:block text-center text-[11px] tracking-[0.25em] uppercase text-gold-200/70 mt-1">Resort ERP</div>}
        <button
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
          title={collapsed ? 'Expand menu' : 'Collapse menu'}
          className={`shrink-0 p-2 rounded-md text-gold-200/80 hover:bg-white/10 hover:text-gold-100 cursor-pointer lg:mt-2 lg:flex ${collapsed ? 'lg:mx-auto' : 'lg:ml-auto'}`}
        >
          <ToggleIcon className="h-4 w-4" />
        </button>
      </div>

      <nav className={`${collapsed ? 'hidden lg:flex lg:px-2' : 'flex'} lg:flex-col lg:flex-1 lg:min-h-0 gap-1 lg:gap-0 p-3 overflow-x-auto lg:overflow-y-auto lg:overflow-x-hidden`}>
        {groups.map((g, gi) => {
          const items = g.items.filter(i => i.roles.includes(currentRole));
          if (!items.length) return null;
          return (
            <div key={gi} className="flex lg:block gap-1 lg:mb-4">
              {g.title && (collapsed
                ? <div className="hidden lg:block border-t border-gold-200/20 mx-2 mb-2" />
                : <div className="hidden lg:block px-3 pb-1 text-xs font-medium text-gold-300/70">{g.title}</div>)}
              {items.map(item => {
                const Icon = item.icon;
                const active = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onTabChange(item.id)}
                    title={collapsed ? item.label : undefined}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 ${collapsed ? 'lg:justify-center lg:px-0' : ''} px-3 py-2 rounded-md text-sm whitespace-nowrap cursor-pointer transition-colors ${
                      active ? 'bg-gold-200 text-brand-900 font-semibold shadow-md' : 'text-brand-100 hover:bg-white/10 hover:text-gold-100'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-brand-800' : 'text-gold-300/80'}`} />
                    {!collapsed && item.label}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className={`${collapsed ? 'hidden lg:block' : ''} px-3 py-2 border-t border-gold-200/20 text-center text-[11px] text-gold-200/60`} title={`The Crescent Lifestyle version ${__APP_VERSION__}`}>
        {collapsed ? `v${__APP_VERSION__}` : `Version ${__APP_VERSION__}`}
      </div>
    </aside>
  );
}
