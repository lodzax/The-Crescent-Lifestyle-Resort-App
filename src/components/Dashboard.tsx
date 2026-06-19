import React from 'react';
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

interface DashboardProps {
  bookings: GuestBooking[];
  inventory: InventoryItem[];
  orders: POSOrder[];
  invoices: BillingInvoice[];
  role: OperationalRole;
  isOffline: boolean;
  onNavigate: (tab: string) => void;
  onUpdateBookingStatus?: (id: string, status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled') => void;
}

export default function Dashboard({ 
  bookings, 
  inventory, 
  orders, 
  invoices, 
  role, 
  isOffline, 
  onNavigate,
  onUpdateBookingStatus 
}: DashboardProps) {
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
  const pendingKitchenOrders = orders.filter(ord => ord.status === 'Cooking' || ord.status === 'Pending');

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
      {/* Header Grid */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight uppercase">The Crescent Cockpit</h1>
          <p className="text-slate-500 text-[11px] mt-0.5">
            Real-time operations matrix & live department feeds • Logged as <span className="text-teal-600 font-semibold">{role}</span>
          </p>
        </div>
        {isOffline && (
          <div className="flex items-center gap-1.5 bg-teal-500/10 text-teal-700 text-[10px] px-2 py-1 rounded border border-teal-500/20 font-mono self-start md:self-auto animate-pulse">
            <Activity className="h-3 w-3" />
            OFFLINE SYNC ENHANCED • CACHED
          </div>
        )}
      </div>

      {/* KPI Overview Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Real-time Revenue */}
        <div 
          onClick={() => onNavigate('analytics')}
          className="bg-white p-3.5 rounded border border-slate-200 shadow-xs hover:border-teal-500/30 hover:shadow-sm transition-all duration-250 cursor-pointer group"
          id="kpi-revenue"
        >
          <div className="flex items-center justify-between">
            <div className="p-1.5 bg-slate-50 rounded text-slate-700 group-hover:bg-teal-500/5 group-hover:text-teal-600 transition-colors">
              <DollarSign className="h-4.5 w-4.5" />
            </div>
            <span className="text-[9px] font-mono font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded flex items-center gap-0.5">
              <TrendingUp className="h-2.5 w-2.5" /> LIVE AUDIT OK
            </span>
          </div>
          <div className="mt-2.5">
            <p className="text-[9px] font-mono tracking-wider text-slate-400 uppercase">Gross Payout Cleared</p>
            <h3 className="text-lg font-bold text-slate-900 mt-0.5">${totalRevenueUSD.toLocaleString()}</h3>
            <p className="text-slate-400 text-[10px] mt-0.5">Multi-currency synchronized</p>
          </div>
        </div>

        {/* KPI 2: Live Occupancy & Events */}
        <div 
          onClick={() => onNavigate('bookings')}
          className="bg-white p-3.5 rounded border border-slate-200 shadow-xs hover:border-teal-500/30 hover:shadow-sm transition-all duration-250 cursor-pointer group"
          id="kpi-bookings"
        >
          <div className="flex items-center justify-between">
            <div className="p-1.5 bg-slate-50 rounded text-slate-700 group-hover:bg-teal-500/5 group-hover:text-teal-600 transition-colors">
              <Compass className="h-4.5 w-4.5" />
            </div>
            <span className="text-[9px] font-mono font-bold text-teal-600 bg-teal-50 px-2 py-0.5 rounded">
              {activeBookings.length} Active Slots
            </span>
          </div>
          <div className="mt-2.5">
            <p className="text-[9px] font-mono tracking-wider text-slate-400 uppercase">Resort Reservation Registry</p>
            <h3 className="text-lg font-bold text-slate-900 mt-0.5">{bookings.filter(b => b.status === 'Confirmed').length} Confirmed</h3>
            <p className="text-slate-400 text-[10px] mt-0.5">{pendingNotificationCount} awaiting receipt trigger</p>
          </div>
        </div>

        {/* KPI 3: Cooking & Active orders */}
        <div 
          onClick={() => onNavigate('pos')}
          className="bg-white p-3.5 rounded border border-slate-200 shadow-xs hover:border-teal-500/30 hover:shadow-sm transition-all duration-250 cursor-pointer group"
          id="kpi-pos"
        >
          <div className="flex items-center justify-between">
            <div className="p-1.5 bg-slate-50 rounded text-slate-700 group-hover:bg-teal-500/5 group-hover:text-teal-600 transition-colors">
              <ChefHat className="h-4.5 w-4.5" />
            </div>
            {pendingKitchenOrders.length > 0 ? (
              <span className="text-[9px] font-mono font-bold text-teal-600 bg-teal-50 px-2 py-0.5 rounded animate-pulse border border-teal-100">
                {pendingKitchenOrders.length} In Kitchen
              </span>
            ) : (
              <span className="text-[9px] font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                Kitchen Quiet
              </span>
            )}
          </div>
          <div className="mt-2.5">
            <p className="text-[9px] font-mono tracking-wider text-slate-400 uppercase">Point-of-Sale Terminals</p>
            <h3 className="text-lg font-bold text-slate-900 mt-0.5">{orders.length} Managed Ticket{orders.length === 1 ? '' : 's'}</h3>
            <p className="text-slate-400 text-[10px] mt-0.5">Café, Butchery & Dining channels</p>
          </div>
        </div>

        {/* KPI 4: Low Stock Warnings */}
        <div 
          onClick={() => onNavigate('inventory')}
          className="bg-white p-3.5 rounded border border-slate-200 shadow-xs hover:border-teal-500/30 hover:shadow-sm transition-all duration-250 cursor-pointer group"
          id="kpi-inventory"
        >
          <div className="flex items-center justify-between">
            <div className="p-1.5 bg-slate-50 rounded text-slate-700 group-hover:bg-red-500/5 group-hover:text-red-500 transition-colors">
              <AlertTriangle className="h-4.5 w-4.5" />
            </div>
            {criticalStockItems.length > 0 ? (
              <span className="text-[9px] font-mono font-bold text-red-650 bg-red-50 px-2 py-0.5 rounded border border-red-100">
                {criticalStockItems.length} Low SKU Levels
              </span>
            ) : (
              <span className="text-[9px] font-mono font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
                Stock Safe
              </span>
            )}
          </div>
          <div className="mt-2.5">
            <p className="text-[9px] font-mono tracking-wider text-slate-400 uppercase">Resort Supply Status</p>
            <h3 className="text-lg font-bold text-slate-900 mt-0.5">
              {inventory.length} Stock SKU{inventory.length === 1 ? '' : 's'}
            </h3>
            <p className="text-slate-400 text-[10px] mt-0.5">
              {criticalStockItems.length > 0 ? `${criticalStockItems[0].name} crucial...` : 'All items sufficiently stocked'}
            </p>
          </div>
        </div>
      </div>

      {/* ⚡ Dynamic Role-Specific Intelligence Center */}
      {(() => {
        const rLower = role.toLowerCase();
        const isReception = rLower.includes('reception');
        const isKitchen = rLower.includes('kitchen') || rLower.includes('chef');
        const isFinance = rLower.includes('finance');
        const isEvents = rLower.includes('events') || rLower.includes('butler');
        const isCafe = rLower.includes('cafe') || rLower.includes('butcher');
        const isAdminOrGM = rLower.includes('admin') || rLower.includes('manager') || rLower.includes('general');

        return (
          <div className="bg-slate-50 rounded-xl border border-slate-250 p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <span className="flex h-2 w-2 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-teal-500"></span>
                </span>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5 font-mono">
                  Role Intelligence Console • <span className="text-teal-650 bg-teal-50 px-2 py-0.5 rounded border border-teal-200/50">{role} KPIs & Actions</span>
                </h2>
              </div>
              <span className="text-[9.5px] font-mono text-slate-500">
                Live contextual feed synced to local station
              </span>
            </div>

            {/* Content Switcher based on currentRole */}
            
            {/* 🏠 RECEPTION CONSOLE */}
            {isReception && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Expected Arrivals</span>
                    <span className="text-base font-bold text-slate-850 block mt-1 font-mono">
                      {bookings.filter(b => b.status === 'Pending' && b.bookingType === 'Accommodation').length} Pending
                    </span>
                    <span className="text-[9.5px] text-slate-500">Awaiting check-in checkouts</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">In-house Residents</span>
                    <span className="text-base font-bold text-teal-650 block mt-1 font-mono">
                      {bookings.filter(b => b.status === 'Confirmed' && b.bookingType === 'Accommodation').length} Rooms
                    </span>
                    <span className="text-[9.5px] text-slate-500 font-mono">Active checked-in suites</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Outstanding Rates Due</span>
                    <span className="text-base font-bold text-rose-600 block mt-1 font-mono">
                      ${bookings
                        .filter(b => b.bookingType === 'Accommodation' && b.paidStatus !== 'Paid')
                        .reduce((acc, curr) => acc + (curr.totalPriceUSD - (curr.payoutAmount || 0)), 0)
                        .toLocaleString()}
                    </span>
                    <span className="text-[9.5px] text-slate-500">Unsettled accommodation ledger</span>
                  </div>
                </div>

                {/* 🗺️ INTERACTIVE ARRIVAL MAP */}
                <ArrivalMap 
                  bookings={bookings} 
                  onUpdateBookingStatus={onUpdateBookingStatus} 
                />

                <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-xxs">
                  <div className="flex justify-between items-center mb-2.5">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1">
                      <UserCheck className="h-3.5 w-3.5 text-teal-500" /> Upcoming Arrivals & Pending Check-ins
                    </h3>
                    <button 
                      onClick={() => onNavigate('bookings')} 
                      className="text-[9.5px] text-teal-600 hover:text-teal-700 hover:underline font-mono"
                    >
                      All Bookings →
                    </button>
                  </div>

                  {bookings.filter(b => b.status === 'Pending' && b.bookingType === 'Accommodation').length === 0 ? (
                    <div className="p-4 text-center border rounded border-dashed border-slate-200 text-slate-400 text-[10.5px]">
                      <CheckCircle2 className="h-5 w-5 text-emerald-500 mx-auto mb-1" />
                      All upcoming guest check-ins have been checked in and confirmed.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-[9px] font-mono text-slate-400 uppercase">
                            <th className="py-1">Guest</th>
                            <th className="py-1">Suite Assigned</th>
                            <th className="py-1">Stay Period</th>
                            <th className="py-1 text-right">Remaining Balance</th>
                            <th className="py-1 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-sans">
                          {bookings
                            .filter(b => b.status === 'Pending' && b.bookingType === 'Accommodation')
                            .slice(0, 3)
                            .map(b => (
                              <tr key={b.id} className="hover:bg-slate-50/50">
                                <td className="py-2 font-bold text-slate-900">{b.guestName}</td>
                                <td className="py-2 font-mono text-slate-600">Room {b.details}</td>
                                <td className="py-2 text-slate-500 text-[10px] font-mono">{b.startDate} to {b.endDate}</td>
                                <td className="py-2 text-right font-mono text-slate-900 font-semibold">${(b.totalPriceUSD - (b.payoutAmount || 0)).toFixed(2)}</td>
                                <td className="py-2 text-right">
                                  <button 
                                    onClick={() => onNavigate('bookings')}
                                    className="px-2 py-0.5 bg-teal-50 text-teal-700 hover:bg-teal-100 rounded text-[9px] font-mono font-bold cursor-pointer transition-colors"
                                  >
                                    Accept
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 🍳 KITCHEN CONSOLE */}
            {isKitchen && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Active Tickets</span>
                    <span className="text-base font-bold text-slate-850 block mt-1 font-mono">
                      {orders.filter(ord => ord.status === 'Pending' || ord.status === 'Cooking').length} Orders
                    </span>
                    <span className="text-[9.5px] text-slate-500">Dining feed active prep queue</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Kitchen Low Stock</span>
                    <span className="text-base font-bold text-rose-600 block mt-1 font-mono">
                      {inventory.filter(item => item.stock <= item.minStockLevel && item.department === 'Restaurant').length} SKU Alerts
                    </span>
                    <span className="text-[9.5px] text-slate-500">Crucial kitchen supply lines</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Catering Workflow Load</span>
                    <span className="text-base font-bold text-amber-600 block mt-1 font-mono">
                      {orders.filter(ord => ord.status === 'Pending' || ord.status === 'Cooking').length > 3 ? 'HIGH CAPACITY' : 'NOMINAL'}
                    </span>
                    <span className="text-[9.5px] text-slate-500">Thermal receipt ticket load</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-xxs">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 mb-2 flex items-center gap-1">
                      <ChefHat className="h-3.5 w-3.5 text-teal-600" /> Active Preparation Monitor
                    </h3>
                    {orders.filter(ord => ord.status === 'Pending' || ord.status === 'Cooking').length === 0 ? (
                      <div className="p-4 text-center border border-dashed border-slate-200 rounded text-slate-400 text-[10.5px]">
                        <CheckCircle2 className="h-5 w-5 text-emerald-500 mx-auto mb-1" />
                        No outstanding order tickets. All food & beverage requests fulfilled.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-[150px] overflow-y-auto pr-0.5">
                        {orders
                          .filter(ord => ord.status === 'Pending' || ord.status === 'Cooking')
                          .slice(0, 3)
                          .map(ord => (
                            <div key={ord.id} className="p-2 bg-slate-50 hover:bg-slate-100/50 rounded border border-slate-200 flex justify-between items-center text-[11px]">
                              <div>
                                <span className="font-mono text-emerald-600 font-bold block">{ord.orderNumber}</span>
                                <span className="font-semibold block text-slate-800">{ord.tableOrRoom}</span>
                              </div>
                              <span className="text-[10px] font-mono text-slate-500 font-bold">{ord.items.length} items</span>
                              <button 
                                onClick={() => onNavigate('pos')}
                                className="px-2 py-0.5 bg-slate-900 text-white rounded text-[9px] font-mono cursor-pointer"
                              >
                                View List
                              </button>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-xxs">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 mb-2 flex items-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5 text-rose-500" /> Low Ingredients SKU Levels
                    </h3>
                    {inventory.filter(item => item.stock <= item.minStockLevel && item.department === 'Restaurant').length === 0 ? (
                      <div className="p-4 text-center border border-dashed border-slate-200 rounded text-slate-400 text-[10.5px]">
                        <CheckCircle2 className="h-5 w-5 text-emerald-500 mx-auto mb-1" />
                        All kitchen stocks above default minimum thresholds.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-[150px] overflow-y-auto pr-0.5">
                        {inventory
                          .filter(item => item.stock <= item.minStockLevel && item.department === 'Restaurant')
                          .slice(0, 3)
                          .map(item => (
                            <div key={item.id} className="p-2 bg-rose-50/20 border border-rose-100 rounded flex justify-between items-center text-[10.5px]">
                              <span className="font-bold text-slate-800">{item.name}</span>
                              <span className="font-mono text-rose-600 font-semibold">{item.stock} / {item.minStockLevel} {item.unit}</span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 💰 FINANCE CONSOLE */}
            {isFinance && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Settled Gross Revenue</span>
                    <span className="text-base font-bold text-emerald-600 block mt-1 font-mono">
                      ${totalRevenueUSD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span className="text-[9.5px] text-slate-500">VAT compliant invoice payments</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Draft / Unpaid Ledger</span>
                    <span className="text-base font-bold text-purple-650 block mt-1 font-mono">
                      {invoices.filter(inv => inv.paymentStatus === 'Draft' || inv.paymentStatus === 'Sent').length} Invoices
                    </span>
                    <span className="text-[9.5px] text-slate-500 font-mono">Pending multi-payout claims</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">VAT Accrued Today (16.00%)</span>
                    <span className="text-base font-bold text-slate-850 block mt-1 font-mono">
                      ${(totalRevenueUSD * 0.13793).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span className="text-[9.5px] text-slate-500">Automatically itemized base</span>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-xxs">
                  <div className="flex justify-between items-center mb-2.5">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5 text-teal-600" /> Recent Draft/Unpaid Ledger Records
                    </h3>
                    <button 
                      onClick={() => onNavigate('billing')} 
                      className="text-[9.5px] text-teal-600 hover:text-teal-700 hover:underline font-mono"
                    >
                      All Invoices →
                    </button>
                  </div>

                  {invoices.filter(inv => inv.paymentStatus === 'Draft' || inv.paymentStatus === 'Sent').length === 0 ? (
                    <div className="p-4 text-center border border-dashed border-slate-200 rounded text-slate-400 text-[10.5px]">
                      <CheckCircle2 className="h-5 w-5 text-emerald-500 mx-auto mb-1" />
                      All invoices are fully settled. No draft/unpaid accounts matching index.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-[9px] font-mono text-slate-400 uppercase">
                            <th className="py-1">Booking Ref</th>
                            <th className="py-1">Recipient</th>
                            <th className="py-1">Due Date</th>
                            <th className="py-1">Selected Base</th>
                            <th className="py-1 text-right">Sum Invoice</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-sans text-slate-705">
                          {invoices
                            .filter(inv => inv.paymentStatus === 'Draft' || inv.paymentStatus === 'Sent')
                            .slice(0, 3)
                            .map(inv => (
                              <tr key={inv.id} className="hover:bg-slate-50/50">
                                <td className="py-2"><span className="font-mono text-slate-900 bg-slate-100 px-1 py-0.2 rounded">B-ID: {inv.guestBookingId?.slice(0, 6) || 'N/A'}</span></td>
                                <td className="py-2 font-bold text-slate-900">{inv.guestName}</td>
                                <td className="py-2 text-slate-500 font-mono text-[10px]">{inv.timestamp ? inv.timestamp.split('T')[0] : 'N/A'}</td>
                                <td className="py-2 font-mono text-[10px] text-zinc-500">{inv.currencySelected}</td>
                                <td className="py-2 text-right font-mono font-bold text-slate-900">${inv.totalUSD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 🎪 BUTLER / EVENTS CONSOLE */}
            {isEvents && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Conferencing Summit setups</span>
                    <span className="text-base font-bold text-slate-850 block mt-1 font-mono">
                      {bookings.filter(b => b.status === 'Confirmed' && b.bookingType === 'Conferencing').length} Summit Events
                    </span>
                    <span className="text-[9.5px] text-slate-500">Corporate summit packages</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Wedding Pavilion ceremonies</span>
                    <span className="text-base font-bold text-pink-650 block mt-1 font-mono">
                      {bookings.filter(b => b.status === 'Confirmed' && b.bookingType === 'Weddings').length} Ceremonies
                    </span>
                    <span className="text-[9.5px] text-slate-500 font-mono">Royal gardens layout</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Social Gatherings today</span>
                    <span className="text-base font-bold text-amber-600 block mt-1 font-mono">
                      {bookings.filter(b => b.status === 'Confirmed' && (b.bookingType === 'Parties' || b.bookingType === 'Photo Shoot')).length} Festivals
                    </span>
                    <span className="text-[9.5px] text-slate-500">Social celebrations</span>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-xxs">
                  <div className="flex justify-between items-center mb-2 flex-wrap gap-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1">
                      <Sparkles className="h-3.5 w-3.5 text-pink-500" /> Pavilion & Event Registry Outlook
                    </h3>
                    <button 
                      onClick={() => onNavigate('bookings')} 
                      className="text-[9.5px] text-teal-600 hover:text-teal-700 hover:underline font-mono"
                    >
                      Setup Roster →
                    </button>
                  </div>

                  {bookings.filter(b => b.bookingType !== 'Accommodation').length === 0 ? (
                    <div className="p-4 text-center border border-dashed border-slate-200 rounded text-slate-400 text-[10.5px]">
                      <CheckCircle2 className="h-5 w-5 text-emerald-500 mx-auto mb-1" />
                      No corporate summmits or wedding reservations scheduled.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[11px] border-collapse text-slate-705">
                        <thead>
                          <tr className="border-b border-slate-100 text-[9px] font-mono text-slate-400 uppercase">
                            <th className="py-1">Ceremony Organizer</th>
                            <th className="py-1">Division Segment</th>
                            <th className="py-1">Facility Requested</th>
                            <th className="py-1">Schedule Frame</th>
                            <th className="py-1 text-right">Status Badge</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-sans">
                          {bookings
                            .filter(b => b.bookingType !== 'Accommodation')
                            .slice(0, 3)
                            .map(b => (
                              <tr key={b.id} className="hover:bg-slate-50/50">
                                <td className="py-2 font-bold text-slate-900">{b.guestName}</td>
                                <td className="py-2">
                                  <span className="text-[9.5px] bg-sky-50 text-sky-700 px-1.5 py-0.2 rounded font-mono font-bold">
                                    {b.bookingType}
                                  </span>
                                </td>
                                <td className="py-2 font-mono text-[10.5px] text-slate-600">{b.details}</td>
                                <td className="py-2 text-slate-500 font-mono text-[10px]">{b.startDate} to {b.endDate}</td>
                                <td className="py-2 text-right">
                                  <span className="text-[10px] text-slate-50 bg-slate-900 px-1.5 py-0.5 rounded font-mono uppercase font-bold text-[9px]">
                                    {b.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
                      {/* 🥩 CAFE & BUTCHERY CONSOLE */}
            {isCafe && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Butchery Bills Raised</span>
                    <span className="text-base font-bold text-slate-850 block mt-1 font-mono">
                      {orders.filter(ord => ord.department === 'Butchery').length} Meat Orders
                    </span>
                    <span className="text-[9.5px] text-slate-500">Retail premium meat sales</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Cafe Specialty Bills</span>
                    <span className="text-base font-bold text-teal-650 block mt-1 font-mono">
                      {orders.filter(ord => ord.department === 'Cafe').length} Tickets
                    </span>
                    <span className="text-[9.5px] text-slate-500 font-mono">Bistro espresso channels</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Meats / Grills Low Stock</span>
                    <span className="text-base font-bold text-rose-650 block mt-1 font-mono">
                      {inventory.filter(item => item.stock <= item.minStockLevel && (item.department === 'Cafe' || item.department === 'Butchery')).length} SKU Alarms
                    </span>
                    <span className="text-[9.5px] text-slate-500">Critical cut lines</span>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-lg border border-slate-100 shadow-xxs">
                  <div className="flex justify-between items-center mb-2 flex-wrap">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5 font-sans">
                      <Beef className="h-4 w-4 text-rose-600" /> Specialty Butcher & Cafe Inventory SKU Audit
                    </h3>
                    <button 
                      onClick={() => onNavigate('inventory')} 
                      className="text-[9.5px] text-teal-600 hover:text-teal-700 hover:underline font-mono"
                    >
                      Sku Supply →
                    </button>
                  </div>

                  {inventory.filter(item => item.department === 'Cafe' || item.department === 'Butchery').length === 0 ? (
                    <div className="p-4 text-center border border-dashed border-slate-200 rounded text-slate-400 text-[10.5px]">
                      <CheckCircle2 className="h-5 w-5 text-emerald-500 mx-auto mb-1" />
                      No items registered under Cafe & Butchery.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {inventory
                        .filter(item => item.department === 'Cafe' || item.department === 'Butchery')
                        .slice(0, 3)
                        .map(item => {
                          const isLow = item.stock <= item.minStockLevel;
                          return (
                            <div key={item.id} className="p-2.5 rounded border border-slate-200 bg-slate-50 flex flex-col justify-between gap-1.5">
                              <div>
                                <span className={`text-[8.5px] font-mono px-1 py-0.2 rounded font-bold uppercase ${
                                  isLow ? 'bg-red-50 text-red-700 border border-red-100' : 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                                }`}>
                                  {isLow ? 'RESTOCK' : 'STABLE'}
                                </span>
                                <h4 className="text-xs font-bold text-slate-900 mt-1">{item.name}</h4>
                              </div>
                              <div className="flex justify-between items-end border-t border-slate-200/50 pt-1.5">
                                <span className="text-[9px] font-mono text-slate-450 block">Stock Level</span>
                                <span className="text-xs font-bold font-mono text-slate-805">{item.stock} / {item.minStockLevel} {item.unit}</span>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 🛡️ ADMIN & GM UNIVERSAL OVERVIEW */}
            {isAdminOrGM && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Rooms Occupancy Ratio</span>
                    <span className="text-base font-bold text-cyan-650 block mt-1 font-mono">
                      {Math.floor((bookings.filter(b => b.status === 'Confirmed' && b.bookingType === 'Accommodation').length / 15) * 100)}% Occupancy
                    </span>
                    <span className="text-[9.5px] text-slate-500">15 Luxury Suite baseline</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Settled Business Ledger</span>
                    <span className="text-base font-bold text-emerald-600 block mt-1 font-mono">
                      ${totalRevenueUSD.toLocaleString()}
                    </span>
                    <span className="text-[9.5px] text-slate-500">Gross payouts cleared</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Active Cooking Backlog</span>
                    <span className="text-base font-bold text-amber-600 block mt-1 font-mono">
                      {orders.filter(ord => ord.status === 'Pending' || ord.status === 'Cooking').length} Orders
                    </span>
                    <span className="text-[9.5px] text-slate-500 font-mono">Live kitchen loads</span>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs">
                    <span className="text-[8px] font-mono font-bold text-slate-400 block uppercase">Supply Chain SKU Shortages</span>
                    <span className="text-base font-bold text-rose-600 block mt-1 font-mono">
                      {criticalStockItems.length} SKU Warnings
                    </span>
                    <span className="text-[9.5px] text-slate-500">Across all resort stores</span>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-xxs">
                  <div className="flex justify-between items-center mb-2 flex-wrap">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1">
                      <Database className="h-3.5 w-3.5 text-teal-600" /> Multi-Department Performance Real-Time Roster
                    </h3>
                    <button 
                      onClick={() => onNavigate('analytics')} 
                      className="text-[9.5px] text-teal-600 hover:text-teal-700 hover:underline font-mono"
                    >
                      Resort Analytics →
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
                    <div className="p-2.5 rounded bg-slate-50 border border-slate-200 space-y-1.5">
                      <span className="font-bold text-slate-850 uppercase text-[9px] font-mono tracking-wider flex items-center justify-between border-b border-slate-200/60 pb-1">
                        <span>🛎️ Front Desk Desk</span>
                        <span className="text-[8px] text-teal-650 bg-teal-50 px-1 py-0.2 rounded">ONLINE</span>
                      </span>
                      <div className="flex justify-between font-mono">
                        <span className="text-slate-500">Pending Check-in:</span>
                        <span className="font-bold text-slate-800">{bookings.filter(b => b.status === 'Pending').length}</span>
                      </div>
                      <div className="flex justify-between font-mono">
                        <span className="text-slate-500">Confirmed Stays:</span>
                        <span className="font-bold text-slate-800">{bookings.filter(b => b.status === 'Confirmed').length}</span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded bg-slate-50 border border-slate-200 space-y-1.5">
                      <span className="font-bold text-slate-850 uppercase text-[9px] font-mono tracking-wider flex items-center justify-between border-b border-slate-200/60 pb-1">
                        <span>🍳 Kitchen Terminal</span>
                        <span className="text-[8px] text-teal-650 bg-teal-50 px-1 py-0.2 rounded">ONLINE</span>
                      </span>
                      <div className="flex justify-between font-mono">
                        <span className="text-slate-500">Cooking Backlog:</span>
                        <span className={`font-bold ${orders.filter(o => o.status === 'Cooking').length > 0 ? 'text-amber-600' : 'text-slate-800'}`}>
                          {orders.filter(o => o.status === 'Cooking').length}
                        </span>
                      </div>
                      <div className="flex justify-between font-mono">
                        <span className="text-slate-500">Completed Dining:</span>
                        <span className="font-bold text-slate-800">{orders.filter(o => o.status === 'Completed').length}</span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded bg-slate-50 border border-slate-200 space-y-1.5">
                      <span className="font-bold text-slate-850 uppercase text-[9px] font-mono tracking-wider flex items-center justify-between border-b border-slate-200/60 pb-1">
                        <span>📊 Finance Ledgers</span>
                        <span className="text-[8px] text-teal-650 bg-teal-50 px-1 py-0.2 rounded">AUDITED</span>
                      </span>
                      <div className="flex justify-between font-mono">
                        <span className="text-slate-500">Settled Invoices:</span>
                        <span className="font-bold text-emerald-600">{invoices.filter(i => i.paymentStatus === 'Fully Paid').length}</span>
                      </div>
                      <div className="flex justify-between font-mono">
                        <span className="text-slate-500">Unpaid Invoices:</span>
                        <span className="font-bold text-rose-600">{invoices.filter(i => i.paymentStatus !== 'Fully Paid').length}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Main Grid: Live Events & Urgent Tasks vs Quick Room Occupancy Map */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        
        {/* Real-time Reservation Queue & Triggers */}
        <div className="bg-white p-4 rounded border border-slate-200 shadow-xs lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">Reservation outlook roster</h3>
              <p className="text-[10px] text-slate-400">Live operational details across multiple departments</p>
            </div>
            <button 
              onClick={() => onNavigate('bookings')}
              className="text-[10px] text-teal-600 hover:text-teal-700 hover:underline font-mono font-semibold"
            >
              Registry →
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[10px] font-mono text-slate-405 uppercase text-slate-450">
                  <th className="py-1.5 font-bold">Guest</th>
                  <th className="py-1.5 font-bold">Booking Department</th>
                  <th className="py-1.5 font-bold">Facility / Suite</th>
                  <th className="py-1.5 font-bold">Schedule Period</th>
                  <th className="py-1.5 font-bold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {bookings.slice(0, 5).map((booking) => (
                  <tr key={booking.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 font-bold text-slate-900">{booking.guestName}</td>
                    <td className="py-2.5">
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                        booking.bookingType === 'Accommodation' ? 'bg-cyan-50 text-cyan-700 border border-cyan-100' :
                        booking.bookingType === 'Weddings' ? 'bg-pink-50 text-pink-700 border border-pink-100' :
                        booking.bookingType === 'Conferencing' ? 'bg-purple-50 text-purple-700 border border-purple-100' :
                        booking.bookingType === 'Photo Shoot' ? 'bg-teal-50 text-teal-700 border border-teal-100' :
                        booking.bookingType === 'Parties' ? 'bg-amber-50 text-amber-700 border border-amber-100' :
                        'bg-slate-100 text-slate-700'
                      }`}>
                        {booking.bookingType}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-500 font-mono text-xs max-w-[120px] truncate">{booking.details}</td>
                    <td className="py-2.5 text-slate-400 text-[10px] font-mono">{booking.startDate} • {booking.endDate} </td>
                    <td className="py-2.5 text-right">
                      <span className={`inline-flex items-center text-[9px] font-mono px-1.5 py-0.5 rounded font-bold ${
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

        {/* Real-time Categorization / Business Distribution */}
        <div className="bg-white p-4 rounded border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 pb-1.5 border-b border-slate-100">Division Allocations</h3>
            <p className="text-[10px] text-slate-400">Resource distribution index by active reservation volume</p>

            {/* Simulated Vector Progress Bars representing real allocations */}
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-[10px] font-bold text-slate-700">
                  <span className="flex items-center gap-1.5 font-mono uppercase"><Building2 className="h-3 w-3 text-cyan-600" /> Accommodation</span>
                  <span className="font-mono">{statsByType.Accommodation}</span>
                </div>
                <div className="w-full bg-slate-100 h-1 rounded overflow-hidden mt-1">
                  <div className="bg-cyan-600 h-full" style={{ width: `${(statsByType.Accommodation / Math.max(...Object.values(statsByType), 1)) * 100}%` }}></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[10px] font-bold text-slate-700">
                  <span className="flex items-center gap-1.5 font-mono uppercase"><Users className="h-3 w-3 text-purple-600" /> Conferencing</span>
                  <span className="font-mono">{statsByType.Conferencing}</span>
                </div>
                <div className="w-full bg-slate-100 h-1 rounded overflow-hidden mt-1">
                  <div className="bg-purple-600 h-full" style={{ width: `${(statsByType.Conferencing / Math.max(...Object.values(statsByType), 1)) * 100}%` }}></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[10px] font-bold text-slate-700">
                  <span className="flex items-center gap-1.5 font-mono uppercase"><Heart className="h-3 w-3 text-pink-600" /> Wedding Gardens</span>
                  <span className="font-mono">{statsByType.Weddings}</span>
                </div>
                <div className="w-full bg-slate-100 h-1 rounded overflow-hidden mt-1">
                  <div className="bg-pink-600 h-full" style={{ width: `${(statsByType.Weddings / Math.max(...Object.values(statsByType), 1)) * 100}%` }}></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[10px] font-bold text-slate-700">
                  <span className="flex items-center gap-1.5 font-mono uppercase"><Sparkles className="h-3 w-3 text-amber-600" /> Parties & Socials</span>
                  <span className="font-mono">{statsByType.Parties}</span>
                </div>
                <div className="w-full bg-slate-100 h-1 rounded overflow-hidden mt-1">
                  <div className="bg-amber-600 h-full" style={{ width: `${(statsByType.Parties / Math.max(...Object.values(statsByType), 1)) * 100}%` }}></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[10px] font-bold text-slate-700">
                  <span className="flex items-center gap-1.5 font-mono uppercase"><Camera className="h-3 w-3 text-teal-600" /> Photo Shoots</span>
                  <span className="font-mono">{statsByType.PhotoShoot}</span>
                </div>
                <div className="w-full bg-slate-100 h-1 rounded overflow-hidden mt-1">
                  <div className="bg-teal-650 h-full bg-teal-600" style={{ width: `${(statsByType.PhotoShoot / Math.max(...Object.values(statsByType), 1)) * 100}%` }}></div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-teal-50 p-2.5 rounded border border-teal-100 mt-4">
            <h4 className="text-[10px] font-bold text-teal-900 uppercase tracking-wide flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-teal-600" /> Unified Ledgers Active
            </h4>
            <p className="text-[10px] text-teal-700 mt-0.5 leading-snug">
              Charges across POS, Butchery, Cafe, and Weddings aggregate dynamically to the guest ledger for high-traffic cashiering.
            </p>
          </div>
        </div>
      </div>

      {/* Warnings and Dynamic Kitchen POS orders */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* Dynamic Kitchen Order Monitor */}
        <div className="bg-slate-900 text-slate-100 p-4 rounded border border-slate-950 space-y-3">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
            <div>
              <h3 className="text-xs font-bold uppercase text-white tracking-wider flex items-center gap-1.5">
                <ChefHat className="h-4 w-4 text-teal-400" /> Kitchen Tickets
              </h3>
              <p className="text-[10px] text-slate-400">Live POS order preparation status</p>
            </div>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping"></span>
          </div>

          {pendingKitchenOrders.length === 0 ? (
            <div className="py-6 text-center text-slate-500 text-[11px]">
              <CheckCircle2 className="h-6 w-6 text-slate-600 mx-auto mb-1" />
              All dining tickets have been served.
            </div>
          ) : (
            <div className="space-y-2 max-h-[220px] overflow-y-auto pr-0.5">
              {pendingKitchenOrders.map(order => (
                <div key={order.id} className="bg-slate-850 p-2.5 rounded border border-slate-800/80 flex flex-col justify-between gap-1.5">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] font-mono text-teal-400 font-bold">{order.orderNumber}</span>
                      <h4 className="text-xs font-bold mt-0.5 text-white">{order.tableOrRoom}</h4>
                    </div>
                    <span className="text-[10px] font-mono text-slate-405">{new Date(order.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                  </div>
                  
                  <div className="text-[11px] text-slate-300 divide-y divide-slate-800/40">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="py-1 flex justify-between">
                        <span>{item.quantity}x <span className="text-white font-medium">{item.posItem.name}</span></span>
                        {item.notes && <span className="text-slate-400 italic text-[10px]">({item.notes})</span>}
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-between items-center pt-1.5 border-t border-slate-800/50 text-[10px] font-mono">
                    <span className="text-slate-450">Waiter #{order.waiterId}</span>
                    <span className="text-teal-400 font-bold">${order.totalPriceUSD.toFixed(2)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low Stock Supply Critical Alert Card */}
        <div className="bg-white p-4 rounded border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
            <div>
              <h3 className="text-xs font-bold uppercase text-slate-800 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-red-500" /> Inventory alerts
              </h3>
              <p className="text-[10px] text-slate-405">Autotriggered stock line restocking alerts</p>
            </div>
            <button 
              onClick={() => onNavigate('inventory')}
              className="text-[10px] text-teal-600 hover:text-teal-700 hover:underline font-mono font-semibold"
            >
              Restock PO →
            </button>
          </div>

          {criticalStockItems.length === 0 ? (
            <div className="py-6 text-center text-slate-400 text-[11px]">
              <CheckCircle2 className="h-6 w-6 text-emerald-500 mx-auto mb-1" />
              All items are above minimum thresholds.
            </div>
          ) : (
            <div className="space-y-2 max-h-[225px] overflow-y-auto pr-0.5">
              {criticalStockItems.map(item => (
                <div key={item.id} className="p-2 bg-red-50/50 rounded border border-red-100/60 flex justify-between items-center gap-2">
                  <div className="space-y-0.5">
                    <span className="text-[8px] uppercase font-mono font-bold text-red-600 bg-red-50 border border-red-100/40 px-1 py-0.2 rounded">
                      {item.department} SKU
                    </span>
                    <h4 className="text-xs font-bold text-slate-900">{item.name}</h4>
                    <p className="text-[9px] text-slate-400 font-mono">ID: {item.sku}</p>
                  </div>
                  
                  <div className="text-right">
                    <div className="text-xs font-bold text-red-650">
                      {item.stock} / {item.minStockLevel} {item.unit}
                    </div>
                    <span className="text-[9px] text-slate-400 block">Supplier: {item.supplier}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
