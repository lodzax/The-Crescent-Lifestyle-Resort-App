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
  const [filterStatus, setFilterStatus] = useState<'All' | 'Confirmed' | 'Completed' | 'Pending'>('All');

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

  // Filter the ledger rows
  const filteredRows = useMemo(() => {
    return guestsLedgerRows.filter(row => {
      const matchSearch = row.booking.guestName.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          row.booking.details.toLowerCase().includes(searchTerm.toLowerCase());
      const matchStatus = filterStatus === 'All' ? true : row.booking.status === filterStatus;
      return matchSearch && matchStatus;
    });
  }, [guestsLedgerRows, searchTerm, filterStatus]);

  // Settle individual guest folio
  const handleExecuteFolioSettlement = (bookingId: string) => {
    onSettleWholeFolio(bookingId, fiscalInvoiceSettleMethod, fiscalInvoiceSettleCurrency);
    onAddMessage(`Folio for reservation ${bookingId} fully settled and fiscalized invoice generated.`);
    setSettlementBookingId(null);
  };

  return (
    <div className="space-y-4 font-sans text-slate-800">
      
      {/* Header operations descriptor */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-1.5 border-b border-slate-205">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900">Guest Folio & Suite Ledger</h2>
          <p className="text-[10px] text-slate-505 font-mono">Real-time room accommodations, restaurant folio postings, and virtual ETR audit synchronization</p>
        </div>
        <div className="bg-slate-900 text-white font-mono text-[9px] px-2 py-1 rounded font-bold border border-slate-950 flex items-center gap-1">
          <ShieldCheck className="h-3.5 w-3.5 text-teal-400" />
          ETR INTERNAL DEVICE: ONLINE - ACTIVE (#CR-ESD-991A)
        </div>
      </div>

      {/* High-density executive statistics summary boards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div id="metric-active-guests" className="p-3 bg-white rounded border border-slate-205 flex items-center justify-between shadow-xs">
          <div className="space-y-0.5">
            <span className="text-[10px] uppercase font-mono font-bold text-slate-450 block">In-House Stays</span>
            <span className="text-2xl font-bold tracking-tight text-slate-900 font-mono">{metrics.activeCheckIns} Guests</span>
          </div>
          <div className="p-2.5 bg-teal-50 text-teal-700 rounded-sm">
            <Users className="h-4 w-4" />
          </div>
        </div>

        <div id="metric-total-collected" className="p-3 bg-white rounded border border-slate-205 flex items-center justify-between shadow-xs">
          <div className="space-y-0.5">
            <span className="text-[10px] uppercase font-mono font-bold text-slate-450 block">Cumulative Receipts</span>
            <span className="text-2xl font-bold tracking-tight text-teal-700 font-mono">${metrics.totalCollectedUSD.toLocaleString(undefined, {minimumFractionDigits: 1})}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-sm">
            <CheckCircle2 className="h-4 w-4" />
          </div>
        </div>

        <div id="metric-outstanding-balance" className="p-3 bg-white rounded border border-slate-205 flex items-center justify-between shadow-xs">
          <div className="space-y-0.5">
            <span className="text-[10px] uppercase font-mono font-bold text-slate-450 block">Floating Outstanding</span>
            <span className="text-2xl font-bold tracking-tight text-amber-650 font-mono">${metrics.outstandingFolioUSD.toLocaleString(undefined, {minimumFractionDigits: 1})}</span>
          </div>
          <div className="p-2.5 bg-amber-50 text-amber-700 rounded-sm">
            <ClipboardList className="h-4 w-4" />
          </div>
        </div>
      </div>

      {/* Control panel search bar */}
      <div className="bg-white p-3 rounded border border-slate-205 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between shadow-xs">
        <div className="flex-1 relative">
          <input 
            type="text"
            placeholder="Filter guest registry by name, room allocation..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full text-xs p-2 pl-9 rounded border border-slate-205 bg-slate-50 focus:outline-none focus:bg-white font-mono"
          />
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono font-bold text-slate-450 uppercase flex items-center gap-1">
            <Filter className="h-3 w-3" /> Filter:
          </span>
          <div className="flex bg-slate-100 p-0.5 rounded border border-slate-205">
            {(['All', 'Confirmed', 'Completed', 'Pending'] as const).map(st => (
              <button
                key={st}
                onClick={() => setFilterStatus(st)}
                className={`px-2.5 py-1 text-[10px] font-mono font-bold uppercase rounded ${
                  filterStatus === st 
                    ? 'bg-slate-900 text-white' 
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                }`}
              >
                {st === 'Confirmed' ? 'Checked-In' : st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main split grid: Ledger table on left / selected checkout folio specs on right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        
        {/* Ledger logs on left */}
        <div className="lg:col-span-8 bg-white border border-slate-205 rounded p-3 space-y-3 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 pb-1.5 border-b border-slate-100 flex items-center gap-1.5">
            <Bookmark className="h-4 w-4 text-teal-650" /> Resident Folios Index
          </h3>
          
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] text-left">
              <thead>
                <tr className="bg-slate-50 text-slate-500 font-mono uppercase text-[9px] font-bold border-b border-slate-200">
                  <th className="p-2.5">Guest & room Allocation</th>
                  <th className="p-2.5">dates Stay</th>
                  <th className="p-2.5 text-right">Accommodation</th>
                  <th className="p-2.5 text-right">POS folio</th>
                  <th className="p-2.5 text-right font-bold">Aggregate</th>
                  <th className="p-2.5 text-right text-emerald-700">Settled</th>
                  <th className="p-2.5 text-right text-amber-700">Due Balance</th>
                  <th className="p-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 font-mono">
                      No active guest folios resolved under selected metrics.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map(({ booking, linkedOrders, posChargesSum, totalAccrued, settledAmount, balanceDue }) => {
                    const isSelected = selectedBookingId === booking.id;
                    return (
                      <tr 
                        key={booking.id}
                        onClick={() => setSelectedBookingId(isSelected ? null : booking.id)}
                        className={`hover:bg-slate-55/65 transition-colors cursor-pointer ${
                          isSelected ? 'bg-slate-50' : ''
                        }`}
                      >
                        <td className="p-2.5 space-y-0.5">
                          <strong className="text-slate-850 block">{booking.guestName}</strong>
                          <span className="text-[10px] font-mono font-bold text-teal-700 block bg-teal-50/50 border border-teal-100 px-1 py-0.2 rounded w-fit capitalize">
                            {booking.details}
                          </span>
                        </td>
                        <td className="p-2.5 font-mono text-[10px] text-slate-500">
                          {booking.startDate} to {booking.endDate}
                        </td>
                        <td className="p-2.5 font-mono text-right text-slate-700">
                          ${booking.totalPriceUSD.toLocaleString()}
                        </td>
                        <td className="p-2.5 font-mono text-right text-slate-600">
                          ${posChargesSum === 0 ? '0.00' : posChargesSum.toLocaleString(undefined, {minimumFractionDigits: 2})}
                          {linkedOrders.length > 0 && (
                            <span className="text-[8px] block opacity-80 text-teal-650 font-bold">({linkedOrders.length} bills)</span>
                          )}
                        </td>
                        <td className="p-2.5 font-mono text-right font-bold text-slate-900">
                          ${totalAccrued.toLocaleString(undefined, {minimumFractionDigits: 2})}
                        </td>
                        <td className="p-2.5 font-mono text-right text-emerald-700 font-bold">
                          ${settledAmount.toLocaleString(undefined, {minimumFractionDigits: 2})}
                        </td>
                        <td className="p-2.5 font-mono text-right text-amber-700 font-bold">
                          ${balanceDue === 0 ? '0.00' : balanceDue.toLocaleString(undefined, {minimumFractionDigits: 2})}
                        </td>
                        <td className="p-2.5 text-center">
                          <span className={`text-[8px] font-mono font-bold px-1.5 py-0.5 rounded border uppercase ${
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

        {/* Selected guest breakdown card on right */}
        <div id="folio-breakdown-panel" className="lg:col-span-4 bg-white border border-slate-205 rounded p-3 space-y-4 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 pb-1.5 border-b border-slate-100 flex items-center gap-1.5">
            <Receipt className="h-4 w-4 text-emerald-600" /> Folio Bill Settlement
          </h3>

          {selectedBookingId === null ? (
            <div className="py-12 text-center text-slate-400 border border-dashed border-slate-205 rounded-sm">
              <Bookmark className="h-8 w-8 text-slate-200 mx-auto mb-2" />
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-slate-500">Pick a Resident</p>
              <p className="text-[10px] text-slate-450 px-4 mt-1 font-mono">Select a guest row from the resident index on the left to review itemized charges and trigger fiscalized billing modules.</p>
            </div>
          ) : (
            (() => {
              const row = guestsLedgerRows.find(r => r.booking.id === selectedBookingId);
              if (!row) return null;
              const { booking, linkedOrders, posChargesSum, totalAccrued, settledAmount, balanceDue } = row;

              return (
                <div className="space-y-4 animate-fade-in text-xs">
                  
                  {/* Guest Stay Metadata */}
                  <div className="bg-slate-50 p-2.5 rounded border border-slate-200 space-y-1.5">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-bold text-slate-900">{booking.guestName}</h4>
                        <span className="text-[10px] font-mono text-slate-500">{booking.guestEmail}</span>
                      </div>
                      <span className={`text-[8px] font-mono font-bold px-1 rounded uppercase ${
                        booking.status === 'Confirmed' ? 'bg-teal-50 text-teal-700 border border-teal-200' : 'bg-slate-100 text-slate-600'
                      }`}>
                        In-House: {booking.details}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 flex justify-between pt-1 border-t border-slate-200">
                      <span>Stay Period: {booking.startDate} / {booking.endDate}</span>
                    </div>
                  </div>

                  {/* Itemized Folio Items */}
                  <div className="space-y-1.5">
                    <h4 className="text-[9px] font-bold font-mono text-slate-450 uppercase uppercase tracking-wider block">Itemized Folio Ledger</h4>
                    <div className="border border-slate-150 rounded divide-y divide-slate-100 overflow-hidden">
                      
                      {/* Accommodation rate */}
                      <div className="p-2 hover:bg-slate-50 flex justify-between items-center bg-white">
                        <div className="space-y-0.5">
                          <span className="font-bold block text-slate-800">Accommodation Service Rate</span>
                          <span className="text-[9px] font-mono text-slate-500 flex items-center gap-1 capitalize">
                            <Building2 className="h-3 w-3 text-slate-400" /> Suite Rent ({booking.details})
                          </span>
                        </div>
                        <span className="font-bold font-mono text-slate-900">${booking.totalPriceUSD.toFixed(2)}</span>
                      </div>

                      {/* POS Room services */}
                      {linkedOrders.map(order => (
                        <div key={order.id} className="p-2 hover:bg-slate-50 flex justify-between items-center bg-white font-mono">
                          <div className="space-y-0.5 font-sans">
                            <span className="font-bold block text-slate-850">Dining Ticket charges</span>
                            <span className="text-[9px] font-mono text-slate-450 flex items-center gap-1 uppercase text-[8.5px]">
                              {order.orderNumber} ({order.department})
                            </span>
                          </div>
                          <span className="font-bold font-mono text-slate-700">${order.totalPriceUSD.toFixed(2)}</span>
                        </div>
                      ))}

                      {/* If no pos orders exist */}
                      {linkedOrders.length === 0 && (
                        <div className="p-2 text-center text-slate-450 italic font-mono text-[9px] bg-slate-50/50">
                          No active room service/dining tabs charged to this guest.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Balances summary display */}
                  <div className="bg-slate-900 p-3 rounded-md text-white font-mono space-y-1.5">
                    <div className="flex justify-between items-center text-[10px]">
                      <span className="text-slate-400">Total Accrued Folio</span>
                      <span className="font-bold text-slate-100">${totalAccrued.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center text-[10px]">
                      <span className="text-slate-400">Total Paid Settlement</span>
                      <span className="font-bold text-emerald-400">+${settledAmount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t border-slate-800 text-xs">
                      <span className="text-slate-300 font-bold">Outstanding Balance</span>
                      <span className="font-extrabold text-teal-450 text-sm">${balanceDue.toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Actions matrix */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <h4 className="text-[9px] font-bold font-mono text-slate-450 uppercase tracking-widest block">Fiscal Command Actions</h4>
                    
                    <div className="grid grid-cols-2 gap-2">
                      
                      {/* View Fiscal ETR Receipt */}
                      <button
                        onClick={() => {
                          setFiscalReceiptBooking(booking);
                          onAddMessage(`Triggered on-screen ETR POS Fiscalized Cash Receipt viewer for ${booking.guestName}.`);
                        }}
                        className="p-2 border border-slate-205 bg-slate-50 font-bold hover:bg-slate-100 rounded text-[10px] font-mono flex items-center justify-center gap-1 text-slate-800"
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
                        className="p-2 border border-slate-205 bg-slate-50 font-bold hover:bg-slate-100 rounded text-[10px] font-mono flex items-center justify-center gap-1 text-slate-800"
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
                        className="w-full py-2 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white font-bold leading-tight uppercase font-mono tracking-wider rounded border border-emerald-650 flex items-center justify-center gap-1 shadow-sm mt-3"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-100" />
                        Settle Guest Balance on POS
                      </button>
                    ) : (
                      <div className="p-2 bg-emerald-50 border border-emerald-200 rounded text-emerald-800 text-[10px] font-mono font-bold text-center flex items-center justify-center gap-1">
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
          <div className="bg-white rounded border border-slate-202 p-4 w-full max-w-sm" style={{ boxSizing: 'border-box' }}>
            <div className="flex justify-between items-center pb-2 border-b mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Settle Outstanding Folio Balance</h3>
              <button onClick={() => setSettlementBookingId(null)} className="p-1 hover:bg-slate-100 text-slate-550 rounded">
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
                  <div className="p-2.5 bg-slate-50 border rounded text-[11px]">
                    <span className="text-slate-505 block font-mono">Resident Folio:</span>
                    <strong className="text-slate-800 block text-xs font-bold">{bMatch.guestName} ({bMatch.details})</strong>
                    <div className="flex justify-between mt-2 pt-1 border-t border-dashed">
                      <span>Accrued Accommodations:</span>
                      <span className="font-mono">${bMatch.totalPriceUSD.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Accrued Dining tabs:</span>
                      <span className="font-mono">${posSum.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-teal-850 mt-1">
                      <span>Net Balance to pay (USD):</span>
                      <span className="font-mono text-sm">${balanceDue.toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Cash desk configuration */}
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono font-bold text-slate-500 block uppercase">Settlement payment Mode</label>
                      <select
                        value={fiscalInvoiceSettleMethod}
                        onChange={e => setFiscalInvoiceSettleMethod(e.target.value as any)}
                        className="w-full text-xs p-1.5 rounded border border-slate-250 bg-white font-mono"
                      >
                        <option value="Cash">Cash (Terminal Desk)</option>
                        <option value="Card">Visa/Mastercard Terminal</option>
                        <option value="Bank Transfer">Central Bank Transfer Wire</option>
                        <option value="Mobile Pay">M-Pesa Mobile Pay Gateway</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-mono font-bold text-slate-500 block uppercase">Billing currency Choice</label>
                      <select
                        value={fiscalInvoiceSettleCurrency}
                        onChange={e => setFiscalInvoiceSettleCurrency(e.target.value as any)}
                        className="w-full text-xs p-1.5 rounded border border-slate-250 bg-white font-mono"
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
                    className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded uppercase tracking-wide font-mono mt-2"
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
          <div className="bg-white text-slate-900 border border-slate-205 rounded p-5 w-full max-w-sm font-mono text-xs shadow-2xl relative space-y-4" style={{ fontFamily: 'monospace' }}>
            
            {/* Header thermal design ribbon */}
            <div className="text-center space-y-1 border-b border-dashed border-slate-350 pb-3">
              <div className="flex items-center justify-center gap-1.5 font-sans font-extrabold text-xs tracking-wider uppercase">
                <Building2 className="h-4 w-4 text-emerald-650" />
                THE CRESCENT RESORT
              </div>
              <p className="text-[10px] text-slate-500 font-bold uppercase">POINT OF SALE FISCAL CASH RECEIPT</p>
              <p className="text-[8.5px] text-slate-400">P.O.BOX 101844-00100, NAIVASHA, KENYA</p>
              <p className="text-[8.5px] text-slate-400">PIN: P051515281K | TEL: +254 750 099 220</p>
            </div>

            {/* Receipt metadata logs */}
            <div className="space-y-1 text-[9.5px]">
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
            <div className="border-t border-b border-dashed border-slate-350 py-2 space-y-2 text-[10px]">
              <div className="flex justify-between font-bold text-[9px] text-slate-500 uppercase">
                <span>Description QTY * Unit</span>
                <span>Value (USD)</span>
              </div>

              {/* Room stay accommodation charge */}
              <div className="flex justify-between items-start">
                <div className="space-y-0.5">
                  <span className="font-bold block text-slate-800">ACCOMMODATION SUITE RATE</span>
                  <span className="text-[8px] text-slate-455 block leading-none">1 Stay Units @ ${fiscalReceiptBooking.totalPriceUSD.toFixed(2)}</span>
                </div>
                <span>${fiscalReceiptBooking.totalPriceUSD.toFixed(2)}</span>
              </div>

              {/* Linked room POS items */}
              {orders.filter(o => o.guestBookingId === fiscalReceiptBooking.id).map(order => (
                <div key={order.id} className="flex justify-between items-start">
                  <div className="space-y-0.5">
                    <span className="font-bold block text-slate-800">ROOM ORDER: {order.orderNumber}</span>
                    <span className="text-[8.5px] text-slate-500 block leading-none">{order.items.length} items from {order.department}</span>
                  </div>
                  <span>${order.totalPriceUSD.toFixed(2)}</span>
                </div>
              ))}
            </div>

            {/* Calculations totals block */}
            <div className="space-y-1 text-[10.5px]">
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
                    <div className="flex justify-between text-[10px] text-emerald-800 font-bold">
                      <span>SETTLED IN HANDS:</span>
                      <span>${(fiscalReceiptBooking.payoutAmount || gross).toFixed(2)} CASH/CARD</span>
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Fiscal ESD signatures stamp box */}
            <div className="p-2 border border-slate-300 rounded space-y-1.5 text-center text-[9px] bg-slate-50">
              <span className="text-slate-600 font-extrabold uppercase tracking-wide flex items-center justify-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-650" />
                FISCALIZED BY ESD SYSTEM
              </span>
              <div className="text-[8px] space-y-0.5 text-slate-500">
                <p className="font-bold">ETR DEVICE S/N: CRES-ESD-8902047M</p>
                <p className="font-bold">FISCAL SIGNATURE HASH:</p>
                <p className="text-[7.5px] font-mono text-slate-800 bg-white p-0.5 border border-slate-200 uppercase tracking-widest">{generateFiscalCode('ESD-SIG', fiscalReceiptBooking.id)}</p>
              </div>
            </div>

            {/* Footer thank you message */}
            <div className="text-center !mt-4 space-y-1 pt-2 border-t border-dashed border-slate-350">
              <p className="text-[9.5px] font-bold">THANK YOU FOR YOUR PATRONAGE</p>
              <p className="text-[8.5px] text-slate-400">LEAVE A REVIEW ON YOUR NEXT COFFEE TAP</p>
            </div>

            {/* Dismiss floating action button */}
            <button 
              onClick={() => setFiscalReceiptBooking(null)}
              className="absolute -top-3.5 -right-3.5 p-1 bg-slate-900 text-white rounded-full border border-slate-800 hover:scale-105 transition-transform cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* A4 DIGITAL FISCALIZED INVOICE MODAL */}
      {fiscalInvoiceBooking && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white text-slate-800 rounded p-6 w-full max-w-2xl font-sans relative shadow-2xl space-y-6">
            
            {/* Header section with brand and meta details */}
            <div className="flex justify-between items-start border-b pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-teal-600" />
                  <span className="text-md font-bold uppercase tracking-wider text-slate-900 leading-none">THE CRESCENT HOTEL & SPA</span>
                </div>
                <p className="text-[10px] text-slate-500 font-mono leading-tight">
                  Premium Hospitality, Conferences & Weddings Hub<br />
                  Central Naivasha Lakefront, Rift Valley, Kenya<br />
                  Direct accounts: invoice-desk@thecrescentresort.co.ke
                </p>
              </div>

              <div className="text-right space-y-1">
                <span className="text-[9px] font-bold bg-emerald-50 text-emerald-850 border border-emerald-200 px-2 py-0.5 rounded uppercase">
                  ✓ Fiscalized Document
                </span>
                <h3 className="text-xs font-bold text-slate-900 font-mono uppercase">TAX INVOICE: {generateFiscalCode('INV', fiscalInvoiceBooking.id).slice(0, 16)}</h3>
                <p className="text-[10px] text-slate-400 font-mono">Date: {new Date().toLocaleDateString()}</p>
              </div>
            </div>

            {/* Address Information block */}
            <div className="grid grid-cols-2 gap-4 text-[11px]">
              <div className="bg-slate-50 p-3 rounded border border-slate-200 space-y-1">
                <span className="text-[9px] font-mono text-slate-450 block uppercase font-bold">Issuer / Supplier info:</span>
                <strong className="text-slate-800 block text-xs">The Crescent Resort Limited</strong>
                <p className="text-slate-505 font-mono text-[10px]">
                  PIN Number: P051515281K<br />
                  VAT Registered: VAT-991824<br />
                  Virtual Terminal Office: TERM-05
                </p>
              </div>

              <div className="bg-slate-50 p-3 rounded border border-slate-200 space-y-1">
                <span className="text-[9px] font-mono text-slate-450 block uppercase font-bold">Bill-To Customer info:</span>
                <strong className="text-slate-800 block text-xs">{fiscalInvoiceBooking.guestName}</strong>
                <p className="text-slate-505 font-mono text-[10px]">
                  Email: {fiscalInvoiceBooking.guestEmail}<br />
                  Assigned suite: {fiscalInvoiceBooking.details} / Stay status: {fiscalInvoiceBooking.status}<br />
                  Registration Stay ID: {fiscalInvoiceBooking.id}
                </p>
              </div>
            </div>

            {/* Itemized Table */}
            <div className="space-y-1.5 text-xs">
              <h4 className="text-[10px] font-bold font-mono text-teal-850 uppercase tracking-wider block">Itemized hospitality & dining statements</h4>
              <div className="border border-slate-200 rounded overflow-hidden">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 font-mono text-slate-500 uppercase text-[9px] font-bold">
                      <th className="p-2">Line Service description</th>
                      <th className="p-2">Service Department</th>
                      <th className="p-2 text-right">Tax group</th>
                      <th className="p-2 text-right">Raw Amt (USD)</th>
                      <th className="p-2 text-right">Vatable Base</th>
                      <th className="p-2 text-right">Inclusive VAT (16%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-150 font-mono text-[11px] text-slate-705">
                    
                    {/* Accommodation rate */}
                    <tr>
                      <td className="p-2 leading-tight">
                        <strong className="text-slate-850 block font-sans">Accommodation Rate Stay Charges</strong>
                        <span className="text-[9px] text-slate-450 block font-mono">Dates: {fiscalInvoiceBooking.startDate} to {fiscalInvoiceBooking.endDate}</span>
                      </td>
                      <td className="p-2 uppercase text-[10px] font-bold">Accommodation</td>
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
                            <span className="text-[9px] text-slate-450 block font-mono">Waitstaff: clerk-{order.waiterId} | {order.department}</span>
                          </td>
                          <td className="p-2 uppercase text-[10px] font-bold">{order.department}</td>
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
              <div className="p-3 bg-slate-50 rounded border border-slate-205 space-y-2 text-[10px] font-mono leading-normal">
                <span className="text-slate-800 font-extrabold uppercase tracking-wide block flex items-center gap-1">
                  <ShieldCheck className="h-4 w-4 text-emerald-650" />
                  Digital ETR Stamp & Seal Certificate
                </span>
                <p className="text-slate-555">
                  This transaction is fully fiscalized of hospitality VAT. Tax audit files submitted directly onto public KRA revenue repositories.
                </p>
                <div className="bg-white p-1.5 border border-slate-200 text-[8.5px] rounded space-y-0.5 text-slate-600 leading-tight">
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
                  <div className="bg-slate-900 text-white p-3.5 rounded space-y-1 font-mono text-[11.5px]">
                    <div className="flex justify-between py-1 border-b border-slate-800/60 text-[10.5px]">
                      <span className="text-slate-400">Total Net Base:</span>
                      <span className="font-bold">${vatable.toPrecision(7)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-800/60 text-[10.5px]">
                      <span className="text-slate-400">Total 16% VAT:</span>
                      <span className="font-bold">${vat.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-800/60 text-[10.5px]">
                      <span className="text-slate-400">Loyalty Discount:</span>
                      <span className="text-teal-400 font-bold">-$0.00</span>
                    </div>
                    <div className="flex justify-between pt-2 text-xs font-bold font-mono">
                      <span className="text-slate-300">TOTAL AMOUNT DUPLICATE:</span>
                      <span className="text-teal-400 text-sm">${gross.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-[10.5px] text-teal-350 font-bold">
                      <span className="text-slate-400 font-normal">Active Paid allocation:</span>
                      <span>${(fiscalInvoiceBooking.payoutAmount || gross).toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Actions button strip */}
            <div className="flex justify-between items-center pt-2.5 border-t">
              <span className="text-[10px] text-slate-450 font-mono">Certified Document printout index #330190544</span>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    window.print();
                    onAddMessage(`Formatted ledger printed command sent onto default paper spool.`);
                  }}
                  className="px-4 py-2 font-mono text-[10.5px] font-bold text-white bg-slate-900 rounded hover:bg-slate-800 cursor-pointer"
                >
                  Print Invoice
                </button>
                <button
                  onClick={() => setFiscalInvoiceBooking(null)}
                  className="px-4 py-2 font-mono text-[10.5px] font-bold text-slate-700 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                >
                  Close Viewer
                </button>
              </div>
            </div>

            {/* Dismiss floating action button */}
            <button 
              onClick={() => setFiscalInvoiceBooking(null)}
              className="absolute -top-3.5 -right-3.5 p-1 bg-slate-900 text-white rounded-full border border-slate-800 hover:scale-105 transition-transform cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
