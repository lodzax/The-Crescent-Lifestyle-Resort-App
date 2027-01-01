import React, { useMemo, useState } from 'react';
import { Search as SearchIcon, X as XIcon } from 'lucide-react';
import { 
  Building2, 
  ChefHat, 
  Coffee, 
  Compass, 
  Calendar, 
  Sparkles, 
  Users, 
  AlertTriangle, 
  DollarSign, 
  Activity, 
  TrendingUp, 
  CheckCircle2, 
  Bell, 
  Database,
  Beef,
  Camera,
  Heart,
  UserCheck,
  Package,
  Clock,
  ArrowRight,
  FileText,
  Check
} from 'lucide-react';
import { GuestBooking, InventoryItem, POSOrder, BillingInvoice, OperationalRole } from '../types';
import ArrivalMap from './ArrivalMap';
import { TERMINALS, localDay, terminalOf } from '../sales';
import { cents } from '../saleMoney';
import { today } from '../quotationMoney';
import { Requisition, canSeeAll, requisitionSummary } from '../requisitions';

interface DashboardProps {
  bookings: GuestBooking[];
  inventory: InventoryItem[];
  orders: POSOrder[];
  invoices: BillingInvoice[];
  role: OperationalRole;
  userId: string;
  requisitions: Requisition[];
  isOffline: boolean;
  onNavigate: (tab: string) => void;
  canNavigate: (tab: string) => boolean;
  onUpdateBookingStatus?: (id: string, status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled') => void;
}

export default function Dashboard({ 
  bookings, 
  inventory, 
  orders, 
  invoices, 
  role, 
  userId,
  requisitions,
  isOffline, 
  onNavigate: navigate,
  canNavigate,
  onUpdateBookingStatus 
}: DashboardProps) {
  // Cards and links to pages the role cannot open stay visible (the numbers are useful) but are not clickable
  const onNavigate = (tab: string) => { if (canNavigate(tab)) navigate(tab); };
  // Roster search & filters
  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [facilityFilter, setFacilityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const deptOptions = useMemo(() => Array.from(new Set(bookings.map(b => b.bookingType))).sort(), [bookings]);
  const facilityOptions = useMemo(
    () => Array.from(new Set(bookings.filter(b => deptFilter === 'All' || b.bookingType === deptFilter).map(b => b.details))).sort(),
    [bookings, deptFilter]
  );
  const statusOptions = ['Confirmed', 'Pending', 'Completed', 'Cancelled'];

  const isFiltering = query.trim() !== '' || deptFilter !== 'All' || facilityFilter !== 'All' || statusFilter !== 'All';
  const filteredRoster = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bookings.filter(b =>
      (deptFilter === 'All' || b.bookingType === deptFilter) &&
      (facilityFilter === 'All' || b.details === facilityFilter) &&
      (statusFilter === 'All' || b.status === statusFilter) &&
      (!q || [b.guestName, b.guestEmail, b.details, b.bookingType, b.id, b.status].some(v => (v || '').toLowerCase().includes(q)))
    );
  }, [bookings, query, deptFilter, facilityFilter, statusFilter]);

  const clearFilters = () => { setQuery(''); setDeptFilter('All'); setFacilityFilter('All'); setStatusFilter('All'); };
  const selectCls = (active: boolean) =>
    `text-sm py-2 px-2.5 rounded-lg border cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-300 ${active ? 'border-indigo-400 bg-indigo-50 text-indigo-700 font-medium' : 'border-slate-200 bg-white text-slate-700'}`;

  // Total sales per POS terminal, net of voids and returns (the orders arrive already netted), in US dollars.
  // Sales charged to rooms and customer accounts count as sales, whether or not they are paid yet.
  const [salesPeriod, setSalesPeriod] = useState<'today' | 'month' | 'all'>('today');
  const showTerminalSales = canNavigate('sales') || canNavigate('zreports');
  const terminalSales = useMemo(() => {
    const day = today();
    const inPeriod = (iso: string) => salesPeriod === 'all' || (salesPeriod === 'today' ? localDay(iso) === day : localDay(iso).slice(0, 7) === day.slice(0, 7));
    return TERMINALS.map(name => {
      const own = orders.filter(o => terminalOf(o) === name && inPeriod(o.timestamp));
      return { name, receipts: own.length, totalUSD: cents(own.reduce((s, o) => s + o.totalPriceUSD, 0)) };
    });
  }, [orders, salesPeriod]);
  const allTerminalsUSD = cents(terminalSales.reduce((s, t) => s + t.totalUSD, 0));

