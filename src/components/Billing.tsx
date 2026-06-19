import React, { useState } from 'react';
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
import { CURRIC_RATES, convertCurrency } from '../data';
import { exportToCSV, generateReportPDF } from '../utils';

interface BillingProps {
  invoices: BillingInvoice[];
  bookings: GuestBooking[];
  role: OperationalRole;
  onPayInvoice: (id: string, method: string, currency: CurrencyType) => void;
  onAddInvoice: (invoice: BillingInvoice) => void;
  onTriggerNotificationLog: (log: any) => void;
  onAddMessage: (msg: string) => void;
}

export default function Billing({ 
  invoices, 
  bookings, 
  role, 
  onPayInvoice, 
  onAddInvoice,
  onTriggerNotificationLog,
  onAddMessage
}: BillingProps) {
  // State
  const [selectedInvoice, setSelectedInvoice] = useState<BillingInvoice | null>(invoices[0] || null);
  const [currencyChoice, setCurrencyChoice] = useState<CurrencyType>('USD');
  const [methodChoice, setMethodChoice] = useState<'Cash' | 'Card' | 'Bank Transfer' | 'Mobile Pay'>('Card');
  
  // Custom draft builder
  const [showInvoiceForm, setShowInvoiceForm] = useState(false);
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
    const tax = parseFloat((subtotal * 0.16).toFixed(2)); // Standard 16% hospitality vat
    const total = subtotal + tax;

    const newInvoice: BillingInvoice = {
      id: `INV-${Math.floor(1000 + Math.random() * 9000).toString()}`,
      invoiceNumber: `INV-CRES-2026-000${invoices.length + 1}`,
      guestBookingId: selectedBookingLedgerId || undefined,
      guestName: inviteeName,
      guestEmail: inviteeEmail,
      items: draftItems,
      subtotalUSD: subtotal,
      taxUSD: tax,
      discountUSD: 0,
      totalUSD: total,
      currencySelected: 'USD',
      convertedTotal: total,
      paymentMethod: 'Card',
      paymentStatus: 'Draft',
      notifiedStatus: 'Not Sent',
      timestamp: new Date().toISOString()
    };

    onAddInvoice(newInvoice);
    setSelectedInvoice(newInvoice);
    onAddMessage(`Draft invoice ${newInvoice.invoiceNumber} synthesized and loaded.`);

    // Reset Form
    setInviteeName('');
    setInviteeEmail('');
    setSelectedBookingLedgerId('');
    setDraftItems([{ description: 'Accommodation Suite Rate', amountUSD: 500, source: 'Booking' }]);
    setShowInvoiceForm(false);
  };

  // Finalize settlement
  const handleSettlePayout = () => {
    if (!selectedInvoice) return;
    
    // update status to fully paid
    onPayInvoice(selectedInvoice.id, methodChoice, currencyChoice);
    
    // update state in screen immediately for visual crispness
    const targetRate = CURRIC_RATES.find(c => c.code === currencyChoice)?.rate || 1.0;
    const conTotal = parseFloat((selectedInvoice.totalUSD * targetRate).toFixed(2));
    
    const updatedInvoiceLocal: BillingInvoice = {
      ...selectedInvoice,
      paymentStatus: 'Fully Paid',
      paymentMethod: methodChoice,
      currencySelected: currencyChoice,
      convertedTotal: conTotal,
      notifiedStatus: 'Sent Automatically'
    };
    setSelectedInvoice(updatedInvoiceLocal);

    // Auto Dispatch Notification
    const alertConfirmation = {
      id: `NOT-${Math.floor(1000 + Math.random() * 9000)}`,
      guestName: selectedInvoice.guestName,
      guestEmail: selectedInvoice.guestEmail,
      triggerEvent: `Settlement Paid: ${currencyChoice}`,
      type: 'Email',
      subject: `The Crescent Resort - Settlement Confirmation ${selectedInvoice.invoiceNumber}`,
      body: `Dear ${selectedInvoice.guestName},\n\nThank you for choosing The Crescent Lifestyle Resort.\nYour Consolidated Invoice ${selectedInvoice.invoiceNumber} has been cleared as PAID.\n\nTransaction particulars:\nSettled: ${currencyChoice} ${conTotal.toLocaleString()}\nMethod: ${methodChoice}.\n\nAn official electronic ledger has been designated to your email.\n\nWarm regards,\nAccounts Directorate`,
      sentTime: new Date().toISOString(),
      status: 'Sent'
    };
    onTriggerNotificationLog(alertConfirmation);
    onAddMessage(`Unified billing notified! Automatic SMS & Email sent to ${selectedInvoice.guestEmail}`);
  };

  // CSV single invoice download
  const handleCSVInvoiceDownload = () => {
    if (!selectedInvoice) return;
    const itemsExportFormat = selectedInvoice.items.map(it => ({
      InvoiceNumber: selectedInvoice.invoiceNumber,
      Guest: selectedInvoice.guestName,
      Email: selectedInvoice.guestEmail,
      Description: it.description,
      ServiceSource: it.source,
      LineItemAmountUSD: it.amountUSD,
      CurrencySelected: selectedInvoice.currencySelected,
      FinalConvertedTotal: selectedInvoice.convertedTotal,
      SettledMethod: selectedInvoice.paymentMethod,
      FiscalStatus: selectedInvoice.paymentStatus
    }));
    exportToCSV(itemsExportFormat, `Crescent_Invoice_${selectedInvoice.invoiceNumber}`);
    onAddMessage(`Excel CSV sheet generated for ${selectedInvoice.invoiceNumber}.`);
  };

  // PDF Simulator trigger
  const [pdfPreviewData, setPdfPreviewData] = useState<any>(null);

  const triggerPDFOverlay = () => {
    if (!selectedInvoice) return;
    const doc = generateReportPDF(selectedInvoice, "The Crescent Lifestyle Resort");
    setPdfPreviewData(doc);
  };

  return (
    <div className="space-y-4 font-sans text-slate-800">
      
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight uppercase">Consolidated Revenue & Invoicing</h2>
          <p className="text-[11px] text-slate-500">Integrated checkout registries across all operational wings</p>
        </div>

        {role !== 'Chef/Kitchen' && role !== 'Butcher/Cafe' && (
          <button
            onClick={() => setShowInvoiceForm(!showInvoiceForm)}
            className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-900 font-mono text-[11.5px] font-semibold px-3 py-1.5 rounded cursor-pointer"
          >
            {showInvoiceForm ? 'Cancel Form' : 'Compile Room Ledger Invoice'}
          </button>
        )}
      </div>

      {/* Structured Mock PDF Report Overlay Reader */}
      {pdfPreviewData && (
        <div className="fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded border border-slate-250 w-full max-w-2xl p-5 space-y-4 overflow-y-auto max-h-[90vh] shadow-2xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <span className="text-[9px] uppercase font-mono font-bold text-teal-650 tracking-widest block font-bold text-teal-605">The Crescent PDF Exporter v1.4</span>
                <h3 className="text-md font-bold text-slate-900 mt-1">{pdfPreviewData.title}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{pdfPreviewData.subtitle}</p>
              </div>
              <button 
                onClick={() => setPdfPreviewData(null)}
                className="text-[10px] font-mono font-bold bg-slate-100 p-1 px-1.5 rounded text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                Close Preview
              </button>
            </div>

            {/* Meta tags */}
            <div className="grid grid-cols-2 p-3 bg-slate-50 border border-slate-150 rounded text-[10.5px] gap-2 font-mono">
              <div>
                <span className="text-slate-400 block text-[8px] uppercase">Entity / Recipient:</span>
                <span className="text-slate-900 font-bold">{pdfPreviewData.preparedFor}</span>
              </div>
              <div className="text-right">
                <span className="text-slate-400 block text-[8px] uppercase">Authorized Officer:</span>
                <span className="text-slate-900 font-bold">{pdfPreviewData.preparedBy}</span>
                <span className="text-[10px] text-slate-405 block mt-0.5">{pdfPreviewData.date}</span>
              </div>
            </div>

            {/* Table */}
            {pdfPreviewData.sections.map((sec: any, sIdx: number) => (
              <div key={sIdx} className="space-y-1.5">
                <h4 className="text-[10px] font-bold font-mono text-teal-850 uppercase tracking-wider">{sec.heading}</h4>
                <div className="border border-slate-200 rounded overflow-hidden">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 font-mono text-slate-500 uppercase text-[9px] font-bold">
                        {sec.columns.map((col: string, cIdx: number) => (
                          <th key={cIdx} className="p-2 font-bold">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-150">
                      {sec.rows.map((row: string[], rIdx: number) => (
                        <tr key={rIdx} className="text-slate-700 hover:bg-slate-55">
                          {row.map((cell: string, ceIdx: number) => (
                            <td key={ceIdx} className="p-2 font-mono">{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

            {/* Calculations totals list */}
            <div className="space-y-1.5 pt-3 border-t border-slate-105">
              <h4 className="text-[9px] font-bold font-mono text-slate-450 uppercase">Secured Ledger Calculations</h4>
              <div className="bg-slate-900 text-white p-3.5 rounded space-y-1 font-mono text-[11px]">
                {pdfPreviewData.summaryItems.map((item: any, iIdx: number) => (
                  <div key={iIdx} className="flex justify-between items-center py-1 border-b border-slate-800/40 last:border-0 last:pt-1.5 last:text-xs last:font-bold">
                    <span className="text-slate-400">{item.label}</span>
                    <span className="text-teal-400 font-bold">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* PDF print button */}
            <div className="flex justify-end gap-3 pt-1">
              <button
                onClick={() => {
                  window.print();
                  onAddMessage("Printed reporting node triggered successfully.");
                }}
                className="text-[11px] font-mono font-semibold bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded flex items-center gap-1.5"
              >
                Trigger System Print Dialog
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Invoice Form */}
      {showInvoiceForm && (
        <form onSubmit={handleCreateDraftInvoice} className="bg-white p-4 rounded border border-slate-200 shadow-xs space-y-4 animate-fade-in text-slate-800">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Receipt className="h-4 w-4 text-teal-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-850">Compile Integrated Suite Room & POS Ledger</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Auto Populate from bookings */}
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-slate-500 block uppercase">Select Active check-In</label>
              <select
                value={selectedBookingLedgerId}
                onChange={e => handleAutoLoadBookingLedger(e.target.value)}
                className="w-full text-xs p-1.5 rounded border border-slate-200 bg-slate-50 focus:ring-1 focus:ring-teal-500 focus:outline-none focus:border-teal-500"
              >
                <option value="">-- Manual Billing Recipient --</option>
                {bookings.map(b => (
                  <option key={b.id} value={b.id}>{b.guestName} ({b.details})</option>
                ))}
              </select>
            </div>

            {/* Recipient Name */}
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-slate-500 block uppercase">Billing Recipient Full Name <span className="text-red-500">*</span></label>
              <input 
                type="text" 
                value={inviteeName}
                onChange={e => setInviteeName(e.target.value)}
                placeholder="Lord Harrington" 
                className="w-full text-xs px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                required
              />
            </div>

            {/* Recipient Email */}
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-slate-500 block uppercase font-mono">Recipient Email <span className="text-red-500">*</span></label>
              <input 
                type="email" 
                value={inviteeEmail}
                onChange={e => setInviteeEmail(e.target.value)}
                placeholder="harrington@estate.co.uk" 
                className="w-full text-xs px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                required
              />
            </div>
          </div>

          {/* Table Items list builder */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <h4 className="text-[9px] font-bold font-mono text-slate-450 uppercase">Line Item Specifications</h4>
              <button 
                type="button"
                onClick={handleAddDraftItemRow}
                className="text-[11px] font-mono font-medium text-teal-700 hover:text-teal-850 flex items-center gap-0.5 cursor-pointer"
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
                    className="text-xs p-1.5 border border-slate-200 rounded flex-1 bg-white"
                  />

                  {/* amount */}
                  <div className="relative w-28 font-mono">
                    <DollarSign className="absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
                    <input 
                      type="number" 
                      value={item.amountUSD || ''}
                      onChange={e => handleUpdateDraftItem(idx, 'amountUSD', e.target.value)}
                      placeholder="Amount"
                      className="text-xs p-1.5 pl-6 border border-slate-200 rounded w-full bg-white text-right"
                    />
                  </div>

                  {/* Sector source */}
                  <select 
                    value={item.source}
                    onChange={e => handleUpdateDraftItem(idx, 'source', e.target.value)}
                    className="text-xs p-1.5 border border-slate-200 rounded bg-slate-50"
                  >
                    <option value="Booking">Accommodation Suite</option>
                    <option value="POS Restaurant">POS Steakhouse</option>
                    <option value="POS Cafe">POS Espresso</option>
                    <option value="POS Butchery">POS Butcher</option>
                    <option value="POS Conferencing">POS Conference</option>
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
              className="text-[10px] font-mono font-medium px-3 py-1.5 rounded border border-slate-200 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="text-[10px] font-mono font-semibold bg-slate-900 hover:bg-slate-800 text-white px-4 py-1.5 rounded"
            >
              Synthesize Ledger Draft
            </button>
          </div>
        </form>
      )}

      {/* Main split: Invoices list on left, detailed preview & payment simulator on right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        
        {/* Ledger logs on left */}
        <div className="lg:col-span-5 bg-white border border-slate-205 rounded p-3 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 pb-1.5 border-b border-slate-100">Resort Invoice Slates</h3>
          
          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-0.5">
            {invoices.map(inv => {
              const isActive = selectedInvoice?.id === inv.id;
              return (
                <div 
                  key={inv.id}
                  onClick={() => setSelectedInvoice(inv)}
                  className={`p-2.5 rounded border cursor-pointer transition-all ${
                    isActive 
                      ? 'bg-slate-900 text-white border-slate-950 shadow-xs' 
                      : 'bg-slate-50/50 text-slate-705 border-slate-150 hover:border-slate-250 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex justify-between items-start gap-4">
                    <div>
                      <span className={`text-[8px] font-mono font-bold px-1 py-0.2 rounded ${isActive ? 'text-teal-350 bg-teal-900/30' : 'text-teal-700 bg-teal-50 border border-teal-100/60'}`}>
                        {inv.invoiceNumber}
                      </span>
                      <h4 className={`text-xs font-bold mt-1 ${isActive ? 'text-white' : 'text-slate-900'}`}>
                        {inv.guestName}
                      </h4>
                    </div>

                    <span className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-bold ${
                      inv.paymentStatus === 'Fully Paid' 
                        ? 'bg-emerald-100 text-emerald-800' 
                        : 'bg-amber-100 text-amber-800 animate-pulse'
                    }`}>
                      {inv.paymentStatus}
                    </span>
                  </div>

                  <div className="flex justify-between items-baseline mt-2.5 pt-1.5 border-t border-slate-200/10">
                    <span className="text-[9px] opacity-70 font-mono">Cleared Items: {inv.items.length}</span>
                    <span className="text-xs font-mono font-bold">${inv.totalUSD.toLocaleString()}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Detailed slate panel on right */}
        {selectedInvoice ? (
          <div className="lg:col-span-7 bg-white border border-slate-205 rounded p-4 space-y-4 text-slate-850">
            
            {/* Header info */}
            <div className="flex justify-between items-start pb-3 border-b border-slate-100 flex-wrap gap-4">
              <div>
                <span className="text-[9px] font-mono text-slate-400 block font-bold">CONSOLIDATED INVOICE PARTICULARS</span>
                <h3 className="text-md font-bold text-slate-900 mt-0.5">{selectedInvoice.invoiceNumber}</h3>
                <span className="text-[10px] text-slate-450 font-mono">Issued {new Date(selectedInvoice.timestamp).toLocaleString()}</span>
              </div>

              {/* Status */}
              <div className="text-right">
                <span className={`p-1 px-2 rounded font-mono text-[9px] font-bold inline-block ${
                  selectedInvoice.paymentStatus === 'Fully Paid' 
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' 
                    : 'bg-red-50 border border-red-150 text-red-700 animate-pulse'
                }`}>
                  {selectedInvoice.paymentStatus === 'Fully Paid' ? '✓ CLEARED' : '⚠ DRAFT PENDING'}
                </span>
                <span className="text-[10px] text-slate-400 block mt-1 font-mono">Channel: Global Desk</span>
              </div>
            </div>

            {/* Client description */}
            <div className="grid grid-cols-2 text-[10.5px] font-mono bg-slate-50 p-2.5 rounded gap-3 border border-slate-150">
              <div>
                <span className="text-slate-400 text-[8px] block">PAYEE INDIVIDUAL:</span>
                <strong className="text-slate-805 text-xs font-sans block mt-0.5">{selectedInvoice.guestName}</strong>
                <span className="text-slate-500 block truncate font-sans">{selectedInvoice.guestEmail}</span>
              </div>
              <div className="text-right">
                <span className="text-slate-450 text-[8px] block">PAYMENT SPECIFICATIONS:</span>
                <strong className="text-slate-800 block mt-0.5">{selectedInvoice.paymentMethod}</strong>
                {selectedInvoice.guestBookingId && (
                  <span className="text-teal-700 font-bold block mt-1">Suite Key: {selectedBookingLedgerId || selectedInvoice.guestBookingId}</span>
                )}
              </div>
            </div>

            {/* Compiled items breakdown list */}
            <div className="space-y-1.5">
              <h4 className="text-[9px] font-bold font-mono text-slate-450 uppercase">Line-by-Line Service Audits</h4>
              
              <div className="border border-slate-205 rounded overflow-hidden divide-y divide-slate-150">
                {selectedInvoice.items.map((it, idx) => (
                  <div key={idx} className="p-2 bg-white hover:bg-slate-50 flex justify-between items-center text-[11px] gap-3">
                    <div>
                      <h5 className="font-bold text-slate-705">{it.description}</h5>
                      <span className="text-[9px] text-teal-800 bg-teal-50 border border-teal-100/50 px-1.5 py-0.2 rounded font-mono mt-0.5 inline-block">
                        {it.source}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-slate-900">${it.amountUSD.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Invoices calculation summary */}
            <div className="pt-2 border-t border-slate-205 space-y-1 font-mono text-[11px]">
              <div className="flex justify-between text-slate-455">
                <span>Subtotal Sum</span>
                <span>${selectedInvoice.subtotalUSD.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-455">
                <span>State Tax / VAT (16%)</span>
                <span>${selectedInvoice.taxUSD.toFixed(2)}</span>
              </div>
              {selectedInvoice.discountUSD > 0 && (
                <div className="flex justify-between text-red-650 font-bold">
                  <span>Loyalty Discount Deducted</span>
                  <span>-${selectedInvoice.discountUSD.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-900 font-bold text-xs border-t border-slate-205 pt-2">
                <span>Aggregate Total due (USD)</span>
                <span>${selectedInvoice.totalUSD.toFixed(2)}</span>
              </div>
            </div>

            {/* Multi-Currency converter selectors */}
            <div className="p-3 bg-slate-900 text-slate-101 rounded gap-3 flex flex-col sm:flex-row sm:items-center justify-between">
              
              <div className="space-y-0.5">
                <span className="text-[8px] text-slate-400 block uppercase font-mono">Multicurrency Dock Conversion</span>
                
                {/* Dynamically conversions values */}
                <div className="flex items-baseline gap-1 pt-0.5">
                  <span className="text-md font-bold text-teal-400 font-mono">
                    {currencyChoice === 'USD' ? '$' : 
                     CURRIC_RATES.find(c => c.code === currencyChoice)?.symbol || ''}
                    {(selectedInvoice.totalUSD * (CURRIC_RATES.find(c => c.code === currencyChoice)?.rate || 1.0)).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                  </span>
                  <span className="text-[9px] text-slate-450 font-bold ml-1">{currencyChoice} CODE</span>
                </div>
                <p className="text-[9px] text-slate-400 font-mono font-bold">1 USD = {CURRIC_RATES.find(c => c.code === currencyChoice)?.rate} {currencyChoice}</p>
              </div>

              {selectedInvoice.paymentStatus !== 'Fully Paid' && (
                <div className="flex gap-1 flex-wrap">
                  {/* Select currency */}
                  <select
                    value={currencyChoice}
                    onChange={e => setCurrencyChoice(e.target.value as CurrencyType)}
                    className="text-[10px] font-mono p-1 text-white bg-slate-800 border border-slate-700 rounded focus:outline-none"
                  >
                    {CURRIC_RATES.map(curr => (
                      <option key={curr.code} value={curr.code}>{curr.code} ({curr.symbol})</option>
                    ))}
                  </select>

                  {/* Payment method */}
                  <select
                    value={methodChoice}
                    onChange={e => setMethodChoice(e.target.value as any)}
                    className="text-[10px] font-mono p-1 text-white bg-slate-800 border border-slate-700 rounded focus:outline-none"
                  >
                    <option value="Card">Visa/Gold Key</option>
                    <option value="Cash">Cash Ledger</option>
                    <option value="Bank Transfer">Bank Wire</option>
                    <option value="Mobile Pay">Mobile Wallet</option>
                  </select>
                </div>
              )}

            </div>

            {/* Action buttons drawer */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2 items-center justify-between">
              <div className="flex gap-2">
                {/* PDF */}
                <button 
                  onClick={triggerPDFOverlay}
                  className="p-1.5 px-2.5 border border-slate-205 hover:bg-slate-50/50 rounded text-slate-900 transition-colors text-[11px] font-mono font-medium flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 text-slate-600" /> PDF
                </button>

                {/* Excel Export */}
                <button 
                  onClick={handleCSVInvoiceDownload}
                  className="p-1.5 px-2.5 border border-slate-205 hover:bg-slate-50/50 rounded text-slate-900 transition-colors text-[11px] font-mono font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-teal-605" /> Excel
                </button>
              </div>

              {selectedInvoice.paymentStatus !== 'Fully Paid' ? (
                <button
                  onClick={handleSettlePayout}
                  className="p-2 px-3 bg-teal-600 hover:bg-teal-700 text-white rounded text-[11px] font-mono font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <CreditCard className="h-3.5 w-3.5 text-teal-200" /> Execute Settlement Payout
                </button>
              ) : (
                <span className="text-[10px] font-mono text-emerald-600 font-bold bg-emerald-50 px-2.5 py-1.5 rounded border border-emerald-100 flex items-center gap-1 animate-fade-in">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Settled Automatically
                </span>
              )}
            </div>

          </div>
        ) : (
          <div className="lg:col-span-7 bg-white border border-slate-205 rounded py-20 text-center text-slate-400">
            <Receipt className="h-10 w-10 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-bold text-slate-705">No invoice is loaded currently.</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Select an active invoice from the sheet log on the left.</p>
          </div>
        )}

      </div>
    </div>
  );
}
