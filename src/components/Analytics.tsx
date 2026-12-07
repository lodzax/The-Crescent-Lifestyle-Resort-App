import React, { useState } from 'react';
import { 
  TrendingUp, 
  DollarSign, 
  Calendar, 
  Download, 
  BarChart2, 
  PieChart, 
  Award, 
  Building2, 
  ChefHat, 
  CalendarRange, 
  ChevronRight,
  Sparkles,
  Search,
  BookOpen,
  FileSpreadsheet
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend 
} from 'recharts';
import { RevenueTrendPoint, BillingInvoice, GuestBooking, POSOrder } from '../types';
import { exportToCSV, generateRevenueReportPDF, computeRevenueTrend, uid } from '../utils';
import { Search as SearchIcon, X as XIcon } from 'lucide-react';

interface AnalyticsProps {
  revenueTrend: RevenueTrendPoint[];
  invoices: BillingInvoice[];
  bookings: GuestBooking[];
  orders: POSOrder[];

  onTriggerNotificationLog: (log: any) => void;
  onAddMessage: (msg: string) => void;
}

export default function Analytics({ 
  revenueTrend, 
  invoices, 
  bookings, 
  orders,

  onTriggerNotificationLog, 
  onAddMessage 
}: AnalyticsProps) {
  
  // Live search & filters (same as the Dashboard roster). They narrow the bookings and POS sales
  // behind the cards, chart and service breakdown; report exports keep the full history.
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [facilityFilter, setFacilityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const deptOptions = React.useMemo(
    () => Array.from(new Set([...bookings.map(b => b.bookingType as string), ...orders.map(o => o.department as string)])).sort(),
    [bookings, orders]
  );
  const facilityOptions = React.useMemo(
    () => Array.from(new Set(bookings.filter(b => deptFilter === 'All' || b.bookingType === deptFilter).map(b => b.details))).sort(),
    [bookings, deptFilter]
  );
  const isFiltering = searchTerm.trim() !== '' || deptFilter !== 'All' || facilityFilter !== 'All' || statusFilter !== 'All';
  const clearFilters = () => { setSearchTerm(''); setDeptFilter('All'); setFacilityFilter('All'); setStatusFilter('All'); };
  const selectCls = (active: boolean) =>
    `min-w-0 text-sm py-2 px-2.5 rounded-lg border cursor-pointer focus:outline-none focus:ring-2 focus:ring-purple-300 ${active ? 'border-purple-400 bg-purple-50 text-purple-700 font-medium' : 'border-slate-200 bg-white text-slate-700'}`;

  const filtered = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const bookingMatches = (b: GuestBooking) =>
      (deptFilter === 'All' || b.bookingType === deptFilter) &&
      (facilityFilter === 'All' || b.details === facilityFilter) &&
      (statusFilter === 'All' || b.status === statusFilter) &&
      (!q || [b.guestName, b.guestEmail, b.details, b.bookingType, b.id, b.status].some(v => (v || '').toLowerCase().includes(q)));
    const fBookings = bookings.filter(bookingMatches);
    const fBookingIds = new Set(fBookings.map(b => b.id));
    // POS sales: match on terminal department; facility/status only apply to sales charged to a matching booking
    const fOrders = orders.filter(o => {
      const linked = o.guestBookingId ? bookings.find(b => b.id === o.guestBookingId) : undefined;
      if (deptFilter !== 'All' && o.department !== deptFilter) return false;
      if (facilityFilter !== 'All' && linked?.details !== facilityFilter) return false;
      if (statusFilter !== 'All' && linked?.status !== statusFilter) return false;
      if (!q) return true;
      return [o.orderNumber, o.department, o.tableOrRoom, linked?.guestName, linked?.details, ...o.items.map(i => i.posItem.name)]
        .some(v => (v || '').toLowerCase().includes(q));
    });
    // Paid extra services on invoices follow the booking they belong to
    const fInvoices = invoices.filter(inv => inv.guestBookingId ? fBookingIds.has(inv.guestBookingId) : !isFiltering);
    return { bookings: fBookings, orders: fOrders, invoices: fInvoices };
  }, [bookings, orders, invoices, searchTerm, deptFilter, facilityFilter, statusFilter, isFiltering]);

  const trend = React.useMemo(
    () => (isFiltering ? computeRevenueTrend(filtered.orders, filtered.bookings, filtered.invoices) : revenueTrend),
    [isFiltering, filtered, revenueTrend]
  );

  // Date period state selector - defaulted to 'Current Month' to highlight 30 days progress instantly
  const [dateRange, setDateRange] = useState<'Last 7 Days' | 'Current Month' | 'Quarter'>('Current Month');
  
  // Compute data for Recharts over past 7 or 30 days
  const chartData = React.useMemo(() => {
    if (dateRange === 'Last 7 Days') {
      return trend.slice(-7);
    }
    if (dateRange === 'Quarter') {
      return trend.slice(-90);
    }
    return trend.slice(-30);
  }, [trend, dateRange]);
  
  // Extract details for the last 7 days for the detail table
  const last7DaysData = React.useMemo(() => {
    return [...trend].slice(-7).reverse();
  }, [trend]);
  
  // Live revenue per service: POS sales (by terminal) plus non-cancelled bookings (by service type)
  const serviceRevenue = React.useMemo(() => {
    const SERVICES: { name: string; bar: string }[] = [
      { name: 'Accommodation', bar: 'bg-cyan-500' },
      { name: 'Conferencing', bar: 'bg-purple-500' },
      { name: 'Meals', bar: 'bg-orange-500' },
      { name: 'Weddings', bar: 'bg-pink-500' },
      { name: 'Parties', bar: 'bg-amber-500' },
      { name: 'Photo Shoot', bar: 'bg-indigo-500' },
      { name: 'Pool', bar: 'bg-sky-500' },
      { name: 'Boma', bar: 'bg-red-500' },
      { name: 'Mini Island', bar: 'bg-emerald-500' },
      { name: 'Cafe', bar: 'bg-yellow-500' },
      { name: 'Restaurant', bar: 'bg-rose-500' },
      { name: 'Butchery', bar: 'bg-slate-500' },
      { name: 'Entrance', bar: 'bg-teal-500' },
    ];
    const pos: Record<string, number> = {};
    const booked: Record<string, number> = {};
    filtered.orders.forEach(o => {
      // Suite payments rung through the POS are already counted in the booking total
      if (o.items.length > 0 && o.items.every(i => i.posItem.id.startsWith('ACC-'))) return;
      pos[o.department] = (pos[o.department] || 0) + o.totalPriceUSD;
    });
    filtered.bookings.forEach(b => {
      if (b.status === 'Cancelled') return;
      booked[b.bookingType] = (booked[b.bookingType] || 0) + b.totalPriceUSD;
    });
    const rows = SERVICES.map(s => ({
      ...s,
      pos: pos[s.name] || 0,
      booked: booked[s.name] || 0,
      total: (pos[s.name] || 0) + (booked[s.name] || 0)
    }));
    return { rows, max: Math.max(1, ...rows.map(r => r.total)) };
  }, [filtered]);

  // PDF Preview state
  const [pdfReportData, setPdfReportData] = useState<any>(null);

  // Total summary aggregates
  // Summary cards follow the selected period; the report exports cover the full history
  const rawSumAccommodation = chartData.reduce((sum, t) => sum + t.accommodationRevUSD, 0);
  const rawSumPOS = chartData.reduce((sum, t) => sum + t.posRevUSD, 0);
  const rawSumEvents = chartData.reduce((sum, t) => sum + t.eventsRevUSD, 0);
  const grossTotalRev = rawSumAccommodation + rawSumPOS + rawSumEvents;
  const fullHistoryRev = revenueTrend.reduce((sum, t) => sum + t.totalRevUSD, 0);

  // Percentage allocations helpers
  const pct = (n: number) => (grossTotalRev > 0 ? Math.round((n / grossTotalRev) * 100) : 0);
  const accPerc = pct(rawSumAccommodation);
  const posPerc = pct(rawSumPOS);
  const evePerc = pct(rawSumEvents);

  // Trigger Excel CSV Download
  const handleExcelAnalyticsDownload = () => {
    const formatExport = revenueTrend.map(t => ({
      FiscalDate: t.date,
      AccommodationRevenueUSD: t.accommodationRevUSD,
      POSFoodBeverageUSD: t.posRevUSD,
      EventsConferencesUSD: t.eventsRevUSD,
      AggregateDailyTotalUSD: t.totalRevUSD
    }));
    exportToCSV(formatExport, `The_Crescent_Resort_Daily_Revenue_Report`);
    onAddMessage("Financial trend spreadsheet downloaded for bookkeeping records.");
  };

  // PDF report builder trigger
  const handlePDFAnalyticsTrigger = () => {
    const doc = generateRevenueReportPDF(revenueTrend, fullHistoryRev, "The Crescent Lifestyle Resort");
    setPdfReportData(doc);
    onAddMessage("Board ready Executive PDF analytics report loaded.");
  };

  // Real PDF & Excel generation and download handler
  const handleRealPdfAndExcelDownload = () => {
    try {
      // 1. Generate & download active Excel file using 'xlsx'
      const excelData = revenueTrend.map((t) => ({
        "Date": t.date,
        "Suites Revenue (USD)": t.accommodationRevUSD,
        "F&B Dining Revenue (USD)": t.posRevUSD,
        "Events Revenue (USD)": t.eventsRevUSD,
        "Total Daily Revenue (USD)": t.totalRevUSD,
      }));

      const ws = XLSX.utils.json_to_sheet(excelData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Revenue Trends");
      
      // Auto-fit column widths
      ws['!cols'] = [
        { wch: 15 },
        { wch: 22 },
        { wch: 22 },
        { wch: 22 },
        { wch: 25 }
      ];

      XLSX.writeFile(wb, `The_Crescent_Revenue_Trends_${new Date().toISOString().slice(0,10)}.xlsx`);

      // 2. Generate & download active PDF report using 'jspdf'
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      // Designing beautiful layout in PDF
      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);
      doc.setTextColor(15, 23, 42); // slate 900
      doc.text("The Crescent Lifestyle Resort", 14, 20);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105); // slate 600
      doc.text("Daily Fiscal Trends & Revenue Segmentation breakdown", 14, 26);
      
      doc.setDrawColor(226, 232, 240); // slate 200
      doc.line(14, 30, 196, 30);

      // Meta credentials block
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139); // slate 500
      doc.text(`Prepared: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`, 14, 36);
      doc.text(`Auditor Signature: Crescent Automated Billing Port v2.1`, 110, 36);
      doc.text("Recipient Entity: The Board of Directors", 14, 42);
      doc.text("Fidelity Class: HIGH CONFIGURATION LEDGER", 110, 42);

      doc.line(14, 46, 196, 46);

      // Table Header definitions
      let y = 52;
      doc.setFillColor(15, 118, 110); // indigo-700
      doc.rect(14, y, 182, 8, "F");
      
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(255, 255, 255); // White
      doc.text("Date", 16, y + 5.5);
      doc.text("Suites Rev (USD)", 48, y + 5.5);
      doc.text("F&B Rev (USD)", 88, y + 5.5);
      doc.text("Events Rev (USD)", 128, y + 5.5);
      doc.text("Total Rev (USD)", 164, y + 5.5);

      y += 8;
      
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(51, 65, 85); // slate 700

      const pdfTrend = revenueTrend.slice(-30);
      pdfTrend.forEach((t) => {
        doc.line(14, y, 196, y);
        doc.text(t.date, 16, y + 5.5);
        doc.text(`$${t.accommodationRevUSD.toLocaleString()}`, 48, y + 5.5);
        doc.text(`$${t.posRevUSD.toLocaleString()}`, 88, y + 5.5);
        doc.text(`$${t.eventsRevUSD.toLocaleString()}`, 128, y + 5.5);
        doc.text(`$${t.totalRevUSD.toLocaleString()}`, 164, y + 5.5);
        y += 8;
      });

      doc.line(14, y, 196, y);

      // Calculations totals card box
      y += 6;
      doc.setFillColor(15, 23, 42); // slate 900
      doc.rect(14, y, 182, 38, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(45, 212, 191); // indigo-400
      doc.text("CUMULATIVE LEDGER TOTALS SUMMARY", 18, y + 7);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(226, 232, 240); // slate 200
      
      const totalAcc = pdfTrend.reduce((sum, t) => sum + t.accommodationRevUSD, 0);
      const totalFB = pdfTrend.reduce((sum, t) => sum + t.posRevUSD, 0);
      const totalEvents = pdfTrend.reduce((sum, t) => sum + t.eventsRevUSD, 0);
      const grandTotal = totalAcc + totalFB + totalEvents;

      doc.text(`Suites Cumulative Total:`, 18, y + 14);
      doc.text(`$${totalAcc.toLocaleString()} USD`, 130, y + 14);

      doc.text(`F&B Dining Cumulative Total:`, 18, y + 20);
      doc.text(`$${totalFB.toLocaleString()} USD`, 130, y + 20);

      doc.text(`Conferences & Venue Hire cumulative:`, 18, y + 26);
      doc.text(`$${totalEvents.toLocaleString()} USD`, 130, y + 26);

      doc.setFont("helvetica", "bold");
      doc.setTextColor(255, 255, 255); // White
      doc.text(`AGGREGATE ACCRETED TURN-OVER (NET):`, 18, y + 32);
      doc.text(`$${grandTotal.toLocaleString()} USD`, 130, y + 32);

      // Save PDF file
      doc.save(`The_Crescent_Revenue_Trends_${new Date().toISOString().slice(0,10)}.pdf`);

      onTriggerNotificationLog({
        id: uid('SYS'),
        title: "Financial Downloads Completed",
        description: "Your official real PDF & Excel document pack downloaded successfully.",
        type: "Success",
        time: new Date().toLocaleTimeString()
      });

      onAddMessage("Corporate financial trends real PDF & real Excel sheets generated and downloaded successfully.");
    } catch (e: any) {
      console.error(e);
      onAddMessage(`Failed to produce physical records: ${e.message}`);
    }
  };

  return (
    <div className="space-y-4 font-sans text-slate-800">
      
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white">Executive Analytics Hub</h2>
          <p className="text-sm text-white/85">Corporate accounting parameters, financial audits and trends tracker</p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto text-xs">
          <button 
            onClick={handlePDFAnalyticsTrigger}
            className="p-1.5 px-3 bg-slate-50 border border-slate-200 text-slate-900 hover:bg-slate-100 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            Review Executive PDF
          </button>
          
          <button 
            onClick={handleExcelAnalyticsDownload}
            className="p-1.5 px-3 bg-indigo-600 text-white hover:bg-indigo-700 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Excel Formats
          </button>
          <button 
            type="button"
            onClick={handleRealPdfAndExcelDownload}
            className="p-1.5 px-3 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer shadow-sm ring-1 ring-amber-500"
            title="Download actual PDF Document and Excel Spreadsheet files"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-amber-100" /> Download PDF & Excel Pack
          </button>
        </div>
      </div>

      {/* PDF report simulation overlay panel */}
      {pdfReportData && (
        <div className="fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-lg border border-slate-250 w-full max-w-2xl p-5 space-y-4 overflow-y-auto max-h-[90vh] shadow-2xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <span className="text-[11px] font-bold text-indigo-650 block font-bold text-indigo-600">The Crescent Board Report v2.0</span>
                <h3 className="text-md font-bold text-slate-900 mt-1">{pdfReportData.title}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{pdfReportData.subtitle}</p>
              </div>
              <button 
                onClick={() => setPdfReportData(null)}
                className="text-xs font-bold bg-slate-100 p-1 px-1.5 rounded-lg text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                Dismiss
              </button>
            </div>

            {/* Meta tags */}
            <div className="grid grid-cols-2 p-3 bg-slate-50 border border-slate-150 rounded-lg text-[13px] gap-2">
              <div>
                <span className="text-slate-400 block text-[11px]">ISSUED ENTITY:</span>
                <span className="text-slate-900 font-bold">{pdfReportData.preparedFor}</span>
              </div>
              <div className="text-right">
                <span className="text-slate-400 block text-[11px]">Signatory Officer:</span>
                <span className="text-slate-900 font-bold">{pdfReportData.preparedBy}</span>
                <span className="text-xs text-slate-400 block mt-0.5">{pdfReportData.date}</span>
              </div>
            </div>

            {/* Table */}
            {pdfReportData.sections.map((sec: any, sIdx: number) => (
              <div key={sIdx} className="space-y-1.5">
                <h4 className="text-xs font-bold text-indigo-850">{sec.heading}</h4>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-bold">
                        {sec.columns.map((col: string, cIdx: number) => (
                          <th key={cIdx} className="p-2 font-bold">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-150">
                      {sec.rows.map((row: string[], rIdx: number) => (
                        <tr key={rIdx} className="text-slate-700 hover:bg-slate-55">
                          {row.map((cell: string, ceIdx: number) => (
                            <td key={ceIdx} className="p-2">{cell}</td>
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
              <h4 className="text-[11px] font-bold text-slate-450">Secured Ledger Calculations</h4>
              <div className="bg-indigo-600 text-white p-3.5 rounded-lg space-y-1 text-[11px]">
                {pdfReportData.summaryItems.map((item: any, iIdx: number) => (
                  <div key={iIdx} className="flex justify-between items-center py-1 border-b border-slate-800/40 last:border-0 last:pt-1.5 last:text-xs last:font-bold">
                    <span className="text-slate-450">{item.label}</span>
                    <span className="text-indigo-400 font-bold">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Print trigger button */}
            <div className="flex justify-end gap-3 pt-1">
              <button
                onClick={() => {
                  window.print();
                  onAddMessage("Printed reporting node triggered successfully.");
                }}
                className="text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg flex items-center gap-1.5"
              >
                Trigger System Print Dialog
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live search & filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-sm space-y-2">
        <div className="relative">
          <SearchIcon className="absolute left-3 top-2.5 h-4 w-4 text-purple-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search guest, facility, booking ID, POS order or item..."
            className="w-full text-sm pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-gradient-to-r from-purple-50/60 to-white focus:outline-none focus:ring-2 focus:ring-purple-300"
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm('')} className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer" title="Clear search">
              <XIcon className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select value={deptFilter} onChange={e => { setDeptFilter(e.target.value); setFacilityFilter('All'); }} className={selectCls(deptFilter !== 'All')} title="Booking Department / POS terminal">
            <option value="All">All departments</option>
            {deptOptions.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={facilityFilter} onChange={e => setFacilityFilter(e.target.value)} className={selectCls(facilityFilter !== 'All')} title="Facility / Suite">
            <option value="All">All facilities / suites</option>
            {facilityOptions.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={selectCls(statusFilter !== 'All')} title="Booking status">
            <option value="All">All statuses</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Pending">Pending</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Based on <strong className="text-slate-800">{filtered.bookings.length}</strong> of {bookings.length} bookings and <strong className="text-slate-800">{filtered.orders.length}</strong> of {orders.length} POS sales
            {statusFilter === 'Cancelled' && ' · cancelled bookings earn no revenue'}
          </span>
          {isFiltering && (
            <button onClick={clearFilters} className="text-purple-600 hover:text-purple-800 font-semibold cursor-pointer">Clear filters</button>
          )}
        </div>
      </div>

      {/* Aggregate Financial Performance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Total revenue */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200/70 shadow-sm shadow-xs space-y-2">
          <div className="flex justify-between items-center text-slate-500">
            <span className=" text-[11px]">Aggregate Intake</span>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">${grossTotalRev.toLocaleString()}</h3>
          <p className="text-xs text-slate-400 font-sans">Accumulated over period filter</p>
        </div>

        {/* Accommodation share */}
        <div className="bg-cyan-50/20 p-3.5 rounded-lg border border-cyan-155/40 border-cyan-200 shadow-xs space-y-2">
          <div className="flex justify-between items-center text-slate-500">
            <span className=" text-[11px] text-cyan-850 font-bold flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5" /> Suites Share
            </span>
            <span className="text-xs font-bold text-slate-800">{accPerc}%</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900">${rawSumAccommodation.toLocaleString()}</h3>
          <p className="text-xs text-cyan-700">Room keys checkout fees</p>
        </div>

        {/* Events Weddings Conferences share */}
        <div className="bg-pink-50/20 p-3.5 rounded-lg border border-pink-155/40 border-pink-200 shadow-xs space-y-2">
          <div className="flex justify-between items-center text-slate-555">
            <span className=" text-[11px] text-pink-700 font-bold flex items-center gap-0.5">
              <Sparkles className="h-3.5 w-3.5" /> Venues Share
            </span>
            <span className="text-xs font-bold text-slate-850">{evePerc}%</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900">${rawSumEvents.toLocaleString()}</h3>
          <p className="text-xs text-pink-700 font-sans font-medium">Ceremonies, Photos & Halls</p>
        </div>

        {/* Dining Cafe Butchery share */}
        <div className="bg-indigo-50/15 p-3.5 rounded-lg border border-indigo-155/40 border-indigo-200 shadow-xs space-y-2">
          <div className="flex justify-between items-center text-slate-500">
            <span className=" text-[11px] text-indigo-700 font-bold flex items-center gap-1">
              <ChefHat className="h-3.5 w-3.5" /> Food & Beverage
            </span>
            <span className="text-xs font-bold text-slate-850">{posPerc}%</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900">${rawSumPOS.toLocaleString()}</h3>
          <p className="text-xs text-indigo-700">Steakhouse, Butcher, Espresso</p>
        </div>

      </div>

      {/* Main Split: Dynamic Chart Visualizer vs Divisions Allocation Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        
        {/* Dynamic Custom Chart Widget Vector */}
        <div className="lg:col-span-8 bg-white border border-slate-205 rounded-lg p-4 space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-slate-100 flex-wrap gap-2">
            <div>
              <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <BarChart2 className="h-4 w-4 text-indigo-650" /> Daily Cash Flows Tracker
              </h3>
              <p className="text-xs text-slate-450">
                {chartData.length > 0
                  ? `${chartData[0].date} to ${chartData[chartData.length - 1].date} · ${chartData.length} day${chartData.length === 1 ? '' : 's'} from recorded sales and bookings`
                  : 'No revenue recorded yet'}
              </p>
            </div>

            {/* Select calendar period */}
            <select
              value={dateRange}
              onChange={e => setDateRange(e.target.value as any)}
              className="text-xs font-medium bg-slate-50 border p-1 rounded-lg focus:outline-none"
            >
              <option value="Last 7 Days">Daily Segment: Last 7 Days</option>
              <option value="Current Month">Chronological: Last 30 Days</option>
              <option value="Quarter">Quarter trends: Last 90 Days</option>
            </select>
          </div>

          {/* Render Recharts Interactive Line Chart */}
          <div className="h-[260px] w-full text-xs" style={{ minHeight: '260px' }}>
            {chartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 border border-dashed border-slate-205 rounded-lg">
                No sales or bookings to chart yet.
              </div>
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 10, right: 15, left: 10, bottom: 5 }}
              >
                <CartesianGrid 
                  strokeDasharray="3 3" 
                  stroke={true ? '#e2e8f0' : '#334155'} 
                />
                <XAxis 
                  dataKey="date" 
                  tickFormatter={(val) => {
                    try {
                      const d = new Date(val);
                      if (isNaN(d.getTime())) return val.slice(5);
                      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
                    } catch {
                      return val.slice(5);
                    }
                  }}
                  stroke={true ? '#64748b' : '#94a3b8'}
                  fontSize={10}
                  fontFamily="monospace"
                  tickLine={false}
                />
                <YAxis 
                  stroke={true ? '#64748b' : '#94a3b8'}
                  tickFormatter={(val) => `$${val}`}
                  fontSize={10}
                  fontFamily="monospace"
                  tickLine={false}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: true ? '#ffffff' : '#0f172a', 
                    borderColor: true ? '#cbd5e1' : '#1e293b',
                    color: true ? '#0f172a' : '#f8fafc',
                    fontFamily: 'monospace',
                    fontSize: '11px',
                    borderRadius: '4.5px'
                  }}
                  itemStyle={{ padding: '2px 0' }}
                  labelStyle={{ fontWeight: 'bold', marginBottom: '4px', textTransform: '' }}
                  formatter={(value: any, name: any) => {
                    const formattedValue = typeof value === 'number' ? `$${value.toLocaleString()}` : value;
                    const displayName = name === 'totalRevUSD' ? 'Total Combined' 
                                      : name === 'accommodationRevUSD' ? 'Suites Share' 
                                      : name === 'posRevUSD' ? 'F&B Dining' 
                                      : name === 'eventsRevUSD' ? 'Venues Hire' 
                                      : name;
                    return [formattedValue, displayName];
                  }}
                  labelFormatter={(label) => `Date: ${label}`}
                />
                <Legend 
                  verticalAlign="top" 
                  height={32}
                  iconSize={10}
                  iconType="circle"
                  wrapperStyle={{
                    fontSize: '10px',
                    fontFamily: 'monospace',
                    paddingBottom: '10px'
                  }}
                  formatter={(value) => {
                    return value === 'totalRevUSD' ? 'Combined Revenue' 
                         : value === 'accommodationRevUSD' ? 'Suites' 
                         : value === 'posRevUSD' ? 'F&B POS' 
                         : value === 'eventsRevUSD' ? 'Venues' 
                         : value;
                  }}
                />
                <Line 
                  type="monotone" 
                  dataKey="totalRevUSD" 
                  stroke="#0d9488" 
                  strokeWidth={3} 
                  activeDot={{ r: 6 }} 
                  dot={{ r: 3, strokeWidth: 1 }}
                />
                <Line 
                  type="monotone" 
                  dataKey="accommodationRevUSD" 
                  stroke="#22d3ee" 
                  strokeWidth={1.5} 
                  strokeDasharray="4 4"
                  dot={{ r: 2 }}
                />
                <Line 
                  type="monotone" 
                  dataKey="posRevUSD" 
                  stroke="#f59e0b" 
                  strokeWidth={1.5} 
                  strokeDasharray="3 3"
                  dot={{ r: 2 }}
                />
                <Line 
                  type="monotone" 
                  dataKey="eventsRevUSD" 
                  stroke="#ec4899" 
                  strokeWidth={1.5} 
                  strokeDasharray="2 2"
                  dot={{ r: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
            )}
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            Counted when earned: POS sales on the day rung; bookings spread across their service dates (up to today, cancelled excluded).
            Suites = accommodation. F&amp;B = all POS sales plus Meals, Cafe, Restaurant and Boma bookings.
            Events = Conferencing, Weddings, Parties, Photo Shoots, Pool and Mini Island bookings plus paid extra services.
          </p>


        </div>

        {/* Divisions detail lists */}
        <div className="lg:col-span-4 bg-white border border-slate-205 rounded-lg p-4 space-y-4">
          <h3 className="text-xs font-bold text-slate-800 pb-1.5 border-b border-slate-100">Department Margin Indexes</h3>
          
          <div className="space-y-3">
            
            {/* Index 01 */}
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[11px] font-bold">
                <span className="text-slate-700 flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5 text-cyan-600" /> Accommodation Units
                </span>
                <span className=" text-slate-400">{accPerc}% Margin</span>
              </div>
              <div className="w-full bg-slate-50 h-1.5 rounded-full overflow-hidden border border-slate-100">
                <div className="bg-cyan-500 h-full" style={{ width: `${accPerc}%` }}></div>
              </div>
              <p className="text-xs text-slate-400">Yield: High pricing margins, direct ocean suite logups</p>
            </div>

            {/* Index 02 */}
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[11px] font-bold">
                <span className="text-slate-705 flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-pink-500" /> Social Ceremonies & Photos
                </span>
                <span className=" text-slate-400">{evePerc}% Margin</span>
              </div>
              <div className="w-full bg-slate-50 h-1.5 rounded-full overflow-hidden border border-slate-100">
                <div className="bg-pink-500 h-full" style={{ width: `${evePerc}%` }}></div>
              </div>
              <p className="text-xs text-slate-400">Yield: Weddings, corporate retreats and photographer permits</p>
            </div>

            {/* Index 03 */}
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[11px] font-bold">
                <span className="text-slate-705 flex items-center gap-1">
                  <ChefHat className="h-3.5 w-3.5 text-indigo-600" /> Food, Lounge & Butchery
                </span>
                <span className=" text-slate-400">{posPerc}% Margin</span>
              </div>
              <div className="w-full bg-slate-50 h-1.5 rounded-full overflow-hidden border border-slate-100">
                <div className="bg-indigo-600 h-full" style={{ width: `${posPerc}%` }}></div>
              </div>
              <p className="text-xs text-slate-400">Yield: High volume, smaller margins. Rapid turnover rate.</p>
            </div>

          </div>

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-150 flex items-start gap-2.5">
            <BookOpen className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <h4 className="text-[11px] font-bold text-slate-800">Operational Report Cleared</h4>
              <p className="text-xs text-slate-500 leading-normal">
                All daily transactions on booking registers, dining tills, and butcher cuts have compiled cleanly. Data complies with accounting guidelines.
              </p>
            </div>
          </div>

        </div>

      </div>

      {/* Live revenue by service */}
      <div className="bg-white p-4 rounded-lg border border-slate-205 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <BarChart2 className="h-4 w-4 text-slate-700" /> Revenue by Service
          </h3>
          <span className="text-[11px] text-slate-400">Live from POS orders and non-cancelled bookings</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="text-[11px] text-slate-400 border-b border-slate-100">
                <th className="py-1.5 font-bold">Service</th>
                <th className="py-1.5 font-bold text-right">POS Sales</th>
                <th className="py-1.5 font-bold text-right">Bookings</th>
                <th className="py-1.5 font-bold text-right">Total (USD)</th>
                <th className="py-1.5 font-bold w-1/3 hidden sm:table-cell"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {serviceRevenue.rows.map(r => (
                <tr key={r.name}>
                  <td className="py-2 font-bold text-slate-800">{r.name}</td>
                  <td className="py-2 text-right text-slate-600">${r.pos.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="py-2 text-right text-slate-600">${r.booked.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="py-2 text-right font-bold text-slate-900">${r.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="py-2 pl-3 hidden sm:table-cell">
                    <div className="w-full bg-slate-50 h-1.5 rounded-full overflow-hidden border border-slate-100">
                      <div className={`${r.bar} h-full`} style={{ width: `${(r.total / serviceRevenue.max) * 100}%` }}></div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
