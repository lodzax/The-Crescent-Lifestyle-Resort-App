import React, { useState, useMemo } from 'react';
import { 
  Users, 
  Bookmark,
  Calendar,
  DollarSign,
  Plus,
  Receipt,
  FileText,
  CheckCircle,
  Building2,
  Trash2,
  CheckCircle2,
  X,
  CreditCard,
  QrCode,
  ShieldCheck,
  Search,
  Filter,
  ArrowRight,
  ClipboardList
} from 'lucide-react';
import Pagination, { usePagination } from './Pagination';
import { GuestBooking, POSOrder, BillingInvoice, CurrencyType, OperationalRole, POSItem } from '../types';
import { CURRIC_RATES, convertCurrency } from '../data';

interface GuestLedgerProps {
  bookings: GuestBooking[];
  orders: POSOrder[];
  invoices: BillingInvoice[];
  role: OperationalRole;
  onUpdateBookingPaidStatus?: (bookingId: string, paidStatus: 'Unpaid' | 'Partial' | 'Paid', amount: number) => void;
  onPayBookingAccommodation: (bookingId: string, amount: number, paymentMethod: string, currency: CurrencyType) => void;
  onSettleWholeFolio: (bookingId: string, paymentMethod: string, currency: CurrencyType) => void;
  onAddMessage: (msg: string) => void;
}

