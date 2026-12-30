import React, { useState, useMemo, useEffect } from 'react';
import { Search as SearchIcon, X as XIcon } from 'lucide-react';
import { 
  Receipt, 
  User, 
  Layers, 
  DollarSign, 
  Sparkles, 
  Send, 
  Plus, 
  CheckCircle, 
  CheckCircle2, 
  FileText, 
  Download, 
  Trash2, 
  RefreshCcw, 
  CreditCard,
  Building2,
  BellRing
} from 'lucide-react';
import { BillingInvoice, CurrencyType, OperationalRole, GuestBooking } from '../types';
import { currencyRates } from '../data';
import { billedIn, formatAmount, invoiceAmounts, invoiceCurrency } from '../invoiceMoney';
import { effectiveVatRate, invoiceTotals, invoiceVatRate } from '../vat';
import { uid } from '../utils';
import * as XLSX from 'xlsx';
import { buildInvoicePdf, buildInvoiceWorkbook } from '../invoiceExport';
import CompanyDetails from './CompanyDetails';
import TenderPanel from './TenderPanel';
import { paidEarlier } from '../folio';
import { LOGO_BW } from '../logo';
import { cents } from '../saleMoney';
import { tillCurrencies } from '../currencies';
import { CompanySettings } from '../company';

interface BillingProps {
  company: CompanySettings;
  invoices: BillingInvoice[];
  bookings: GuestBooking[];
  role: OperationalRole;
  onPayInvoice: (id: string, method: string, cash?: { amountTendered: number; changeDue: number }) => void;
  onSetCurrency: (id: string, currency: CurrencyType) => void;
  onAddInvoice: (invoice: BillingInvoice) => void;
  onTriggerNotificationLog: (log: any) => void;
  onAddMessage: (msg: string) => void;
}

