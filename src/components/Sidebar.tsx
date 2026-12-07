import React from 'react';
import { ChefHat, Calendar, ShoppingBag, Package, Users, Receipt, BarChart3, Fingerprint, LayoutDashboard, UserCheck, UserCog } from 'lucide-react';
import { OperationalRole } from '../types';
import { PAGES } from '../permissions';

interface SidebarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  currentRole: OperationalRole;
}

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard, bookings: Calendar, guestledger: UserCheck, pos: ShoppingBag, kitchen: ChefHat, inventory: Package,
  scheduling: Users, billing: Receipt, analytics: BarChart3, auditlogs: Fingerprint, users: UserCog,
};

// Group the permitted pages in sidebar order
const groups = PAGES.reduce<{ title: string | null; items: { id: string; label: string; icon: React.ComponentType<{ className?: string }>; roles: OperationalRole[] }[] }[]>((acc, p) => {
  let g = acc.find(x => x.title === p.group);
  if (!g) { g = { title: p.group, items: [] }; acc.push(g); }
  g.items.push({ id: p.id, label: p.label, icon: ICONS[p.id], roles: p.roles });
  return acc;
}, []);

export default function Sidebar({ currentTab, onTabChange, currentRole }: SidebarProps) {
  return (
    <aside className="w-full lg:w-60 shrink-0 bg-gradient-to-b from-brand-900 via-brand-900 to-brand-950 text-white flex flex-col lg:min-h-screen">
      <div className="px-4 pt-4 pb-3 border-b border-gold-200/20 flex lg:block items-center justify-between">
        <img src="/crescent_logo.png" alt="The Crescent Lifestyle" className="h-16 lg:h-auto lg:w-full max-w-[200px] mx-auto object-contain" />
        <div className="hidden lg:block text-center text-[11px] tracking-[0.25em] uppercase text-gold-200/70 mt-1">Resort ERP</div>
      </div>

      <nav className="flex lg:flex-col gap-1 lg:gap-0 p-3 overflow-x-auto lg:overflow-visible">
        {groups.map((g, gi) => {
          const items = g.items.filter(i => i.roles.includes(currentRole));
          if (!items.length) return null;
          return (
            <div key={gi} className="flex lg:block gap-1 lg:mb-4">
              {g.title && <div className="hidden lg:block px-3 pb-1 text-xs font-medium text-gold-300/70">{g.title}</div>}
              {items.map(item => {
                const Icon = item.icon;
                const active = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onTabChange(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm whitespace-nowrap cursor-pointer transition-colors ${
                      active ? 'bg-gold-200 text-brand-900 font-semibold shadow-md' : 'text-brand-100 hover:bg-white/10 hover:text-gold-100'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-brand-800' : 'text-gold-300/80'}`} />
                    {item.label}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