export default function GuestLedger({
  bookings,
  orders,
  invoices,
  role,
  onUpdateBookingPaidStatus,
  onPayBookingAccommodation,
  onSettleWholeFolio,
  onAddMessage
}: GuestLedgerProps) {
  // Search and filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [deptFilter, setDeptFilter] = useState<string>('All');
  const [facilityFilter, setFacilityFilter] = useState<string>('All');
  const [payFilter, setPayFilter] = useState<'All' | 'Unpaid' | 'Partial' | 'Paid'>('All');

  // Selected guest for breakdown detail
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);

  // Fiscal Receipt and Invoice viewer modals
  const [fiscalReceiptBooking, setFiscalReceiptBooking] = useState<GuestBooking | null>(null);
  const [fiscalInvoiceBooking, setFiscalInvoiceBooking] = useState<GuestBooking | null>(null);
  const [fiscalInvoiceSettleMethod, setFiscalInvoiceSettleMethod] = useState<'Cash' | 'Card' | 'Bank Transfer' | 'Mobile Pay'>('Card');
  const [fiscalInvoiceSettleCurrency, setFiscalInvoiceSettleCurrency] = useState<CurrencyType>('USD');

  // Direct quick settlement interactive drawer
  const [settlementBookingId, setSettlementBookingId] = useState<string | null>(null);

  // Generate unique virtual fiscal signatures
  const generateFiscalCode = (pref: string, id: string) => {
    let hash = 0;
    const str = `${pref}-${id}-${new Date().toISOString().slice(0, 10)}`;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    const hex = Math.abs(hash).toString(16).toUpperCase().padStart(8, '0');
    return `${pref}-${hex}-${Math.floor(100 + Math.random() * 900)}`;
  };

  // Compile guest statistics
  const metrics = useMemo(() => {
    const checkedIn = bookings.filter(b => b.status === 'Confirmed');
    const totalDue = checkedIn.reduce((sum, b) => {
      // accommodation fee
      let total = b.totalPriceUSD;
      // pos dining orders billed to room
      const roomOrders = orders.filter(o => o.guestBookingId === b.id);
      const ordersSum = roomOrders.reduce((s, o) => s + o.totalPriceUSD, 0);
      return sum + total + ordersSum;
    }, 0);

    const totalPaid = checkedIn.reduce((sum, b) => {
      return sum + (b.payoutAmount || 0);
    }, 0);

    return {
      activeCheckIns: checkedIn.length,
      outstandingFolioUSD: Math.max(0, totalDue - totalPaid),
      totalCollectedUSD: totalPaid
    };
  }, [bookings, orders]);

  // Expand list data to include calculated folio ledger values
  const guestsLedgerRows = useMemo(() => {
    return bookings.map(b => {
      // Find all dining/cafe POS orders charged to room
      const linkedOrders = orders.filter(o => o.guestBookingId === b.id);
      const posChargesSum = linkedOrders.reduce((sum, o) => sum + o.totalPriceUSD, 0);
      
      const totalAccrued = b.totalPriceUSD + posChargesSum;
      const settledAmount = b.payoutAmount || 0;
      const balanceDue = Math.max(0, totalAccrued - settledAmount);

      return {
        booking: b,
        linkedOrders,
        posChargesSum,
        totalAccrued,
        settledAmount,
        balanceDue
      };
    });
  }, [bookings, orders]);

  // Filter the ledger rows (same search & filters as the Dashboard roster)
  const deptOptions = useMemo(() => Array.from(new Set(bookings.map(b => b.bookingType))).sort(), [bookings]);
  const facilityOptions = useMemo(
    () => Array.from(new Set(bookings.filter(b => deptFilter === 'All' || b.bookingType === deptFilter).map(b => b.details))).sort(),
    [bookings, deptFilter]
  );
  const isFiltering = searchTerm.trim() !== '' || deptFilter !== 'All' || facilityFilter !== 'All' || filterStatus !== 'All' || payFilter !== 'All';
  const clearFilters = () => { setSearchTerm(''); setDeptFilter('All'); setFacilityFilter('All'); setFilterStatus('All'); setPayFilter('All'); };
  const selectCls = (active: boolean) =>
    `text-sm py-2 px-2.5 rounded-lg border cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-300 ${active ? 'border-sky-400 bg-sky-50 text-sky-700 font-medium' : 'border-slate-200 bg-white text-slate-700'}`;

  const payState = (r: { balanceDue: number; settledAmount: number }): 'Paid' | 'Partial' | 'Unpaid' =>
    r.balanceDue === 0 ? 'Paid' : r.settledAmount > 0 ? 'Partial' : 'Unpaid';
  const payCounts = useMemo(() => {
    const c = { All: guestsLedgerRows.length, Unpaid: 0, Partial: 0, Paid: 0 };
    guestsLedgerRows.forEach(r => { c[payState(r)]++; });
    return c;
  }, [guestsLedgerRows]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return guestsLedgerRows.filter(row => { const b = row.booking; return (
      (deptFilter === 'All' || b.bookingType === deptFilter) &&
      (facilityFilter === 'All' || b.details === facilityFilter) &&
      (filterStatus === 'All' || b.status === filterStatus) &&
      (payFilter === 'All' || payState(row) === payFilter) &&
      (!q || [b.guestName, b.guestEmail, b.details, b.bookingType, b.id, b.status].some(v => (v || '').toLowerCase().includes(q)))
    ); });
  }, [guestsLedgerRows, searchTerm, deptFilter, facilityFilter, filterStatus, payFilter]);

  const pg = usePagination(filteredRows, [searchTerm, deptFilter, facilityFilter, filterStatus, payFilter].join('|'), 'crescent_pagesize_ledger');

  // Settle individual guest folio
  const handleExecuteFolioSettlement = (bookingId: string) => {
    onSettleWholeFolio(bookingId, fiscalInvoiceSettleMethod, fiscalInvoiceSettleCurrency);
    onAddMessage(`Folio for reservation ${bookingId} fully settled and fiscalized invoice generated.`);
    setSettlementBookingId(null);
  };

  return (
    <div className="space-y-4 font-sans text-slate-800">
      
      {/* Header operations descriptor */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white">Guest Folio & Suite Ledger</h2>
          <p className="text-sm text-white/85">Real-time room accommodations, restaurant folio postings, and virtual ETR audit synchronization</p>
        </div>
        <div className="bg-white/20 text-white text-[11px] px-2 py-1 rounded-lg font-bold  flex items-center gap-1">
          <ShieldCheck className="h-3.5 w-3.5 text-white" />
          ETR INTERNAL DEVICE: ONLINE - ACTIVE (#CR-ESD-991A)
        </div>
      </div>

      {/* Folio summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {([
          { label: 'In-house guests', value: String(metrics.activeCheckIns), hint: 'Confirmed check-ins', icon: <Users className="h-4 w-4" />, tone: 'from-brand-800 to-brand-600 text-white' },
          { label: 'Collected', value: `$${metrics.totalCollectedUSD.toLocaleString(undefined, { maximumFractionDigits: 0 })}`, hint: 'Settled on in-house folios', icon: <CheckCircle2 className="h-4 w-4" />, tone: 'from-emerald-700 to-emerald-500 text-white' },
          { label: 'Outstanding', value: `$${metrics.outstandingFolioUSD.toLocaleString(undefined, { maximumFractionDigits: 0 })}`, hint: `${payCounts.Unpaid + payCounts.Partial} folios with a balance`, icon: <DollarSign className="h-4 w-4" />, tone: 'from-gold-500 to-gold-300 text-brand-900' },
          { label: 'Fully paid folios', value: `${payCounts.Paid}/${payCounts.All}`, hint: 'Cleared and fiscalized', icon: <ShieldCheck className="h-4 w-4" />, tone: 'from-brand-900 to-brand-700 text-gold-100' },
        ]).map(k => (
          <div key={k.label} className={`rounded-2xl p-4 bg-gradient-to-br ${k.tone} shadow-md`}>
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide opacity-90">
              <span>{k.label}</span>{k.icon}
            </div>
            <div className="text-2xl font-extrabold mt-1 leading-tight">{k.value}</div>
            <div className="text-[11px] opacity-80 mt-0.5">{k.hint}</div>
          </div>
        ))}
      </div>

      {/* Live search & filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-sm space-y-2">
        <div className="flex flex-col xl:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-sky-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search guest, email, facility, booking ID..."
              className="w-full text-sm pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-gradient-to-r from-sky-50/60 to-white focus:outline-none focus:ring-2 focus:ring-sky-300"
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer" title="Clear search">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <select value={deptFilter} onChange={e => { setDeptFilter(e.target.value); setFacilityFilter('All'); }} className={selectCls(deptFilter !== 'All')} title="Booking Department">
            <option value="All">All departments</option>
            {deptOptions.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={facilityFilter} onChange={e => setFacilityFilter(e.target.value)} className={`${selectCls(facilityFilter !== 'All')} xl:max-w-[220px]`} title="Facility / Suite">
            <option value="All">All facilities / suites</option>
            {facilityOptions.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className={selectCls(filterStatus !== 'All')} title="Status">
            <option value="All">All statuses</option>
            <option value="Confirmed">Confirmed (checked-in)</option>
            <option value="Pending">Pending</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Payment status">
          {(['All', 'Unpaid', 'Partial', 'Paid'] as const).map(f => (
            <button
              key={f}
              onClick={() => setPayFilter(f)}
              aria-pressed={payFilter === f}
              className={`text-xs font-bold px-3 py-1 rounded-full border cursor-pointer transition-colors ${payFilter === f ? 'bg-brand-800 text-gold-100 border-brand-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
            >
              {f === 'Paid' ? 'Fully paid' : f} <span className="opacity-70">({payCounts[f]})</span>
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Showing <strong className="text-slate-800">{filteredRows.length}</strong> of {guestsLedgerRows.length} folios</span>
          {isFiltering && (
            <button onClick={clearFilters} className="text-sky-600 hover:text-sky-800 font-semibold cursor-pointer">Clear filters</button>
          )}
        </div>
      </div>

      {/* Main split grid: Ledger table on left / selected checkout folio specs on right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        
        {/* Ledger logs on left */}
        <div className="xl:col-span-8 space-y-3">
        <div className="bg-white border border-slate-200/70 rounded-xl p-3 space-y-3 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 pb-2 border-b border-slate-100 flex items-center gap-1.5">
            <Bookmark className="h-4 w-4 text-brand-700" /> Resident Folios Index
            <span className="ml-auto text-[11px] font-medium text-slate-400">Click a row to open its folio</span>
          </h3>
          
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] text-left">
              <thead>
                <tr className="bg-brand-900 text-gold-100 text-[11px] font-bold uppercase tracking-wide">
                  <th className="p-2.5">Guest & room Allocation</th>
                  <th className="p-2.5">dates Stay</th>
                  <th className="p-2.5 text-right">Accommodation</th>
                  <th className="p-2.5 text-right">POS folio</th>
                  <th className="p-2.5 text-right font-bold">Aggregate</th>
                  <th className="p-2.5 text-right">Settled</th>
                  <th className="p-2.5 text-right">Due Balance</th>
                  <th className="p-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400">
                      No active guest folios resolved under selected metrics.
                    </td>
                  </tr>
                ) : (
                  pg.pageItems.map(({ booking, linkedOrders, posChargesSum, totalAccrued, settledAmount, balanceDue }) => {
                    const isSelected = selectedBookingId === booking.id;
                    return (
                      <tr 
                        key={booking.id}
                        onClick={() => setSelectedBookingId(isSelected ? null : booking.id)}
                        aria-selected={isSelected}
                        className={`transition-all cursor-pointer ${
                          isSelected ? 'bg-gold-100 ring-2 ring-inset ring-brand-600' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className={`p-2.5 space-y-0.5 border-l-4 ${balanceDue > 0 ? 'border-l-amber-400' : 'border-l-emerald-400'}`}>
                          <strong className="text-slate-850 block">{booking.guestName}</strong>
                          <span className="text-[11px] font-bold text-brand-700 block bg-brand-50 border border-brand-100 px-1.5 py-0.5 rounded-lg w-fit">
                            {booking.details}
                          </span>
                        </td>
                        <td className="p-2.5 text-xs text-slate-500 whitespace-nowrap">
                          {booking.startDate} to {booking.endDate}
                        </td>
                        <td className="p-2.5 text-right text-slate-700">
                          ${booking.totalPriceUSD.toLocaleString()}
                        </td>
                        <td className="p-2.5 text-right text-slate-600">
                          ${posChargesSum === 0 ? '0.00' : posChargesSum.toLocaleString(undefined, {minimumFractionDigits: 2})}
                          {linkedOrders.length > 0 && (
                            <span className="text-[11px] block opacity-80 text-blue-650 font-bold">({linkedOrders.length} {linkedOrders.length === 1 ? "bill" : "bills"})</span>
                          )}
                        </td>
                        <td className="p-2.5 text-right font-bold text-slate-900">
                          ${totalAccrued.toLocaleString(undefined, {minimumFractionDigits: 2})}
                        </td>
                        <td className="p-2.5 text-right text-emerald-700 font-bold">
                          ${settledAmount.toLocaleString(undefined, {minimumFractionDigits: 2})}
                        </td>
                        <td className="p-2.5 text-right text-amber-700 font-bold">
                          ${balanceDue === 0 ? '0.00' : balanceDue.toLocaleString(undefined, {minimumFractionDigits: 2})}
                        </td>
                        <td className="p-2.5 text-center">
                          <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-lg border ${
                            balanceDue === 0 
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                              : settledAmount > 0 
                                ? 'bg-amber-50 text-amber-700 border-amber-200' 
                                : 'bg-red-50 text-red-700 border-red-200'
                          }`}>
                            {balanceDue === 0 ? 'Full Paid' : settledAmount > 0 ? 'Partial' : 'Unpaid'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
        <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total}
          onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="folios" />
        </div>

        {/* Selected guest breakdown card on right */}
        <div id="folio-breakdown-panel" className="xl:col-span-4 xl:sticky xl:top-4 bg-white border border-slate-200/70 rounded-xl p-3 space-y-4 shadow-sm">
          <h3 className="text-xs font-bold text-slate-800 pb-1.5 border-b border-slate-100 flex items-center gap-1.5">
            <Receipt className="h-4 w-4 text-emerald-600" /> Folio Bill Settlement
          </h3>

          {selectedBookingId === null ? (
            <div className="py-12 text-center text-slate-400 border border-dashed border-slate-205 rounded-sm">
              <Bookmark className="h-8 w-8 text-slate-200 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-500">Pick a Resident</p>
              <p className="text-xs text-slate-450 px-4 mt-1">Select a guest row from the resident index on the left to review itemized charges and trigger fiscalized billing modules.</p>
            </div>
          ) : (
            (() => {
              const row = guestsLedgerRows.find(r => r.booking.id === selectedBookingId);
              if (!row) return null;
              const { booking, linkedOrders, posChargesSum, totalAccrued, settledAmount, balanceDue } = row;

              return (
                <div className="space-y-4 animate-fade-in text-xs">
                  
                  {/* Guest Stay Metadata */}
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/70 shadow-sm space-y-1.5">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-bold text-slate-900">{booking.guestName}</h4>
                        <span className="text-xs text-slate-500">{booking.guestEmail}</span>
                      </div>
                      <span className={`text-[11px] font-bold px-1 rounded-lg ${
                        booking.status === 'Confirmed' ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-slate-100 text-slate-600'
                      }`}>
                        In-House: {booking.details}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 flex justify-between pt-1 border-t border-slate-200">
                      <span>Stay Period: {booking.startDate} / {booking.endDate}</span>
                    </div>
                  </div>

                  {/* Itemized Folio Items */}
                  <div className="space-y-1.5">
                    <h4 className="text-[11px] font-bold text-slate-450 block">Itemized Folio Ledger</h4>
                    <div className="border border-slate-150 rounded-lg divide-y divide-slate-100 overflow-hidden">
                      
                      {/* Accommodation rate */}
                      <div className="p-2 hover:bg-slate-50 flex justify-between items-center bg-white">
                        <div className="space-y-0.5">
                          <span className="font-bold block text-slate-800">Accommodation Service Rate</span>
                          <span className="text-[11px] text-slate-500 flex items-center gap-1 capitalize">
                            <Building2 className="h-3 w-3 text-slate-400" /> Suite Rent ({booking.details})
                          </span>
                        </div>
                        <span className="font-bold text-slate-900">${booking.totalPriceUSD.toFixed(2)}</span>
                      </div>

                      {/* POS Room services */}
                      {linkedOrders.map(order => (
                        <div key={order.id} className="p-2 hover:bg-slate-50 flex justify-between items-center bg-white">
                          <div className="space-y-0.5 font-sans">
                            <span className="font-bold block text-slate-850">Dining Ticket charges</span>
                            <span className="text-[11px] text-slate-450 flex items-center gap-1 text-[11px]">
                              {order.orderNumber} ({order.department})
                            </span>
                          </div>
                          <span className="font-bold text-slate-700">${order.totalPriceUSD.toFixed(2)}</span>
                        </div>
                      ))}

                      {/* If no pos orders exist */}
                      {linkedOrders.length === 0 && (
                        <div className="p-2 text-center text-slate-450 italic text-[11px] bg-slate-50/50">
                          No active room service/dining tabs charged to this guest.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Balances summary display */}
                  <div className="bg-gradient-to-br from-brand-900 to-brand-700 border-b-4 border-gold-300 p-3 rounded-xl text-white space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gold-100/80">Total Accrued Folio</span>
                      <span className="font-bold text-slate-100">${totalAccrued.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gold-100/80">Total Paid Settlement</span>
                      <span className="font-bold text-emerald-300">+${settledAmount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t border-gold-200/30 text-xs">
                      <span className="text-gold-100 font-bold">Outstanding Balance</span>
                      <span className="font-extrabold text-gold-200 text-base">${balanceDue.toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Actions matrix */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <h4 className="text-[11px] font-bold text-slate-450 block">Fiscal Command Actions</h4>
                    
                    <div className="grid grid-cols-2 gap-2">
                      
                      {/* View Fiscal ETR Receipt */}
                      <button
                        onClick={() => {
                          setFiscalReceiptBooking(booking);
                          onAddMessage(`Triggered on-screen ETR POS Fiscalized Cash Receipt viewer for ${booking.guestName}.`);
                        }}
                        className="p-2 border border-slate-205 bg-slate-50 font-bold hover:bg-slate-100 rounded-lg text-xs flex items-center justify-center gap-1 text-slate-800"
                        title="Thermal ETR receipt printer signature"
                      >
                        <QrCode className="h-3.5 w-3.5 text-slate-600" />
                        POS Receipt
                      </button>

                      {/* Generate Fiscal A4 Invoice */}
                      <button
                        onClick={() => {
                          setFiscalInvoiceBooking(booking);
                          onAddMessage(`Triggered on-screen A4 Digital Fiscalized Invoice printer module for ${booking.guestName}.`);
                        }}
                        className="p-2 border border-slate-205 bg-slate-50 font-bold hover:bg-slate-100 rounded-lg text-xs flex items-center justify-center gap-1 text-slate-800"
                        title="Official corporate tax invoice print"
                      >
                        <FileText className="h-3.5 w-3.5 text-slate-600" />
                        Fiscal Invoice
                      </button>

                    </div>

                    {/* Settle Outstanding balance button */}
                    {balanceDue > 0 ? (
                      <button
                        onClick={() => setSettlementBookingId(booking.id)}
                        className="w-full py-2 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white font-bold leading-tight rounded-lg border border-emerald-650 flex items-center justify-center gap-1 shadow-sm mt-3"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-100" />
                        Settle Guest Balance on POS
                      </button>
                    ) : (
                      <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs font-bold text-center flex items-center justify-center gap-1">
                        <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                        THIS FOLIO IS ENTIRELY CLEARED & PAID
                      </div>
                    )}
                  </div>

                </div>
              );
            })()
          )}
        </div>

      </div>

      {/* QUICK SETTLEMENT DRAWER MODAL */}
      {settlementBookingId && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg border border-slate-202 p-4 w-full max-w-sm" style={{ boxSizing: 'border-box' }}>
            <div className="flex justify-between items-center pb-2 border-b mb-3">
              <h3 className="text-xs font-bold text-slate-900">Settle Outstanding Folio Balance</h3>
              <button onClick={() => setSettlementBookingId(null)} className="p-1 hover:bg-slate-100 text-slate-550 rounded-lg">
                <X className="h-4 w-4" />
              </button>
            </div>

            {(() => {
              const bMatch = bookings.find(b => b.id === settlementBookingId);
              if (!bMatch) return null;
              const linked = orders.filter(o => o.guestBookingId === bMatch.id);
              const posSum = linked.reduce((sum, o) => sum + o.totalPriceUSD, 0);
              const balanceDue = bMatch.totalPriceUSD + posSum - (bMatch.payoutAmount || 0);

              return (
                <div className="space-y-4 text-xs font-sans">
                  <div className="p-2.5 bg-slate-50 border rounded-lg text-[11px]">
                    <span className="text-slate-505 block">Resident Folio:</span>
                    <strong className="text-slate-800 block text-xs font-bold">{bMatch.guestName} ({bMatch.details})</strong>
                    <div className="flex justify-between mt-2 pt-1 border-t border-dashed">
                      <span>Accrued Accommodations:</span>
                      <span className="">${bMatch.totalPriceUSD.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Accrued Dining tabs:</span>
                      <span className="">${posSum.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-blue-850 mt-1">
                      <span>Net Balance to pay (USD):</span>
                      <span className=" text-sm">${balanceDue.toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Cash desk configuration */}
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-500 block">Settlement payment Mode</label>
                      <select
                        value={fiscalInvoiceSettleMethod}
                        onChange={e => setFiscalInvoiceSettleMethod(e.target.value as any)}
                        className="w-full text-xs p-1.5 rounded-lg border border-slate-250 bg-white"
                      >
                        <option value="Cash">Cash (Terminal Desk)</option>
                        <option value="Card">Visa/Mastercard Terminal</option>
                        <option value="Bank Transfer">Central Bank Transfer Wire</option>
                        <option value="Mobile Pay">M-Pesa Mobile Pay Gateway</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-500 block">Billing currency Choice</label>
                      <select
                        value={fiscalInvoiceSettleCurrency}
                        onChange={e => setFiscalInvoiceSettleCurrency(e.target.value as any)}
                        className="w-full text-xs p-1.5 rounded-lg border border-slate-250 bg-white"
                      >
                        {CURRIC_RATES.map(rate => (
                          <option key={rate.code} value={rate.code}>
                            {rate.code} ({rate.name}) - rate: {rate.rate}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    onClick={() => handleExecuteFolioSettlement(bMatch.id)}
                    className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg mt-2"
                  >
                    Confirm Settle & Validate Stamp
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* POS THERMAL FISCALIZED RECEIPT MODAL */}
      {fiscalReceiptBooking && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white text-slate-900 border border-slate-205 rounded-lg p-5 w-full max-w-sm text-xs shadow-2xl relative space-y-4" style={{ fontFamily: 'monospace' }}>
            
            {/* Header thermal design ribbon */}
            <div className="text-center space-y-1 border-b border-dashed border-slate-350 pb-3">
              <div className="flex items-center justify-center gap-1.5 font-sans font-extrabold text-xs">
                <Building2 className="h-4 w-4 text-emerald-650" />
                THE CRESCENT RESORT
              </div>
              <p className="text-xs text-slate-500 font-bold">POINT OF SALE FISCAL CASH RECEIPT</p>
              <p className="text-[11px] text-slate-400">P.O.BOX 101844-00100, NAIVASHA, KENYA</p>
              <p className="text-[11px] text-slate-400">PIN: P051515281K | TEL: +254 750 099 220</p>
            </div>

            {/* Receipt metadata logs */}
            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span>RECEIPT NO:</span>
                <span className="font-bold">#POS-{generateFiscalCode('REC', fiscalReceiptBooking.id).slice(4)}</span>
              </div>
              <div className="flex justify-between">
                <span>DATE/TIME:</span>
                <span>{new Date().toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span>STATION ID:</span>
                <span className="font-bold">CRES-POS-TERM-05</span>
              </div>
              <div className="flex justify-between">
                <span>OPERATOR ID:</span>
                <span>CLERK-{role.toUpperCase()}</span>
              </div>
              <div className="flex justify-between border-t border-dashed mt-1 pt-1">
                <span>CUSTOMER:</span>
                <span className="font-bold">{fiscalReceiptBooking.guestName.toUpperCase()}</span>
              </div>
              <div className="flex justify-between">
                <span>SUITE/ROOM:</span>
                <span className="font-bold">{fiscalReceiptBooking.details.toUpperCase()}</span>
              </div>
            </div>

            {/* Receipt item ledger */}
            <div className="border-t border-b border-dashed border-slate-350 py-2 space-y-2 text-xs">
              <div className="flex justify-between font-bold text-[11px] text-slate-500">
                <span>Description QTY * Unit</span>
                <span>Value (USD)</span>
              </div>

              {/* Room stay accommodation charge */}
              <div className="flex justify-between items-start">
                <div className="space-y-0.5">
                  <span className="font-bold block text-slate-800">ACCOMMODATION SUITE RATE</span>
                  <span className="text-[11px] text-slate-455 block leading-none">1 Stay Units @ ${fiscalReceiptBooking.totalPriceUSD.toFixed(2)}</span>
                </div>
                <span>${fiscalReceiptBooking.totalPriceUSD.toFixed(2)}</span>
              </div>

              {/* Linked room POS items */}
              {orders.filter(o => o.guestBookingId === fiscalReceiptBooking.id).map(order => (
                <div key={order.id} className="flex justify-between items-start">
                  <div className="space-y-0.5">
                    <span className="font-bold block text-slate-800">ROOM ORDER: {order.orderNumber}</span>
                    <span className="text-[11px] text-slate-500 block leading-none">{order.items.length} items from {order.department}</span>
                  </div>
                  <span>${order.totalPriceUSD.toFixed(2)}</span>
                </div>
              ))}
            </div>

            {/* Calculations totals block */}
            <div className="space-y-1 text-[13px]">
              {(() => {
                const linked = orders.filter(o => o.guestBookingId === fiscalReceiptBooking.id);
                const posSum = linked.reduce((sum, o) => sum + o.totalPriceUSD, 0);
                const gross = fiscalReceiptBooking.totalPriceUSD + posSum;
                const vatable = gross / 1.16;
                const vat = gross - vatable;

                return (
                  <>
                    <div className="flex justify-between">
                      <span>VAT EXEMPT BASE:</span>
                      <span>$0.00</span>
                    </div>
                    <div className="flex justify-between">
                      <span>VATABLE BASE (16.0%):</span>
                      <span>${vatable.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>VAT TAX (16.0%):</span>
                      <span>${vat.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between border-t border-double pt-1.5 font-bold text-xs">
                      <span>NET FISCAL TOTAL:</span>
                      <span>${gross.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-emerald-800 font-bold">
                      <span>SETTLED IN HANDS:</span>
                      <span>${(fiscalReceiptBooking.payoutAmount || gross).toFixed(2)} CASH/CARD</span>
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Fiscal ESD signatures stamp box */}
            <div className="p-2 border border-slate-300 rounded-lg space-y-1.5 text-center text-[11px] bg-slate-50">
              <span className="text-slate-600 font-extrabold flex items-center justify-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-650" />
                FISCALIZED BY ESD SYSTEM
              </span>
              <div className="text-[11px] space-y-0.5 text-slate-500">
                <p className="font-bold">ETR DEVICE S/N: CRES-ESD-8902047M</p>
                <p className="font-bold">FISCAL SIGNATURE HASH:</p>
                <p className="text-[7.5px] text-slate-800 bg-white p-0.5 border border-slate-200">{generateFiscalCode('ESD-SIG', fiscalReceiptBooking.id)}</p>
              </div>
            </div>

            {/* Footer thank you message */}
            <div className="text-center !mt-4 space-y-1 pt-2 border-t border-dashed border-slate-350">
              <p className="text-[11px] font-bold">THANK YOU FOR YOUR PATRONAGE</p>
              <p className="text-[11px] text-slate-400">LEAVE A REVIEW ON YOUR NEXT COFFEE TAP</p>
            </div>

            {/* Dismiss floating action button */}
            <button 
              onClick={() => setFiscalReceiptBooking(null)}
              className="absolute -top-3.5 -right-3.5 p-1 bg-blue-600 text-white rounded-full border border-slate-800 hover:scale-105 transition-transform cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* A4 DIGITAL FISCALIZED INVOICE MODAL */}
      {fiscalInvoiceBooking && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white text-slate-800 rounded-lg p-6 w-full max-w-2xl font-sans relative shadow-2xl space-y-6">
            
            {/* Header section with brand and meta details */}
            <div className="flex justify-between items-start border-b pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-blue-600" />
                  <span className="text-md font-bold text-slate-900 leading-none">THE CRESCENT HOTEL & SPA</span>
                </div>
                <p className="text-xs text-slate-500 leading-tight">
                  Premium Hospitality, Conferences & Weddings Hub<br />
                  Central Naivasha Lakefront, Rift Valley, Kenya<br />
                  Direct accounts: invoice-desk@thecrescentresort.co.ke
                </p>
              </div>

              <div className="text-right space-y-1">
                <span className="text-[11px] font-bold bg-emerald-50 text-emerald-850 border border-emerald-200 px-2 py-0.5 rounded-lg">
                  ✓ Fiscalized Document
                </span>
                <h3 className="text-xs font-bold text-slate-900">TAX INVOICE: {generateFiscalCode('INV', fiscalInvoiceBooking.id).slice(0, 16)}</h3>
                <p className="text-xs text-slate-400">Date: {new Date().toLocaleDateString()}</p>
              </div>
            </div>

            {/* Address Information block */}
            <div className="grid grid-cols-2 gap-4 text-[11px]">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70 shadow-sm space-y-1">
                <span className="text-[11px] text-slate-450 block font-bold">Issuer / Supplier info:</span>
                <strong className="text-slate-800 block text-xs">The Crescent Lifestyle Limited</strong>
                <p className="text-slate-505 text-xs">
                  PIN Number: P051515281K<br />
                  VAT Registered: VAT-991824<br />
                  Virtual Terminal Office: TERM-05
                </p>
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70 shadow-sm space-y-1">
                <span className="text-[11px] text-slate-450 block font-bold">Bill-To Customer info:</span>
                <strong className="text-slate-800 block text-xs">{fiscalInvoiceBooking.guestName}</strong>
                <p className="text-slate-505 text-xs">
                  Email: {fiscalInvoiceBooking.guestEmail}<br />
                  Assigned suite: {fiscalInvoiceBooking.details} / Stay status: {fiscalInvoiceBooking.status}<br />
                  Registration Stay ID: {fiscalInvoiceBooking.id}
                </p>
              </div>
            </div>

            {/* Itemized Table */}
            <div className="space-y-1.5 text-xs">
              <h4 className="text-xs font-bold text-blue-850 block">Itemized hospitality & dining statements</h4>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-bold">
                      <th className="p-2">Line Service description</th>
                      <th className="p-2">Service Department</th>
                      <th className="p-2 text-right">Tax group</th>
                      <th className="p-2 text-right">Raw Amt (USD)</th>
                      <th className="p-2 text-right">Vatable Base</th>
                      <th className="p-2 text-right">Inclusive VAT (16%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-150 text-[11px] text-slate-705">
                    
                    {/* Accommodation rate */}
                    <tr>
                      <td className="p-2 leading-tight">
                        <strong className="text-slate-850 block font-sans">Accommodation Rate Stay Charges</strong>
                        <span className="text-[11px] text-slate-450 block">Dates: {fiscalInvoiceBooking.startDate} to {fiscalInvoiceBooking.endDate}</span>
                      </td>
                      <td className="p-2 text-xs font-bold">Accommodation</td>
                      <td className="p-2 text-right">A (16.0%)</td>
                      <td className="p-2 text-right">${fiscalInvoiceBooking.totalPriceUSD.toFixed(2)}</td>
                      <td className="p-2 text-right">${(fiscalInvoiceBooking.totalPriceUSD / 1.16).toFixed(2)}</td>
                      <td className="p-2 text-right">${(fiscalInvoiceBooking.totalPriceUSD - (fiscalInvoiceBooking.totalPriceUSD / 1.16)).toFixed(2)}</td>
                    </tr>

                    {/* Dining orders billed to room */}
                    {orders.filter(o => o.guestBookingId === fiscalInvoiceBooking.id).map(order => {
                      const vatable = order.totalPriceUSD / 1.16;
                      const vat = order.totalPriceUSD - vatable;
                      return (
                        <tr key={order.id}>
                          <td className="p-2">
                            <strong className="text-slate-850 block font-sans">Guest POS Dining: {order.orderNumber}</strong>
                            <span className="text-[11px] text-slate-450 block">Waitstaff: clerk-{order.waiterId} | {order.department}</span>
                          </td>
                          <td className="p-2 text-xs font-bold">{order.department}</td>
                          <td className="p-2 text-right">A (16.0%)</td>
                          <td className="p-2 text-right">${order.totalPriceUSD.toFixed(2)}</td>
                          <td className="p-2 text-right">${vatable.toFixed(2)}</td>
                          <td className="p-2 text-right">${vat.toFixed(2)}</td>
                        </tr>
                      );
                    })}

                  </tbody>
                </table>
              </div>
            </div>

            {/* Calculations summaries and ETR Seals */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* Seals info */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-205 space-y-2 text-xs leading-normal">
                <span className="text-slate-800 font-extrabold block flex items-center gap-1">
                  <ShieldCheck className="h-4 w-4 text-emerald-650" />
                  Digital ETR Stamp & Seal Certificate
                </span>
                <p className="text-slate-555">
                  This transaction is fully fiscalized of hospitality VAT. Tax audit files submitted directly onto public KRA revenue repositories.
                </p>
                <div className="bg-white p-1.5 border border-slate-200 text-[11px] rounded-lg space-y-0.5 text-slate-600 leading-tight">
                  <p>ETR S/N: CRES-ESD-8902047M</p>
                  <p className="font-bold text-slate-850">FISCAL HASH: {generateFiscalCode('INVSIG', fiscalInvoiceBooking.id)}</p>
                </div>
              </div>

              {/* invoice mathematics summaries */}
              {(() => {
                const linked = orders.filter(o => o.guestBookingId === fiscalInvoiceBooking.id);
                const posSum = linked.reduce((sum, o) => sum + o.totalPriceUSD, 0);
                const gross = fiscalInvoiceBooking.totalPriceUSD + posSum;
                const vatable = gross / 1.16;
                const vat = gross - vatable;

                return (
                  <div className="bg-blue-600 text-white p-3.5 rounded-lg space-y-1 text-[11.5px]">
                    <div className="flex justify-between py-1 border-b border-slate-800/60 text-[13px]">
                      <span className="text-slate-400">Total Net Base:</span>
                      <span className="font-bold">${vatable.toPrecision(7)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-800/60 text-[13px]">
                      <span className="text-slate-400">Total 16% VAT:</span>
                      <span className="font-bold">${vat.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-800/60 text-[13px]">
                      <span className="text-slate-400">Loyalty Discount:</span>
                      <span className="text-blue-400 font-bold">-$0.00</span>
                    </div>
                    <div className="flex justify-between pt-2 text-xs font-bold">
                      <span className="text-slate-300">TOTAL AMOUNT DUPLICATE:</span>
                      <span className="text-blue-400 text-sm">${gross.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-[13px] text-blue-350 font-bold">
                      <span className="text-slate-400 font-normal">Active Paid allocation:</span>
                      <span>${(fiscalInvoiceBooking.payoutAmount || gross).toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Actions button strip */}
            <div className="flex justify-between items-center pt-2.5 border-t">
              <span className="text-xs text-slate-450">Certified Document printout index #330190544</span>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    window.print();
                    onAddMessage(`Formatted ledger printed command sent onto default paper spool.`);
                  }}
                  className="px-4 py-2 text-[13px] font-bold text-white bg-blue-600 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  Print Invoice
                </button>
                <button
                  onClick={() => setFiscalInvoiceBooking(null)}
                  className="px-4 py-2 text-[13px] font-bold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Close Viewer
                </button>
              </div>
            </div>

            {/* Dismiss floating action button */}
            <button 
              onClick={() => setFiscalInvoiceBooking(null)}
              className="absolute -top-3.5 -right-3.5 p-1 bg-blue-600 text-white rounded-full border border-slate-800 hover:scale-105 transition-transform cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