export default function Billing({ 
  company,
  invoices, 
  bookings, 
  role, 
  onPayInvoice, 
  onSetCurrency,
  onAddInvoice,
  onTriggerNotificationLog,
  onAddMessage
}: BillingProps) {
  const rates = currencyRates(company);
  // State
  const [selectedId, setSelectedId] = useState(invoices[0]?.id || '');
  const selectedInvoice = invoices.find(i => i.id === selectedId) || null;
  const setSelectedInvoice = (invoice: BillingInvoice | null) => setSelectedId(invoice?.id || '');
  const [draftCurrency, setDraftCurrency] = useState<CurrencyType>('USD');
  const [methodChoice, setMethodChoice] = useState<'Cash' | 'Card' | 'Bank Transfer' | 'Mobile Pay'>('Card');
  
  // Custom draft builder
  const [showInvoiceForm, setShowInvoiceForm] = useState(false);

  // Live search & filters (same as the Dashboard roster; status = invoice payment status)
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [facilityFilter, setFacilityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const bookingFor = (inv: BillingInvoice) => bookings.find(b => b.id === inv.guestBookingId);
  const deptOptions = useMemo(() => Array.from(new Set(bookings.map(b => b.bookingType))).sort(), [bookings]);
  const facilityOptions = useMemo(
    () => Array.from(new Set(bookings.filter(b => deptFilter === 'All' || b.bookingType === deptFilter).map(b => b.details))).sort(),
    [bookings, deptFilter]
  );
  const isFiltering = searchTerm.trim() !== '' || deptFilter !== 'All' || facilityFilter !== 'All' || statusFilter !== 'All';
  const clearFilters = () => { setSearchTerm(''); setDeptFilter('All'); setFacilityFilter('All'); setStatusFilter('All'); };
  const selectCls = (active: boolean) =>
    `text-sm py-2 px-2.5 rounded-lg border cursor-pointer focus:outline-none focus:ring-2 focus:ring-rose-300 ${active ? 'border-rose-400 bg-rose-50 text-rose-700 font-medium' : 'border-slate-200 bg-white text-slate-700'}`;

  const filteredInvoices = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return invoices.filter(inv => {
      const b = bookingFor(inv);
      return (deptFilter === 'All' || b?.bookingType === deptFilter) &&
        (facilityFilter === 'All' || b?.details === facilityFilter) &&
        (statusFilter === 'All' || inv.paymentStatus === statusFilter) &&
        (!q || [inv.invoiceNumber, inv.guestName, inv.guestEmail, inv.paymentStatus, b?.details, b?.bookingType, b?.id]
          .some(v => (v || '').toLowerCase().includes(q)));
    });
  }, [invoices, bookings, searchTerm, deptFilter, facilityFilter, statusFilter]);

  // Keep the detail panel in sync: if the open invoice is filtered out, show the first match instead
  useEffect(() => {
    if (!selectedInvoice || !filteredInvoices.some(i => i.id === selectedInvoice.id)) {
      setSelectedInvoice(filteredInvoices[0] || null);
    }
  }, [filteredInvoices]);
  const [inviteeName, setInviteeName] = useState('');
  const [inviteeEmail, setInviteeEmail] = useState('');
  const [selectedBookingLedgerId, setSelectedBookingLedgerId] = useState('');
  const [draftItems, setDraftItems] = useState<{ description: string; amountUSD: number; source: any }[]>([
    { description: 'Royal Crescent Accommodation Suite Rate', amountUSD: 500, source: 'Booking' }
  ]);

  // Form helpers
  const handleAddDraftItemRow = () => {
    setDraftItems([...draftItems, { description: 'Extra amenity service charge', amountUSD: 50, source: 'Extra Service' }]);
  };

  const handleUpdateDraftItem = (index: number, field: string, value: any) => {
    setDraftItems(draftItems.map((item, i) => {
      if (i === index) {
        return { ...item, [field]: field === 'amountUSD' ? parseFloat(value) || 0 : value };
      }
      return item;
    }));
  };

  const handleRemoveDraftItem = (index: number) => {
    setDraftItems(draftItems.filter((_, i) => i !== index));
  };

  // Compile booking room ledger automatically
  const handleAutoLoadBookingLedger = (bookingId: string) => {
    setSelectedBookingLedgerId(bookingId);
    const bookingMatch = bookings.find(b => b.id === bookingId);
    if (bookingMatch) {
      setInviteeName(bookingMatch.guestName);
      setInviteeEmail(bookingMatch.guestEmail);
      setDraftCurrency(rates.some(r => r.code === bookingMatch.currencyCharged) ? bookingMatch.currencyCharged : 'USD');
      
      // Auto build items based on booking values! Deep integrated billing.
      const initialItems = [
        { description: `Accommodation / Event Booking: ${bookingMatch.bookingType} (${bookingMatch.details})`, amountUSD: bookingMatch.totalPriceUSD, source: 'Booking' as const }
      ];
      setDraftItems(initialItems);
    }
  };

  // Create Invoice draft
  const handleCreateDraftInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteeName || !inviteeEmail || draftItems.length === 0) {
      alert("Please configure recipient name, email and billing items.");
      return;
    }

    const subtotal = draftItems.reduce((sum, item) => sum + item.amountUSD, 0);
    const totals = invoiceTotals(subtotal, effectiveVatRate(company));

    const newInvoice: BillingInvoice = {
      id: uid('INV'),
      invoiceNumber: `INV-CRES-2026-000${invoices.length + 1}`,
      guestBookingId: selectedBookingLedgerId || undefined,
      guestName: inviteeName,
      guestEmail: inviteeEmail,
      items: draftItems,
      ...totals,
      discountUSD: 0,
      currencySelected: 'USD',
      convertedTotal: totals.totalUSD,
      paymentMethod: 'Card',
      paymentStatus: 'Draft',
      notifiedStatus: 'Not Sent',
      timestamp: new Date().toISOString()
    };

    onAddInvoice(billedIn(newInvoice, draftCurrency, rates));
    setSelectedInvoice(newInvoice);
    onAddMessage(`Draft invoice ${newInvoice.invoiceNumber} synthesized and loaded.`);

    // Reset Form
    setInviteeName('');
    setInviteeEmail('');
    setSelectedBookingLedgerId('');
    setDraftCurrency('USD');
    setDraftItems([{ description: 'Accommodation Suite Rate', amountUSD: 500, source: 'Booking' }]);
    setShowInvoiceForm(false);
  };

  // The open invoice, in the currency it is billed in
  const sale = selectedInvoice ? invoiceCurrency(selectedInvoice, rates) : { currency: 'USD' as CurrencyType, rate: 1 };
  const amounts = selectedInvoice ? invoiceAmounts(selectedInvoice, sale.rate) : { lines: [] as number[], subtotal: 0, tax: 0, discount: 0, total: 0 };
  const billed = (n: number) => formatAmount(n, sale.currency);

  // Anything already paid toward the room at the till or on the Guest Ledger comes off what is due
  const earlierUSD = selectedInvoice ? paidEarlier(selectedInvoice, bookings, invoices) : 0;
  const earlier = cents(earlierUSD * sale.rate);
  const due = cents(amounts.total - earlier);

  // Cash handed over. It is cleared if the invoice, its currency or the amount due changes.
  const tenderKey = `${selectedId}|${sale.currency}|${due}`;
  const [tender, setTender] = useState({ key: '', value: '' });
  const tendered = tender.key === tenderKey ? tender.value : '';
  const payingCash = methodChoice === 'Cash' && !!selectedInvoice && selectedInvoice.paymentStatus !== 'Fully Paid';
  const cashShort = payingCash && !(tendered !== '' && Number(tendered) >= due);
  const cashRates = rates.filter(r => tillCurrencies(company).includes(r.code) || r.code === sale.currency);

  // Finalize settlement
  const handleSettlePayout = () => {
    if (!selectedInvoice || cashShort) return;
    
    // update status to fully paid
    onPayInvoice(selectedInvoice.id, methodChoice, payingCash
      ? { amountTendered: cents(Number(tendered)), changeDue: cents(Number(tendered) - due) }
      : undefined);
    const currency = sale.currency;
    const conTotal = due;

    // Auto Dispatch Notification
    const alertConfirmation = {
      id: uid('NOT'),
      guestName: selectedInvoice.guestName,
      guestEmail: selectedInvoice.guestEmail,
      triggerEvent: `Settlement Paid: ${currency}`,
      type: 'Email',
      subject: `The Crescent Lifestyle - Settlement Confirmation ${selectedInvoice.invoiceNumber}`,
      body: `Dear ${selectedInvoice.guestName},\n\nThank you for choosing The Crescent Lifestyle Resort.\nYour Consolidated Invoice ${selectedInvoice.invoiceNumber} has been cleared as PAID.\n\nTransaction particulars:\nSettled: ${currency} ${conTotal.toLocaleString()}\nMethod: ${methodChoice}.\n\nAn official electronic ledger has been designated to your email.\n\nWarm regards,\nAccounts Directorate`,
      sentTime: new Date().toISOString(),
      status: 'Sent'
    };
    onTriggerNotificationLog(alertConfirmation);
    onAddMessage(`Unified billing notified! Automatic SMS & Email sent to ${selectedInvoice.guestEmail}`);
  };

  // PDF and Excel downloads, for one invoice or everything the filters show
  const exportInvoices = (list: BillingInvoice[], format: 'pdf' | 'xlsx') => {
    if (list.length === 0) return;
    const label = list.length === 1 ? list[0].invoiceNumber : `Invoices_${new Date().toISOString().slice(0, 10)}`;
    const file = `Crescent_${label.replace(/[^A-Za-z0-9_-]+/g, '_')}.${format}`;
    if (format === 'pdf') buildInvoicePdf(list, company, inv => paidEarlier(inv, bookings, invoices)).save(file);
    else XLSX.writeFile(buildInvoiceWorkbook(list, company), file);
    onAddMessage(`Exported ${list.length} invoice(s) to ${file}.`);
  };

  return (
    <div className="space-y-4 font-sans text-slate-800">
      
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white">Consolidated Revenue & Invoicing</h2>
          <p className="text-sm text-white/85">Integrated checkout registries across all operational wings</p>
        </div>

        {role !== 'Chef/Kitchen' && role !== 'Butcher/Cafe' && (
          <button
            onClick={() => setShowInvoiceForm(!showInvoiceForm)}
            className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-900 text-[11.5px] font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
          >
            {showInvoiceForm ? 'Cancel Form' : 'Compile Room Ledger Invoice'}
          </button>
        )}
      </div>

      {/* Custom Invoice Form */}
      {showInvoiceForm && (
        <form onSubmit={handleCreateDraftInvoice} className="bg-white p-4 rounded-xl border border-slate-200/70 shadow-sm shadow-xs space-y-4 animate-fade-in text-slate-800">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Receipt className="h-4 w-4 text-indigo-600" />
            <h3 className="text-xs font-bold text-slate-850">Compile Integrated Suite Room & POS Ledger</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Auto Populate from bookings */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500 block">Select Active check-In</label>
              <select
                value={selectedBookingLedgerId}
                onChange={e => handleAutoLoadBookingLedger(e.target.value)}
                className="w-full text-xs p-1.5 rounded-xl border border-slate-200/70 shadow-sm bg-slate-50 focus:ring-1 focus:ring-indigo-500 focus:outline-none focus:border-indigo-500"
              >
                <option value="">-- Manual Billing Recipient --</option>
                {bookings.map(b => (
                  <option key={b.id} value={b.id}>{b.guestName} ({b.details})</option>
                ))}
              </select>
            </div>

            {/* Recipient Name */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500 block">Billing Recipient Full Name <span className="text-red-500">*</span></label>
              <input 
                type="text" 
                value={inviteeName}
                onChange={e => setInviteeName(e.target.value)}
                placeholder="Lord Harrington" 
                className="w-full text-xs px-2.5 py-1.5 rounded-xl border border-slate-200/70 shadow-sm bg-white"
                required
              />
            </div>

            {/* Recipient Email */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500 block">Recipient Email <span className="text-red-500">*</span></label>
              <input 
                type="email" 
                value={inviteeEmail}
                onChange={e => setInviteeEmail(e.target.value)}
                placeholder="harrington@estate.co.uk" 
                className="w-full text-xs px-2.5 py-1.5 rounded-xl border border-slate-200/70 shadow-sm bg-white"
                required
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="space-y-1 text-xs font-semibold text-slate-500 block">
              Billing currency
              <select value={draftCurrency} onChange={e => setDraftCurrency(e.target.value as CurrencyType)} className="block text-xs p-1.5 rounded-lg border border-slate-200 bg-white cursor-pointer">
                {rates.map(r => <option key={r.code} value={r.code}>{r.code} - {r.name}</option>)}
              </select>
            </label>
            <p className="text-xs text-slate-500">
              Enter line amounts in USD. Invoice total: <strong className="text-slate-900 text-sm">
                {formatAmount(draftItems.reduce((sum, i) => sum + Math.round(i.amountUSD * (rates.find(r => r.code === draftCurrency)?.rate || 1) * 100) / 100, 0), draftCurrency)}
              </strong>
            </p>
          </div>

          {/* Table Items list builder */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <h4 className="text-[11px] font-bold text-slate-450">Line Item Specifications</h4>
              <button 
                type="button"
                onClick={handleAddDraftItemRow}
                className="text-[11px] font-medium text-indigo-700 hover:text-indigo-850 flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Ledger Line
              </button>
            </div>

            <div className="space-y-2">
              {draftItems.map((item, idx) => (
                <div key={idx} className="flex gap-2 items-center flex-wrap md:flex-nowrap">
                  
                  {/* Descr */}
                  <input 
                    type="text" 
                    value={item.description}
                    onChange={e => handleUpdateDraftItem(idx, 'description', e.target.value)}
                    placeholder="Wagyu Steak Ribeye A5 dinner tab"
                    className="text-xs p-1.5 border border-slate-200 rounded-lg flex-1 bg-white"
                  />

                  {/* amount */}
                  <div className="relative w-28">
                    <DollarSign className="absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
                    <input 
                      type="number" 
                      value={item.amountUSD || ''}
                      onChange={e => handleUpdateDraftItem(idx, 'amountUSD', e.target.value)}
                      placeholder="Amount"
                      className="text-xs p-1.5 pl-6 border border-slate-200 rounded-lg w-full bg-white text-right"
                    />
                  </div>

                  {/* Sector source */}
                  <select 
                    value={item.source}
                    onChange={e => handleUpdateDraftItem(idx, 'source', e.target.value)}
                    className="text-xs p-1.5 border border-slate-200 rounded-lg bg-slate-50"
                  >
                    <option value="Booking">Accommodation Suite</option>
                    <option value="POS Restaurant">POS Steakhouse</option>
                    <option value="POS Cafe">POS Cafe Bar</option>
                    <option value="POS Butchery">POS Butcher</option>
                    <option value="POS Conferencing">POS Conference</option>
                    <option value="POS Entrance">POS Entrance Gate</option>
                    <option value="POS Pool">POS Pool</option>
                    <option value="POS Boma">POS Boma</option>
                    <option value="POS Mini Island">POS Mini Island</option>
                    <option value="Extra Service">Extra Amenity</option>
                  </select>

                  {/* trash */}
                  <button 
                    type="button"
                    onClick={() => handleRemoveDraftItem(idx)}
                    className="text-red-500 hover:text-red-700 p-1.5 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowInvoiceForm(false)}
              className="text-xs font-medium px-3 py-1.5 rounded-xl border border-slate-200/70 shadow-sm hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 rounded-lg"
            >
              Synthesize Ledger Draft
            </button>
          </div>
        </form>
      )}

      {/* Live search & filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-sm space-y-2">
        <div className="flex flex-col lg:flex-row gap-2">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3 top-2.5 h-4 w-4 text-rose-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search guest, email, invoice no., facility..."
              className="w-full text-sm pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-gradient-to-r from-rose-50/60 to-white focus:outline-none focus:ring-2 focus:ring-rose-300"
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer" title="Clear search">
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
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={selectCls(statusFilter !== 'All')} title="Payment status">
            <option value="All">All statuses</option>
            <option value="Draft">Draft</option>
            <option value="Sent">Sent</option>
            <option value="Fully Paid">Fully Paid</option>
          </select>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Showing <strong className="text-slate-800">{filteredInvoices.length}</strong> of {invoices.length} invoices</span>
          <div className="flex items-center gap-3 flex-wrap justify-end">
            {isFiltering && (
              <button onClick={clearFilters} className="text-rose-600 hover:text-rose-800 font-semibold cursor-pointer">Clear filters</button>
            )}
            {(['pdf', 'xlsx'] as const).map(format => (
              <button
                key={format}
                onClick={() => exportInvoices(filteredInvoices, format)}
                disabled={filteredInvoices.length === 0}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 font-semibold flex items-center gap-1 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Export {filteredInvoices.length} as {format.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main split: Invoices list on left, detailed preview & payment simulator on right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        
        {/* Ledger logs on left */}
        <div className="lg:col-span-5 bg-white border border-slate-205 rounded-lg p-3 space-y-3">
          <h3 className="text-xs font-bold text-slate-800 pb-1.5 border-b border-slate-100">Resort Invoice Slates</h3>
          
          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-0.5">
            {filteredInvoices.length === 0 && (
              <div className="py-10 text-center text-sm text-slate-400">No invoices match your search or filters.</div>
            )}
            {filteredInvoices.map(inv => {
              const isActive = selectedInvoice?.id === inv.id;
              return (
                <div 
                  key={inv.id}
                  onClick={() => setSelectedInvoice(inv)}
                  className={`p-3 rounded-xl border border-l-4 cursor-pointer transition-all hover:shadow-md ${isActive ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-indigo-700 shadow-md' : (inv.paymentStatus === 'Fully Paid' ? 'bg-gradient-to-r from-emerald-50 to-white border-l-emerald-500 border-slate-200' : inv.paymentStatus === 'Sent' ? 'bg-gradient-to-r from-sky-50 to-white border-l-sky-500 border-slate-200' : 'bg-gradient-to-r from-amber-50 to-white border-l-amber-500 border-slate-200')}`}
                >
                  <div className="flex justify-between items-start gap-4">
                    <div>
                      <span className={`text-[11px] font-bold px-1 py-0.2 rounded-lg ${isActive ? 'text-indigo-350 bg-indigo-900/30' : 'text-indigo-700 bg-indigo-50 border border-indigo-100/60'}`}>
                        {inv.invoiceNumber}
                      </span>
                      <h4 className={`text-xs font-bold mt-1 ${isActive ? 'text-white' : 'text-slate-900'}`}>
                        {inv.guestName}
                      </h4>
                    </div>

                    <span className={`text-[11px] px-1.5 py-0.2 rounded-lg font-bold ${
                      inv.paymentStatus === 'Fully Paid' 
                        ? 'bg-emerald-100 text-emerald-800' 
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {inv.paymentStatus}
                    </span>
                  </div>

                  <div className="flex justify-between items-baseline mt-2.5 pt-1.5 border-t border-slate-200/10">
                    <span className="text-[11px] opacity-70">Cleared Items: {inv.items.length}</span>
                    <span className="text-xs font-bold text-right">
                      {formatAmount(invoiceAmounts(inv, invoiceCurrency(inv, rates).rate).total, invoiceCurrency(inv, rates).currency)}
                      {invoiceCurrency(inv, rates).currency !== 'USD' && <span className="block text-[11px] font-normal opacity-70">USD {inv.totalUSD.toFixed(2)}</span>}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Detailed slate panel on right */}
        {selectedInvoice ? (
          <div className="lg:col-span-7 bg-white border border-slate-205 rounded-lg p-4 space-y-4 text-slate-850">
            
            {/* Issuer, as printed on the tax invoice */}
            <div className="pb-2 border-b border-slate-100">
              <img src={LOGO_BW} alt="The Crescent Lifestyle logo" className="w-44 mb-2" />
              <strong className="text-sm text-slate-900 block">{company.name}</strong>
              <CompanyDetails company={company} className="text-[11px] text-slate-500 leading-snug break-words" />
            </div>

            {/* Header info */}
            <div className="flex justify-between items-start pb-3 border-b border-slate-100 flex-wrap gap-4">
              <div>
                <span className="text-[11px] text-slate-400 block font-bold">CONSOLIDATED INVOICE PARTICULARS</span>
                <h3 className="text-md font-bold text-slate-900 mt-0.5">{selectedInvoice.invoiceNumber}</h3>
                <span className="text-xs text-slate-450">Issued {new Date(selectedInvoice.timestamp).toLocaleString()}</span>
              </div>

              {/* Status */}
              <div className="text-right">
                <span className={`p-1 px-2 rounded-lg text-[11px] font-bold inline-block ${
                  selectedInvoice.paymentStatus === 'Fully Paid' 
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' 
                    : 'bg-red-50 border border-red-150 text-red-700'
                }`}>
                  {selectedInvoice.paymentStatus === 'Fully Paid' ? '✓ CLEARED' : '⚠ DRAFT PENDING'}
                </span>
                <span className="text-xs text-slate-400 block mt-1">Channel: Global Desk</span>
              </div>
            </div>

            {/* Client description */}
            <div className="grid grid-cols-2 text-[13px] bg-slate-50 p-2.5 rounded-lg gap-3 border border-slate-150">
              <div>
                <span className="text-slate-400 text-[11px] block">PAYEE INDIVIDUAL:</span>
                <strong className="text-slate-805 text-xs font-sans block mt-0.5">{selectedInvoice.guestName}</strong>
                <span className="text-slate-500 block truncate font-sans">{selectedInvoice.guestEmail}</span>
              </div>
              <div className="text-right">
                <span className="text-slate-450 text-[11px] block">PAYMENT SPECIFICATIONS:</span>
                <strong className="text-slate-800 block mt-0.5">{selectedInvoice.paymentStatus === 'Fully Paid' ? selectedInvoice.paymentMethod : methodChoice}</strong>
                {selectedInvoice.guestBookingId && (
                  <span className="text-indigo-700 font-bold block mt-1">Suite Key: {selectedBookingLedgerId || selectedInvoice.guestBookingId}</span>
                )}
              </div>
            </div>

            {/* Compiled items breakdown list */}
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-bold text-slate-450">Line-by-Line Service Audits</h4>
              
              <div className="border border-slate-205 rounded-lg overflow-hidden divide-y divide-slate-150">
                {selectedInvoice.items.map((it, idx) => (
                  <div key={idx} className="p-2 bg-white hover:bg-slate-50 flex justify-between items-center text-[11px] gap-3">
                    <div>
                      <h5 className="font-bold text-slate-705">{it.description}</h5>
                      <span className="text-[11px] text-indigo-800 bg-indigo-50 border border-indigo-100/50 px-1.5 py-0.2 rounded-lg mt-0.5 inline-block">
                        {it.source}
                      </span>
                    </div>
                    <span className=" font-bold text-slate-900">{billed(amounts.lines[idx])}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Invoices calculation summary */}
            <div className="pt-2 border-t border-slate-205 space-y-1 text-[11px]">
              <div className="flex justify-between text-slate-455">
                <span>Subtotal Sum</span>
                <span>{billed(amounts.subtotal)}</span>
              </div>
              {selectedInvoice.taxUSD > 0 && (
              <div className="flex justify-between text-slate-455">
                <span>Includes VAT ({invoiceVatRate(selectedInvoice)}%)</span>
                <span>{billed(amounts.tax)}</span>
              </div>
              )}
              {selectedInvoice.discountUSD > 0 && (
                <div className="flex justify-between text-red-650 font-bold">
                  <span>Loyalty Discount Deducted</span>
                  <span>-{billed(amounts.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-900 font-bold text-xs border-t border-slate-205 pt-2">
                <span>Total ({sale.currency})</span>
                <span>{billed(amounts.total)}</span>
              </div>
              {earlier > 0 && (<>
                <div className="flex justify-between text-slate-600"><span>Paid earlier</span><span>-{billed(earlier)}</span></div>
                <div className="flex justify-between font-bold text-slate-900"><span>{selectedInvoice.paymentStatus === 'Fully Paid' ? 'Received on settlement' : 'Balance due'}</span><span>{billed(due)}</span></div>
              </>)}
              {selectedInvoice.paymentStatus === 'Fully Paid' && selectedInvoice.amountTendered !== undefined && (<>
                <div className="flex justify-between text-slate-600"><span>Amount tendered</span><span>{billed(selectedInvoice.amountTendered)}</span></div>
                <div className="flex justify-between font-bold text-emerald-700"><span>Change</span><span>{billed(selectedInvoice.changeDue || 0)}</span></div>
              </>)}
            </div>

            {payingCash && (
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2" aria-label="Cash payment">
                <label className="flex items-center justify-between gap-3 text-xs font-bold text-slate-700">
                  Currency
                  <select value={sale.currency} onChange={e => onSetCurrency(selectedInvoice.id, e.target.value as CurrencyType)} className="w-48 text-xs p-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer">
                    {cashRates.map(r => <option key={r.code} value={r.code}>{r.code} - {r.name}</option>)}
                  </select>
                </label>
                <TenderPanel total={due} currency={sale.currency} value={tendered} onChange={value => setTender({ key: tenderKey, value })} />
              </div>
            )}

            {/* Billing currency and settlement */}
            <div className="p-3 bg-indigo-600 text-white rounded-lg gap-3 flex flex-col sm:flex-row sm:items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-[11px] text-indigo-100 block">{selectedInvoice.paymentStatus === 'Fully Paid' ? 'Paid in' : 'Amount due'}</span>
                <div className="flex items-baseline gap-1 pt-0.5">
                  <span className="text-md font-bold">{billed(selectedInvoice.paymentStatus === 'Fully Paid' ? amounts.total : due)}</span>
                  <span className="text-[11px] font-bold ml-1">{sale.currency}</span>
                </div>
                {sale.currency !== 'USD' && (
                  <p className="text-[11px] text-indigo-100 font-bold">USD {(selectedInvoice.paymentStatus === 'Fully Paid' ? selectedInvoice.totalUSD : selectedInvoice.totalUSD - earlierUSD).toFixed(2)} at {Number(sale.rate.toFixed(4))}</p>
                )}
              </div>

              {selectedInvoice.paymentStatus !== 'Fully Paid' && (
                <div className="flex gap-1 flex-wrap">
                  {!payingCash && <select
                    value={sale.currency}
                    onChange={e => onSetCurrency(selectedInvoice.id, e.target.value as CurrencyType)}
                    aria-label="Invoice currency"
                    className="text-xs p-1 text-white bg-slate-800 border border-slate-700 rounded-lg focus:outline-none"
                  >
                    {rates.map(curr => (
                      <option key={curr.code} value={curr.code}>{curr.code} ({curr.symbol})</option>
                    ))}
                  </select>}

                  {/* Payment method */}
                  <select
                    value={methodChoice}
                    onChange={e => setMethodChoice(e.target.value as any)}
                    aria-label="Payment method"
                    className="text-xs p-1 text-white bg-slate-800 border border-slate-700 rounded-lg focus:outline-none"
                  >
                    <option value="Card">Visa/Gold Key</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Wire</option>
                    <option value="Mobile Pay">Mobile Wallet</option>
                  </select>
                </div>
              )}

            </div>

            {/* Action buttons drawer */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2 items-center justify-between">
              <div className="flex gap-2">
                <button
                  onClick={() => exportInvoices([selectedInvoice], 'pdf')}
                  className="p-1.5 px-2.5 border border-slate-205 hover:bg-slate-50/50 rounded-lg text-slate-900 transition-colors text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 text-slate-600" /> Download PDF
                </button>
                <button
                  onClick={() => exportInvoices([selectedInvoice], 'xlsx')}
                  className="p-1.5 px-2.5 border border-slate-205 hover:bg-slate-50/50 rounded-lg text-slate-900 transition-colors text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-slate-600" /> Download XLSX
                </button>
              </div>

              {selectedInvoice.paymentStatus !== 'Fully Paid' ? (
                <button
                  onClick={handleSettlePayout}
                  disabled={cashShort}
                  title={cashShort ? 'Enter an amount tendered that covers the total' : undefined}
                  className="disabled:opacity-40 disabled:cursor-not-allowed p-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <CreditCard className="h-3.5 w-3.5 text-indigo-200" /> Execute Settlement Payout
                </button>
              ) : (
                <span className="text-xs text-emerald-600 font-bold bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-100 flex items-center gap-1 animate-fade-in">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Settled Automatically
                </span>
              )}
            </div>

          </div>
        ) : (
          <div className="lg:col-span-7 bg-white border border-slate-205 rounded-lg py-20 text-center text-slate-400">
            <Receipt className="h-10 w-10 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-bold text-slate-705">No invoice is loaded currently.</p>
            <p className="text-xs text-slate-400 mt-0.5">Select an active invoice from the sheet log on the left.</p>
          </div>
        )}

      </div>
    </div>
  );
}