  // Calculations
  const activeBookings = bookings.filter(b => b.status === 'Confirmed' || b.status === 'Pending');
  const pendingNotificationCount = bookings.filter(b => b.status === 'Pending').length;
  
  // High traffic real-time revenue summary
  const totalRevenueUSD = invoices
    .filter(inv => inv.paymentStatus === 'Fully Paid')
    .reduce((sum, inv) => sum + inv.totalUSD, 0);

  // Critical Low Stock Items across departments
  const criticalStockItems = inventory.filter(item => item.stock <= item.minStockLevel);
  
  // Kitchen orders cooking
  const pendingKitchenOrders = orders.filter(ord => ord.status === 'Processing' || ord.status === 'Pending' || ord.status === 'Paused');

  // Booking classifications
  const statsByType = {
    Accommodation: bookings.filter(b => b.bookingType === 'Accommodation').length,
    Conferencing: bookings.filter(b => b.bookingType === 'Conferencing').length,
    Meals: bookings.filter(b => b.bookingType === 'Meals').length,
    Weddings: bookings.filter(b => b.bookingType === 'Weddings').length,
    Parties: bookings.filter(b => b.bookingType === 'Parties').length,
    PhotoShoot: bookings.filter(b => b.bookingType === 'Photo Shoot').length,
  };

