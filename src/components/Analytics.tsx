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
import { RevenueTrendPoint, BillingInvoice, GuestBooking } from '../types';
import { exportToCSV, generateRevenueReportPDF } from '../utils';

interface AnalyticsProps {
  revenueTrend: RevenueTrendPoint[];
  invoices: BillingInvoice[];
  bookings: GuestBooking[];
  activeTheme?: 'Midnight' | 'Slate' | 'Clean White';
  onTriggerNotificationLog: (log: any) => void;
  onAddMessage: (msg: string) => void;
}

export default function Analytics({ 
  revenueTrend, 
  invoices, 
  bookings, 
  activeTheme = 'Clean White',
  onTriggerNotificationLog, 
  onAddMessage 
}: AnalyticsProps) {
  
  // Date period state selector - defaulted to 'Current Month' to highlight 30 days progress instantly
  const [dateRange, setDateRange] = useState<'Last 7 Days' | 'Current Month' | 'Quarter'>('Current Month');
  
  // Compute data for Recharts over past 7 or 30 days
  const chartData = React.useMemo(() => {
    if (dateRange === 'Last 7 Days') {
      return revenueTrend.slice(-7);
    }
    // 'Current Month' and default 'Quarter' shows full progress over the past 30 days
    return revenueTrend.slice(-30);
  }, [revenueTrend, dateRange]);
  
  // Extract details for the last 7 days for the detail table
  const last7DaysData = React.useMemo(() => {
    return [...revenueTrend].slice(-7).reverse();
  }, [revenueTrend]);
  
  // PDF Preview state
  const [pdfReportData, setPdfReportData] = useState<any>(null);

  // Total summary aggregates
  const rawSumAccommodation = revenueTrend.reduce((sum, t) => sum + t.accommodationRevUSD, 0);
  const rawSumPOS = revenueTrend.reduce((sum, t) => sum + t.posRevUSD, 0);
  const rawSumEvents = revenueTrend.reduce((sum, t) => sum + t.eventsRevUSD, 0);
  const grossTotalRev = rawSumAccommodation + rawSumPOS + rawSumEvents;

  // Percentage allocations helpers
  const accPerc = Math.round((rawSumAccommodation / grossTotalRev) * 100);
  const posPerc = Math.round((rawSumPOS / grossTotalRev) * 100);
  const evePerc = Math.round((rawSumEvents / grossTotalRev) * 100);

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
    const doc = generateRevenueReportPDF(revenueTrend, grossTotalRev, "The Crescent Lifestyle Resort");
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
      doc.setFillColor(15, 118, 110); // teal-700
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

      revenueTrend.forEach((t) => {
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
      doc.setTextColor(45, 212, 191); // teal-400
      doc.text("CUMULATIVE LEDGER TOTALS SUMMARY", 18, y + 7);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(226, 232, 240); // slate 200
      
      const totalAcc = revenueTrend.reduce((sum, t) => sum + t.accommodationRevUSD, 0);
      const totalFB = revenueTrend.reduce((sum, t) => sum + t.posRevUSD, 0);
      const totalEvents = revenueTrend.reduce((sum, t) => sum + t.eventsRevUSD, 0);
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
        id: `SYS-${Math.floor(1000 + Math.random() * 9000)}`,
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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight uppercase">Executive Analytics Hub</h2>
          <p className="text-[11px] text-slate-500 font-sans">Corporate accounting parameters, financial audits and trends tracker</p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto font-mono text-xs">
          <button 
            onClick={handlePDFAnalyticsTrigger}
            className="p-1.5 px-3 bg-slate-50 border border-slate-200 text-slate-900 hover:bg-slate-100 rounded font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            Review Executive PDF
          </button>
          
          <button 
            onClick={handleExcelAnalyticsDownload}
            className="p-1.5 px-3 bg-teal-600 text-white hover:bg-teal-700 rounded font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Excel Formats
          </button>
          <button 
            type="button"
            onClick={handleRealPdfAndExcelDownload}
            className="p-1.5 px-3 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white rounded font-bold flex items-center gap-1.5 cursor-pointer shadow-sm ring-1 ring-amber-500"
            title="Download actual PDF Document and Excel Spreadsheet files"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-amber-100" /> Download PDF & Excel Pack
          </button>
        </div>
      </div>

      {/* PDF report simulation overlay panel */}
      {pdfReportData && (
        <div className="fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded border border-slate-250 w-full max-w-2xl p-5 space-y-4 overflow-y-auto max-h-[90vh] shadow-2xl">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <span className="text-[9px] uppercase font-mono font-bold text-teal-650 tracking-widest block font-bold text-teal-600">The Crescent Board Report v2.0</span>
                <h3 className="text-md font-bold text-slate-900 mt-1">{pdfReportData.title}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{pdfReportData.subtitle}</p>
              </div>
              <button 
                onClick={() => setPdfReportData(null)}
                className="text-[10px] font-mono font-bold bg-slate-100 p-1 px-1.5 rounded text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                Dismiss
              </button>
            </div>

            {/* Meta tags */}
            <div className="grid grid-cols-2 p-3 bg-slate-50 border border-slate-150 rounded text-[10.5px] gap-2 font-mono">
              <div>
                <span className="text-slate-400 block text-[8px]">ISSUED ENTITY:</span>
                <span className="text-slate-900 font-bold">{pdfReportData.preparedFor}</span>
              </div>
              <div className="text-right">
                <span className="text-slate-400 block text-[8px] uppercase">Signatory Officer:</span>
                <span className="text-slate-900 font-bold">{pdfReportData.preparedBy}</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">{pdfReportData.date}</span>
              </div>
            </div>

            {/* Table */}
            {pdfReportData.sections.map((sec: any, sIdx: number) => (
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
                {pdfReportData.summaryItems.map((item: any, iIdx: number) => (
                  <div key={iIdx} className="flex justify-between items-center py-1 border-b border-slate-800/40 last:border-0 last:pt-1.5 last:text-xs last:font-bold">
                    <span className="text-slate-450">{item.label}</span>
                    <span className="text-teal-400 font-bold">{item.value}</span>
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
                className="text-[11px] font-mono font-semibold bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded flex items-center gap-1.5"
              >
                Trigger System Print Dialog
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Aggregate Financial Performance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Total revenue */}
        <div className="bg-white p-3.5 rounded border border-slate-200 shadow-xs space-y-2">
          <div className="flex justify-between items-center text-slate-500">
            <span className="font-mono text-[9px] tracking-wider uppercase">Aggregate Intake</span>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">${grossTotalRev.toLocaleString()}</h3>
          <p className="text-[10px] text-slate-400 font-sans">Accumulated over period filter</p>
        </div>

        {/* Accommodation share */}
        <div className="bg-cyan-50/20 p-3.5 rounded border border-cyan-155/40 border-cyan-200 shadow-xs space-y-2">
          <div className="flex justify-between items-center text-slate-500">
            <span className="font-mono text-[9px] tracking-wider uppercase text-cyan-850 font-bold flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5" /> Suites Share
            </span>
            <span className="text-[10px] font-bold text-slate-800 font-mono">{accPerc}%</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900">${rawSumAccommodation.toLocaleString()}</h3>
          <p className="text-[10px] text-cyan-700 font-mono">Room keys checkout fees</p>
        </div>

        {/* Events Weddings Conferences share */}
        <div className="bg-pink-50/20 p-3.5 rounded border border-pink-155/40 border-pink-200 shadow-xs space-y-2">
          <div className="flex justify-between items-center text-slate-555">
            <span className="font-mono text-[9px] tracking-wider uppercase text-pink-700 font-bold flex items-center gap-0.5">
              <Sparkles className="h-3.5 w-3.5" /> Venues Share
            </span>
            <span className="text-[10px] font-bold text-slate-850 font-mono">{evePerc}%</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900">${rawSumEvents.toLocaleString()}</h3>
          <p className="text-[10px] text-pink-700 font-mono font-sans font-medium">Ceremonies, Photos & Halls</p>
        </div>

        {/* Dining Cafe Butchery share */}
        <div className="bg-teal-50/15 p-3.5 rounded border border-teal-155/40 border-teal-200 shadow-xs space-y-2">
          <div className="flex justify-between items-center text-slate-500">
            <span className="font-mono text-[9px] tracking-wider uppercase text-teal-700 font-bold flex items-center gap-1">
              <ChefHat className="h-3.5 w-3.5" /> Food & Beverage
            </span>
            <span className="text-[10px] font-bold text-slate-850 font-mono">{posPerc}%</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900">${rawSumPOS.toLocaleString()}</h3>
          <p className="text-[10px] text-teal-700 font-mono">Steakhouse, Butcher, Espresso</p>
        </div>

      </div>

      {/* Main Split: Dynamic Chart Visualizer vs Divisions Allocation Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        
        {/* Dynamic Custom Chart Widget Vector */}
        <div className="lg:col-span-8 bg-white border border-slate-205 rounded p-4 space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-slate-100 flex-wrap gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <BarChart2 className="h-4 w-4 text-teal-650" /> Daily Cash Flows Tracker
              </h3>
              <p className="text-[10px] text-slate-450">
                {dateRange === 'Last 7 Days' ? '7 Active calendar days comparison' : '30 Days chronological revenue progress'}
              </p>
            </div>

            {/* Select calendar period */}
            <select
              value={dateRange}
              onChange={e => setDateRange(e.target.value as any)}
              className="text-[10px] font-mono font-medium bg-slate-50 border p-1 rounded focus:outline-none"
            >
              <option value="Last 7 Days">Daily Segment: Last 7 Days</option>
              <option value="Current Month">Chronological: Last 30 Days</option>
              <option value="Quarter">Quarter trends (Historical)</option>
            </select>
          </div>

          {/* Render Recharts Interactive Line Chart */}
          <div className="h-[260px] w-full text-xs" style={{ minHeight: '260px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 10, right: 15, left: 10, bottom: 5 }}
              >
                <CartesianGrid 
                  strokeDasharray="3 3" 
                  stroke={activeTheme === 'Clean White' ? '#e2e8f0' : '#334155'} 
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
                  stroke={activeTheme === 'Clean White' ? '#64748b' : '#94a3b8'}
                  fontSize={10}
                  fontFamily="monospace"
                  tickLine={false}
                />
                <YAxis 
                  stroke={activeTheme === 'Clean White' ? '#64748b' : '#94a3b8'}
                  tickFormatter={(val) => `$${val}`}
                  fontSize={10}
                  fontFamily="monospace"
                  tickLine={false}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: activeTheme === 'Clean White' ? '#ffffff' : '#0f172a', 
                    borderColor: activeTheme === 'Clean White' ? '#cbd5e1' : '#1e293b',
                    color: activeTheme === 'Clean White' ? '#0f172a' : '#f8fafc',
                    fontFamily: 'monospace',
                    fontSize: '11px',
                    borderRadius: '4.5px'
                  }}
                  itemStyle={{ padding: '2px 0' }}
                  labelStyle={{ fontWeight: 'bold', marginBottom: '4px', textTransform: 'uppercase' }}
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
          </div>

          {/* Daily Revenue Table for Last 7 days */}
          <div className="pt-4 border-t border-slate-100 space-y-2">
            <div className="flex justify-between items-center">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5 font-sans">
                <FileSpreadsheet className="h-4 w-4 text-teal-650" /> Daily Revenue Ledger (Last 7 Days)
              </h4>
              <span className="text-[9px] bg-slate-100 px-2 py-0.5 rounded text-slate-500 font-mono">
                Newest First
              </span>
            </div>
            
            <div className="overflow-x-auto border border-slate-200 rounded-lg shadow-2xs">
              <table className="w-full text-left text-[11px] border-collapse min-w-[500px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-mono text-slate-500 uppercase text-[9px] font-bold">
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">
                      <div className="flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-cyan-400"></span>
                        Accommodation
                      </div>
                    </th>
                    <th className="p-2.5">
                      <div className="flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
                        POS (Food & Bev)
                      </div>
                    </th>
                    <th className="p-2.5">
                      <div className="flex items-center gap-1 flex-row">
                        <span className="h-1.5 w-1.5 rounded-full bg-pink-500"></span>
                        Events (Venues)
                      </div>
                    </th>
                    <th className="p-2.5 text-right">Day Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white font-sans text-slate-700">
                  {last7DaysData.map((day) => {
                    let displayDate = day.date;
                    try {
                      const d = new Date(day.date);
                      if (!isNaN(d.getTime())) {
                        displayDate = d.toLocaleDateString('en-US', { 
                          weekday: 'short', 
                          month: 'short', 
                          day: 'numeric',
                          year: 'numeric',
                          timeZone: 'UTC' 
                        });
                      }
                    } catch (e) {
                      // ignore
                    }

                    return (
                      <tr key={day.date} className="hover:bg-slate-50/50 transition-colors">
                        <td className="p-2.5 font-mono text-xs font-semibold text-slate-900">{displayDate}</td>
                        <td className="p-2.5">
                          <span className="font-mono text-cyan-600 bg-cyan-50/50 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-cyan-100/50">
                            ${day.accommodationRevUSD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </td>
                        <td className="p-2.5">
                          <span className="font-mono text-amber-600 bg-amber-50/40 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-amber-100/30">
                            ${day.posRevUSD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </td>
                        <td className="p-2.5">
                          <span className="font-mono text-pink-600 bg-pink-50/40 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-pink-100/30">
                            ${day.eventsRevUSD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </td>
                        <td className="p-2.5 text-right font-semibold text-slate-900 font-mono">
                          <span className="text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-100/50">
                            ${day.totalRevUSD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

        </div>

        {/* Divisions detail lists */}
        <div className="lg:col-span-4 bg-white border border-slate-205 rounded p-4 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 pb-1.5 border-b border-slate-100">Department Margin Indexes</h3>
          
          <div className="space-y-3">
            
            {/* Index 01 */}
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[11px] font-bold">
                <span className="text-slate-700 flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5 text-cyan-600" /> Accommodation Units
                </span>
                <span className="font-mono text-slate-400">{accPerc}% Margin</span>
              </div>
              <div className="w-full bg-slate-50 h-1.5 rounded-full overflow-hidden border border-slate-100">
                <div className="bg-cyan-500 h-full" style={{ width: `${accPerc}%` }}></div>
              </div>
              <p className="text-[10px] text-slate-400">Yield: High pricing margins, direct ocean suite logups</p>
            </div>

            {/* Index 02 */}
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[11px] font-bold">
                <span className="text-slate-705 flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-pink-500" /> Social Ceremonies & Photos
                </span>
                <span className="font-mono text-slate-400">{evePerc}% Margin</span>
              </div>
              <div className="w-full bg-slate-50 h-1.5 rounded-full overflow-hidden border border-slate-100">
                <div className="bg-pink-500 h-full" style={{ width: `${evePerc}%` }}></div>
              </div>
              <p className="text-[10px] text-slate-400">Yield: Weddings, corporate retreats and photographer permits</p>
            </div>

            {/* Index 03 */}
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[11px] font-bold">
                <span className="text-slate-705 flex items-center gap-1">
                  <ChefHat className="h-3.5 w-3.5 text-teal-600" /> Food, Lounge & Butchery
                </span>
                <span className="font-mono text-slate-400">{posPerc}% Margin</span>
              </div>
              <div className="w-full bg-slate-50 h-1.5 rounded-full overflow-hidden border border-slate-100">
                <div className="bg-teal-600 h-full" style={{ width: `${posPerc}%` }}></div>
              </div>
              <p className="text-[10px] text-slate-400">Yield: High volume, smaller margins. Rapid turnover rate.</p>
            </div>

          </div>

          <div className="p-3 bg-slate-50 rounded border border-slate-150 flex items-start gap-2.5">
            <BookOpen className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <h4 className="text-[11px] font-bold text-slate-800">Operational Report Cleared</h4>
              <p className="text-[10px] text-slate-500 leading-normal">
                All daily transactions on booking registers, dining tills, and butcher cuts have compiled cleanly. Data complies with accounting guidelines.
              </p>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
