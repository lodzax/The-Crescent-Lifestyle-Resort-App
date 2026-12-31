import React, { useEffect, useState } from 'react';
import { ChefHat, Clock, Play, Pause, CheckCircle2, PackageCheck, RotateCcw, Lock, StickyNote } from 'lucide-react';
import { InventoryItem, OperationalRole, OrderStatus, POSOrder, StaffSchedule, StockCount } from '../types';
import DailyStockCount from './DailyStockCount';

interface KitchenProps {
  orders: POSOrder[];
  staff: StaffSchedule[];
  role: OperationalRole;
  onUpdateStatus: (orderId: string, status: OrderStatus) => void;
  inventory: InventoryItem[];
  stockCounts: StockCount[];
  onStockCount: (count: StockCount, adjust: boolean) => void;
}

// Statuses the kitchen board shows, in workflow order
export const KITCHEN_COLUMNS: OrderStatus[] = ['Pending', 'Processing', 'Ready for Collection', 'Paused'];

// What the kitchen may do next from each status
const ACTIONS: Record<string, { to: OrderStatus; label: string; icon: React.ReactNode; tone: string }[]> = {
  Pending: [
    { to: 'Processing', label: 'Start preparing', icon: <Play className="h-3.5 w-3.5" />, tone: 'bg-brand-800 hover:bg-brand-900 text-gold-100' },
    { to: 'Paused', label: 'Pause', icon: <Pause className="h-3.5 w-3.5" />, tone: 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200' },
  ],
  Processing: [
    { to: 'Ready for Collection', label: 'Ready for collection', icon: <CheckCircle2 className="h-3.5 w-3.5" />, tone: 'bg-emerald-600 hover:bg-emerald-700 text-white' },
    { to: 'Paused', label: 'Pause', icon: <Pause className="h-3.5 w-3.5" />, tone: 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200' },
  ],
  'Ready for Collection': [
    { to: 'Completed', label: 'Mark collected', icon: <PackageCheck className="h-3.5 w-3.5" />, tone: 'bg-brand-800 hover:bg-brand-900 text-gold-100' },
    { to: 'Processing', label: 'Send back', icon: <RotateCcw className="h-3.5 w-3.5" />, tone: 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200' },
  ],
  Paused: [
    { to: 'Processing', label: 'Resume', icon: <Play className="h-3.5 w-3.5" />, tone: 'bg-brand-800 hover:bg-brand-900 text-gold-100' },
  ],
};

const COLUMN_STYLE: Record<string, { head: string; badge: string; border: string }> = {
  Pending: { head: 'text-slate-800', badge: 'bg-slate-100 text-slate-700', border: 'border-t-slate-400' },
  Processing: { head: 'text-brand-800', badge: 'bg-gold-100 text-brand-900', border: 'border-t-gold-400' },
  'Ready for Collection': { head: 'text-emerald-700', badge: 'bg-emerald-100 text-emerald-800', border: 'border-t-emerald-500' },
  Paused: { head: 'text-amber-700', badge: 'bg-amber-100 text-amber-800', border: 'border-t-amber-500' },
};

const minutesSince = (iso: string, now: number) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
const formatAge = (m: number) => (m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min ago` : `${Math.floor(m / 1440)} d ago`);

export default function Kitchen({ orders, staff, role, onUpdateStatus, inventory, stockCounts, onStockCount }: KitchenProps) {
  const canManage = role === 'Chef/Kitchen'; // kitchen staff own order status; other roles can only watch
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Orders rung on the Restaurant terminal, oldest first so the longest-waiting order is on top
  const diningOrders = orders
    .filter(o => o.department === 'Restaurant' && KITCHEN_COLUMNS.includes(o.status))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const waiterName = (id: string) => staff.find(s => s.id === id)?.staffName || id;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2"><ChefHat className="h-5 w-5" /> Kitchen</h2>
          <p className="text-sm text-white/85">Orders placed on the Restaurant terminal. Kitchen staff set each order's status.</p>
        </div>
        {!canManage && (
          <span className="self-start sm:self-auto text-[11px] font-bold bg-white/20 border border-white/30 px-2 py-1 rounded-lg flex items-center gap-1">
            <Lock className="h-3 w-3" /> View only. Only kitchen staff can change order status.
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-start">
        {KITCHEN_COLUMNS.map(status => {
          const col = diningOrders.filter(o => o.status === status);
          const style = COLUMN_STYLE[status];
          return (
            <section key={status} aria-label={`${status} orders`} className={`bg-white rounded-xl border border-slate-200/70 border-t-4 ${style.border} shadow-sm p-3 space-y-3`}>
              <h3 className={`text-sm font-bold flex items-center justify-between ${style.head}`}>
                {status}
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${style.badge}`}>{col.length}</span>
              </h3>

              {col.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">No {status.toLowerCase()} orders</p>
              )}

              {col.map(o => {
                const mins = minutesSince(o.timestamp, now);
                const late = (status === 'Pending' || status === 'Processing') && mins >= 20;
                return (
                  <article key={o.id} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2" data-order={o.orderNumber}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-900">{o.orderNumber}</div>
                        <div className="text-[11px] text-slate-500">{o.tableOrRoom || 'No table'} · Waiter: {waiterName(o.waiterId)}</div>
                      </div>
                      <span className={`text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap ${late ? 'text-red-600' : 'text-slate-500'}`} title={new Date(o.timestamp).toLocaleString()}>
                        <Clock className="h-3 w-3" /> {formatAge(mins)}
                      </span>
                    </div>

                    <ul className="space-y-1">
                      {o.items.map((it, i) => (
                        <li key={i} className="text-xs text-slate-800">
                          <span className="font-bold">{it.quantity} ×</span> {it.posItem.name}
                          {it.notes && (
                            <span className="mt-0.5 flex items-start gap-1 text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded px-1.5 py-0.5">
                              <StickyNote className="h-3 w-3 mt-px shrink-0" /> {it.notes}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>

                    {o.statusUpdatedAt && o.statusUpdatedBy && (
                      <div className="text-[11px] text-slate-400">{status} since {new Date(o.statusUpdatedAt).toLocaleTimeString()} · {o.statusUpdatedBy}</div>
                    )}

                    {canManage && (
                      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200">
                        {ACTIONS[status].map(a => (
                          <button
                            key={a.to}
                            onClick={() => onUpdateStatus(o.id, a.to)}
                            className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer ${a.tone}`}
                          >
                            {a.icon} {a.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>

      <DailyStockCount location="Kitchen" inventory={inventory} counts={stockCounts} role={role} onSubmit={onStockCount} />
    </div>
  );
}