  return (
    <div className="space-y-4 font-sans">
      {/* KPI Overview Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Real-time Revenue */}
        <div 
          onClick={() => onNavigate('analytics')}
          className={`${canNavigate('analytics') ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-lg' : 'cursor-default'} bg-gradient-to-br from-indigo-500 to-violet-600 text-white p-5 rounded-2xl shadow-md shadow-slate-300/60 transition-all group`}
          id="kpi-revenue"
        >
          <div className="flex items-center justify-between">
            <div className="p-2 bg-white/20 rounded-xl text-white">
              <DollarSign className="h-4.5 w-4.5" />
            </div>
            <span className="text-[11px] font-semibold text-white bg-white/20 px-2 py-0.5 rounded-lg flex items-center gap-0.5">
              <TrendingUp className="h-2.5 w-2.5" /> LIVE AUDIT OK
            </span>
          </div>
          <div className="mt-2.5">
            <p className="text-[11px] text-white/80">Gross Payout Cleared</p>
            <h3 className="text-xl font-bold text-white mt-0.5 whitespace-nowrap">${totalRevenueUSD.toLocaleString()}</h3>
            <p className="text-white/80 text-xs mt-0.5">Multi-currency synchronized</p>
          </div>
        </div>

        {/* KPI 2: Live Occupancy & Events */}
        <div 
          onClick={() => onNavigate('bookings')}
          className={`${canNavigate('bookings') ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-lg' : 'cursor-default'} bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-5 rounded-2xl shadow-md shadow-slate-300/60 transition-all group`}
          id="kpi-bookings"
        >
          <div className="flex items-center justify-between">
            <div className="p-2 bg-white/20 rounded-xl text-white">
              <Compass className="h-4.5 w-4.5" />
            </div>
            <span className="text-[11px] font-semibold text-white bg-white/20 px-2 py-0.5 rounded-lg">
              {activeBookings.length} Active Slots
            </span>
          </div>
          <div className="mt-2.5">
            <p className="text-[11px] text-white/80">Resort Reservation Registry</p>
            <h3 className="text-xl font-bold text-white mt-0.5 whitespace-nowrap">{bookings.filter(b => b.status === 'Confirmed').length} Confirmed</h3>
            <p className="text-white/80 text-xs mt-0.5">{pendingNotificationCount} awaiting receipt trigger</p>
          </div>
        </div>

        {/* KPI 3: Cooking & Active orders */}
        <div 
          onClick={() => onNavigate('pos')}
          className={`${canNavigate('pos') ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-lg' : 'cursor-default'} bg-gradient-to-br from-amber-400 to-orange-500 text-white p-5 rounded-2xl shadow-md shadow-slate-300/60 transition-all group`}
          id="kpi-pos"
        >
          <div className="flex items-center justify-between">
            <div className="p-2 bg-white/20 rounded-xl text-white">
              <ChefHat className="h-4.5 w-4.5" />
            </div>
            {pendingKitchenOrders.length > 0 ? (
              <span className="text-[11px] font-semibold text-white bg-white/20 px-2 py-0.5 rounded-lg border border-indigo-100">
                {pendingKitchenOrders.length} In Kitchen
              </span>
            ) : (
              <span className="text-[11px] text-white/80 bg-slate-100 px-2 py-0.5 rounded-lg">
                Kitchen Quiet
              </span>
            )}
          </div>
          <div className="mt-2.5">
            <p className="text-[11px] text-white/80">Point-of-Sale Terminals</p>
            <h3 className="text-xl font-bold text-white mt-0.5 whitespace-nowrap">{orders.length} Managed Ticket{orders.length === 1 ? '' : 's'}</h3>
            <p className="text-white/80 text-xs mt-0.5">Café, Butchery & Dining channels</p>
          </div>
        </div>

        {/* KPI 4: Low Stock Warnings */}
        <div 
          onClick={() => onNavigate('inventory')}
          className={`${canNavigate('inventory') ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-lg' : 'cursor-default'} bg-gradient-to-br from-rose-500 to-pink-600 text-white p-5 rounded-2xl shadow-md shadow-slate-300/60 transition-all group`}
          id="kpi-inventory"
        >
          <div className="flex items-center justify-between">
            <div className="p-2 bg-white/20 rounded-xl text-white">
              <AlertTriangle className="h-4.5 w-4.5" />
            </div>
            {criticalStockItems.length > 0 ? (
              <span className="text-[11px] font-bold text-red-650 bg-red-50 px-2 py-0.5 rounded-lg border border-red-100">
                {criticalStockItems.length} Low SKU Levels
              </span>
            ) : (
              <span className="text-[11px] font-semibold text-white bg-white/20 px-2 py-0.5 rounded-lg">
                Stock Safe
              </span>
            )}
          </div>
          <div className="mt-2.5">
            <p className="text-[11px] text-white/80">Resort Supply Status</p>
            <h3 className="text-xl font-bold text-white mt-0.5 whitespace-nowrap">
              {inventory.length} Stock SKU{inventory.length === 1 ? '' : 's'}
            </h3>
            <p className="text-white/80 text-xs mt-0.5">
              {criticalStockItems.length > 0 ? `${criticalStockItems[0].name} crucial...` : 'All items sufficiently stocked'}
            </p>
          </div>
        </div>
      </div>

      {showTerminalSales && (
        <section aria-label="Total sales by POS terminal" className="space-y-2" id="terminal-sales">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Total sales by POS terminal <span className="font-normal text-slate-500">· ${allTerminalsUSD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} in all</span></h3>
            <div role="group" aria-label="Sales period" className="flex gap-1.5">
              {([['today', 'Today'], ['month', 'This month'], ['all', 'All time']] as const).map(([id, text]) => (
                <button key={id} type="button" onClick={() => setSalesPeriod(id)} aria-pressed={salesPeriod === id}
                  className={`text-xs font-bold px-2.5 py-1.5 rounded-lg border cursor-pointer ${salesPeriod === id ? 'bg-brand-800 text-gold-100 border-brand-800' : 'border-slate-200 bg-white hover:bg-slate-100'}`}>{text}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {terminalSales.map(t => (
              <div key={t.name} onClick={() => onNavigate('sales')} data-testid={`terminal-sales-${t.name}`}
                className={`${canNavigate('sales') ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md' : 'cursor-default'} bg-white border border-slate-200/70 border-l-4 ${t.totalUSD > 0 ? 'border-l-emerald-500' : 'border-l-slate-200'} rounded-xl p-3.5 shadow-sm transition-all`}>
                <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><DollarSign className="h-3 w-3" /> {t.name}</p>
                <p className="text-lg font-bold text-slate-900 mt-0.5 whitespace-nowrap">${t.totalUSD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                <p className="text-[11px] text-slate-400">{t.receipts} receipt{t.receipts === 1 ? '' : 's'}</p>
              </div>
            ))}
          </div>
        </section>
      )}


      {canSeeAll(role) && (() => {
        const sum = requisitionSummary(requisitions, { id: userId, role });
        const usd = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const cards: { id: string; title: string; value: string; sub: string; tone: string }[] = [
          { id: 'needs-me', title: 'Needs my action', value: String(sum.needsMe.length), sub: sum.needsMe.length ? 'Open Requisitions to act' : 'Nothing waiting for you', tone: sum.needsMe.length ? 'border-l-amber-500' : 'border-l-slate-200' },
          { id: 'in-approval', title: 'In approval', value: String(sum.inApproval.count), sub: `${usd(sum.inApproval.totalUSD)}${sum.flagged ? ` · ${sum.flagged} flagged` : ''}`, tone: 'border-l-sky-500' },
          { id: 'to-disburse', title: 'Approved, to be paid out', value: String(sum.awaitingDisbursement.count), sub: usd(sum.awaitingDisbursement.totalUSD), tone: 'border-l-emerald-500' },
          { id: 'to-acquit', title: 'Paid out, to be acquitted', value: String(sum.awaitingAcquittal.count), sub: `${usd(sum.awaitingAcquittal.outstandingUSD)} to account for`, tone: 'border-l-teal-500' },
          { id: 'acquitted', title: 'Acquitted', value: String(sum.acquitted.count), sub: `${usd(sum.acquitted.spentUSD)} spent · ${usd(sum.acquitted.returnedUSD)} returned`, tone: 'border-l-slate-700' },
        ];
        const recent = [...requisitions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
        return (
          <section aria-label="Requisitions" className="space-y-2" id="requisitions-summary">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Requisitions</h3>
              {canNavigate('requisitions') && <button type="button" onClick={() => onNavigate('requisitions')} className="text-xs text-indigo-600 hover:text-indigo-700 hover:underline font-semibold cursor-pointer">Open Requisitions →</button>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {cards.map(c => (
                <div key={c.id} data-testid={`requisitions-${c.id}`} onClick={() => onNavigate('requisitions')} className={`${canNavigate('requisitions') ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md' : ''} bg-white border border-slate-200/70 border-l-4 ${c.tone} rounded-xl p-3 shadow-sm transition-all`}>
                  <p className="text-[11px] font-semibold text-slate-500">{c.title}</p>
                  <p className="text-lg font-bold text-slate-900 mt-0.5">{c.value}</p>
                  <p className="text-[11px] text-slate-400">{c.sub}</p>
                </div>
              ))}
            </div>
            {recent.length > 0 && (
              <ul className="bg-white border border-slate-200/70 rounded-xl divide-y divide-slate-100 text-xs" aria-label="Latest requisitions">
                {recent.map(r => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                    <span className="font-mono font-bold text-slate-500">{r.number}</span>
                    <span className="font-semibold text-slate-800 flex-1 min-w-[8rem] truncate">{r.title}</span>
                    <span className="text-slate-500">{r.requestedBy.name}</span>
                    <span className="font-bold text-slate-800">{usd(r.totalUSD)}</span>
                    <span className="font-semibold text-slate-600">{r.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })()}

      {/* Main Grid: Live Events & Urgent Tasks vs Quick Room Occupancy Map */}
      <div className="grid grid-cols-1 gap-4">
        
        {/* Real-time Reservation Queue & Triggers */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/70 shadow-sm shadow-xs space-y-3">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
            <div>
              <h3 className="text-xs font-bold text-slate-800">Reservation outlook roster</h3>
              <p className="text-xs text-slate-400">Live operational details across multiple departments</p>
            </div>
{canNavigate('bookings') && (
            <button 
              onClick={() => onNavigate('bookings')}
              className="text-xs text-indigo-600 hover:text-indigo-700 hover:underline font-semibold"
            >
              Registry →
            </button>
)}
          </div>

          {/* Live search & filters */}
          <div className="flex flex-col lg:flex-row gap-2">
            <div className="relative flex-1">
              <SearchIcon className="absolute left-3 top-2.5 h-4 w-4 text-indigo-400" />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search guest, email, facility, booking ID..."
                className="w-full text-sm pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-gradient-to-r from-indigo-50/60 to-white focus:outline-none focus:ring-2 focus:ring-indigo-300"
              />
              {query && (
                <button onClick={() => setQuery('')} className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer" title="Clear search">
                  <XIcon className="h-4 w-4" />
                </button>
              )}
            </div>
            <select value={deptFilter} onChange={e => { setDeptFilter(e.target.value); setFacilityFilter('All'); }} className={selectCls(deptFilter !== 'All')} title="Booking Department">
              <option value="All">All departments</option>
              {deptOptions.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={facilityFilter} onChange={e => setFacilityFilter(e.target.value)} className={`${selectCls(facilityFilter !== 'All')} lg:max-w-[220px]`} title="Facility / Suite">
              <option value="All">All facilities / suites</option>
              {facilityOptions.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={selectCls(statusFilter !== 'All')} title="Status">
              <option value="All">All statuses</option>
              {statusOptions.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing <strong className="text-slate-800">{isFiltering ? filteredRoster.length : Math.min(5, bookings.length)}</strong> of {bookings.length} bookings
              {!isFiltering && bookings.length > 5 && ' (latest 5, search or filter to see more)'}
            </span>
            {isFiltering && (
              <button onClick={clearFilters} className="text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer">Clear filters</button>
            )}
          </div>

          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs text-slate-405 text-slate-450">
                  <th className="py-1.5 font-bold">Guest</th>
                  <th className="py-1.5 font-bold">Booking Department</th>
                  <th className="py-1.5 font-bold">Facility / Suite</th>
                  <th className="py-1.5 font-bold">Schedule Period</th>
                  <th className="py-1.5 font-bold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {(isFiltering ? filteredRoster : bookings.slice(0, 5)).length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      No bookings match your search or filters.
                    </td>
                  </tr>
                )}
                {(isFiltering ? filteredRoster : bookings.slice(0, 5)).map((booking) => (
                  <tr key={booking.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 font-bold text-slate-900">{booking.guestName}</td>
                    <td className="py-2.5">
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs font-bold ${
                        booking.bookingType === 'Accommodation' ? 'bg-cyan-50 text-cyan-700 border border-cyan-100' :
                        booking.bookingType === 'Weddings' ? 'bg-pink-50 text-pink-700 border border-pink-100' :
                        booking.bookingType === 'Conferencing' ? 'bg-purple-50 text-purple-700 border border-purple-100' :
                        booking.bookingType === 'Photo Shoot' ? 'bg-indigo-50 text-indigo-700 border border-indigo-100' :
                        booking.bookingType === 'Parties' ? 'bg-amber-50 text-amber-700 border border-amber-100' :
                        booking.bookingType === 'Pool' ? 'bg-sky-50 text-sky-700 border border-sky-100' :
                        booking.bookingType === 'Boma' ? 'bg-red-50 text-red-700 border border-red-100' :
                        booking.bookingType === 'Mini Island' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' :
                        booking.bookingType === 'Cafe' ? 'bg-yellow-50 text-yellow-800 border border-yellow-100' :
                        booking.bookingType === 'Restaurant' ? 'bg-rose-50 text-rose-700 border border-rose-100' :
                        'bg-slate-100 text-slate-700'
                      }`}>
                        {booking.bookingType}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-500 text-xs max-w-[160px] truncate" title={booking.details}>{booking.details}</td>
                    <td className="py-2.5 text-slate-400 text-xs">{booking.startDate} • {booking.endDate} </td>
                    <td className="py-2.5 text-right">
                      <span className={`inline-flex items-center text-[11px] px-1.5 py-0.5 rounded-lg font-bold ${
                        booking.status === 'Confirmed' ? 'bg-emerald-50 text-emerald-800 border border-emerald-100' :
                        booking.status === 'Pending' ? 'bg-amber-50 text-amber-805 border border-amber-100' :
                        'bg-slate-100 text-slate-600'
                      }`}>
                        {booking.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>

    </div>
  );
}
