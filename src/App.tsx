import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  Smartphone, 
  Database, 
  CheckCircle, 
  History, 
  Wifi, 
  WifiOff, 
  ShieldAlert, 
  AlertTriangle,
  RefreshCw,
  X,
  Mail,
  SendHorizontal,
  Settings,
  Sliders,
  Check,
  Eye,
  Sun,
  Moon,
  Palette
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Import Types
import { 
  GuestBooking, 
  InventoryItem, 
  POSItem, 
  POSOrder, 
  StaffSchedule, 
  BillingInvoice, 
  RevenueTrendPoint, 
  OperationalRole,
  AuditLog
} from './types';

// Import Mock Data
import { 
  INITIAL_BOOKINGS, 
  INITIAL_INVENTORY, 
  INITIAL_POS_ITEMS, 
  INITIAL_ORDERS, 
  INITIAL_STAFF, 
  INITIAL_INVOICES, 
  INITIAL_REVENUE_TREND, 
  INITIAL_AUDITS 
} from './data';

// Import Modular Components
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Bookings from './components/Bookings';
import POS from './components/POS';
import Inventory from './components/Inventory';
import Scheduling from './components/Scheduling';
import Billing from './components/Billing';
import Analytics from './components/Analytics';
import GuestLedger from './components/GuestLedger';
import AuditLogs from './components/AuditLogs';

// Helper to convert rate
import { CURRIC_RATES, convertCurrency } from './data';

export default function App() {
  // Navigation & Role states
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [currentRole, setCurrentRole] = useState<OperationalRole>('Admin');
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [syncedOverlay, setSyncedOverlay] = useState<boolean>(false);

  const [activeTheme, setActiveTheme] = useState<'Midnight' | 'Slate' | 'Clean White'>(() => {
    try {
      return (localStorage.getItem('crescent_theme') as any) || 'Clean White';
    } catch {
      return 'Clean White';
    }
  });

  const [activeDensity, setActiveDensity] = useState<'Standard' | 'Compact'>(() => {
    try {
      return (localStorage.getItem('crescent_density') as any) || 'Compact';
    } catch {
      return 'Compact';
    }
  });

  const [showSettings, setShowSettings] = useState<boolean>(false);

  // Core database state variables
  const [bookings, setBookings] = useState<GuestBooking[]>(INITIAL_BOOKINGS);
  const [inventory, setInventory] = useState<InventoryItem[]>(INITIAL_INVENTORY);
  const [posItems, setPosItems] = useState<POSItem[]>(INITIAL_POS_ITEMS);
  const [orders, setOrders] = useState<POSOrder[]>(INITIAL_ORDERS);
  const [staff, setStaff] = useState<StaffSchedule[]>(INITIAL_STAFF);
  const [invoices, setInvoices] = useState<BillingInvoice[]>(INITIAL_INVOICES);
  const [revenueTrend, setRevenueTrend] = useState<RevenueTrendPoint[]>(INITIAL_REVENUE_TREND);
  const [audits, setAudits] = useState<AuditLog[]>(INITIAL_AUDITS);
  const [notifications, setNotifications] = useState<any[]>([]);

  // Messages log feed
  const [systemLogs, setSystemLogs] = useState<string[]>([]);
  const [showInboxes, setShowInboxes] = useState<boolean>(false);
  const [showLowStockBox, setShowLowStockBox] = useState<boolean>(false);

  // Load from local storage if available for persistence
  useEffect(() => {
    try {
      const storedBookings = localStorage.getItem('crescent_bookings');
      const storedInventory = localStorage.getItem('crescent_inventory');
      const storedOrders = localStorage.getItem('crescent_orders');
      const storedStaff = localStorage.getItem('crescent_staff');
      const storedInvoices = localStorage.getItem('crescent_invoices');
      const storedAudits = localStorage.getItem('crescent_audits');
      const storedNotis = localStorage.getItem('crescent_notifications');

      if (storedBookings) setBookings(JSON.parse(storedBookings));
      if (storedInventory) setInventory(JSON.parse(storedInventory));
      if (storedOrders) setOrders(JSON.parse(storedOrders));
      if (storedStaff) setStaff(JSON.parse(storedStaff));
      if (storedInvoices) setInvoices(JSON.parse(storedInvoices));
      if (storedAudits) setAudits(JSON.parse(storedAudits));
      if (storedNotis) setNotifications(JSON.parse(storedNotis));
      
      appendLog("System booted securely. Operational databases compiled cleanly from local memory.");
    } catch (e) {
      appendLog("Local Storage access restricted. Fallback mock state engaged successfully.");
    }
  }, []);

  // Update localStorage helper
  const persistState = (key: string, data: any) => {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch(e) {}
  };

  // Add system console log
  const appendLog = (msg: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setSystemLogs(prev => [`[${timestamp}] ${msg}`, ...prev.slice(0, 50)]);
  };

  // Actions
  const appendAuditRecord = (action: string, dept: string, details: string) => {
    const newLog: AuditLog = {
      id: `AD-${Math.floor(100 + Math.random() * 900)}`,
      timestamp: new Date().toISOString(),
      userId: `usr-${currentRole.toLowerCase().slice(0, 4)}`,
      userName: `${currentRole} Clearance`,
      userRole: currentRole,
      action,
      department: dept,
      details
    };
    const updated = [newLog, ...audits];
    setAudits(updated);
    persistState('crescent_audits', updated);
  };

  const handleThemeChange = (theme: 'Midnight' | 'Slate' | 'Clean White') => {
    setActiveTheme(theme);
    try {
      localStorage.setItem('crescent_theme', theme);
    } catch {}
    appendLog(`System UI theme shifted to ${theme.toUpperCase()} for improved visibility.`);
    appendAuditRecord('Change Settings', 'System', `Switched screen theme to ${theme}`);
  };

  const handleDensityChange = (density: 'Standard' | 'Compact') => {
    setActiveDensity(density);
    try {
      localStorage.setItem('crescent_density', density);
    } catch {}
    appendLog(`Density preference altered to ${density.toUpperCase()} list layout scaling.`);
    appendAuditRecord('Change Settings', 'System', `Altered layout density scale to ${density}`);
  };

  // Bookings modification helpers
  const handleAddBooking = (newB: GuestBooking) => {
    const updated = [newB, ...bookings];
    setBookings(updated);
    persistState('crescent_bookings', updated);
    appendAuditRecord('Create Booking', newB.bookingType, `Registered reservation for ${newB.guestName} (${newB.details})`);
    appendLog(`New Guest Booking ${newB.id} registered for ${newB.guestName}.`);
  };

  const handleUpdateBookingStatus = (id: string, status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled') => {
    const updated = bookings.map(b => b.id === id ? { ...b, status } : b);
    setBookings(updated);
    persistState('crescent_bookings', updated);
    
    const target = bookings.find(b => b.id === id);
    if (target) {
      appendAuditRecord('Modify Status', target.bookingType, `Shifted ${target.guestName} status state to ${status}`);
      appendLog(`Adjusted reservation ${id} status parameters to ${status}.`);
    }
  };

  // Inventory logic
  const handleUpdateStock = (id: string, delta: number) => {
    const updated = inventory.map(item => {
      if (item.id === id) {
        const newStock = parseFloat((Math.max(item.stock + delta, 0)).toFixed(1));
        
        // Critical alerts check
        if (newStock <= item.minStockLevel) {
          appendLog(`⚠ CRITICAL RESTOCK NOTICE: ${item.name} stock level fell below trigger volume limit.`);
        }
        return { ...item, stock: newStock, lastUpdated: new Date().toISOString() };
      }
      return item;
    });
    setInventory(updated);
    persistState('crescent_inventory', updated);

    const target = inventory.find(i => i.id === id);
    if (target) {
      appendAuditRecord('Stock Reconciliation', target.department, `Audited stock level for SKU ${target.sku}. Shifted delta by ${delta}`);
    }
  };

  const handleAddInventoryItem = (item: InventoryItem) => {
    const updated = [item, ...inventory];
    setInventory(updated);
    persistState('crescent_inventory', updated);
    appendAuditRecord('Register SKU', item.department, `Added ${item.name} under SKU code ${item.sku}`);
    appendLog(`Supply asset SKU ${item.sku} commissioned into inventory.`);
  };

  // POS addition
  const handleAddOrder = (order: POSOrder) => {
    const updated = [order, ...orders];
    setOrders(updated);
    persistState('crescent_orders', updated);
    
    // Deduct inventory items associated with this POS order
    order.items.forEach(itm => {
      if (itm.posItem.stockId) {
        handleUpdateStock(itm.posItem.stockId, -(itm.quantity));
      }
    });

    // If charged to active booking room, add this to the guest room ledger bill ledger
    if (order.guestBookingId) {
      const bMatch = bookings.find(b => b.id === order.guestBookingId);
      if (bMatch) {
         // Create billing transaction automatically (integrated billing!)
         const matchingInvoiceIndex = invoices.findIndex(i => i.guestBookingId === order.guestBookingId && i.paymentStatus === 'Draft');
         if (matchingInvoiceIndex > -1) {
           const inv = invoices[matchingInvoiceIndex];
           const updatedInvItems = [
             ...inv.items, 
             { description: `POS Order ${order.orderNumber} - compiled from ${order.department}`, amountUSD: order.totalPriceUSD, source: `POS ${order.department}` as any }
           ];
           const subtotal = updatedInvItems.reduce((sum, item) => sum + item.amountUSD, 0);
           const vat = parseFloat((subtotal * 0.16).toFixed(2));
           const refreshedInvs = invoices.map((invoice, idx) => {
             if (idx === matchingInvoiceIndex) {
               return {
                 ...invoice,
                 items: updatedInvItems,
                 subtotalUSD: subtotal,
                 taxUSD: vat,
                 totalUSD: subtotal + vat,
                 convertedTotal: subtotal + vat
               };
             }
             return invoice;
           });
           setInvoices(refreshedInvs);
           persistState('crescent_invoices', refreshedInvs);
           appendLog(`Added dining order ${order.orderNumber} charges onto ${bMatch.guestName} checking ledger.`);
         } else {
           // create a brand new draft invoices
           const subtotal = order.totalPriceUSD;
           const tax = parseFloat((subtotal * 0.16).toFixed(2));
           const newInv: BillingInvoice = {
             id: `INV-${Math.floor(1000 + Math.random() * 9000)}`,
             invoiceNumber: `INV-CRES-2026-000${invoices.length + 1}`,
             guestBookingId: order.guestBookingId,
             guestName: bMatch.guestName,
             guestEmail: bMatch.guestEmail,
             items: [
               { description: `Initial Room Charges - ${bMatch.details}`, amountUSD: bMatch.totalPriceUSD, source: 'Booking' },
               { description: `POS Order ${order.orderNumber} ${order.department}`, amountUSD: order.totalPriceUSD, source: `POS ${order.department}` as any }
             ],
             subtotalUSD: bMatch.totalPriceUSD + order.totalPriceUSD,
             taxUSD: parseFloat(((bMatch.totalPriceUSD + order.totalPriceUSD) * 0.16).toFixed(2)),
             discountUSD: 0,
             totalUSD: (bMatch.totalPriceUSD + order.totalPriceUSD) * 1.16,
             currencySelected: 'USD',
             convertedTotal: (bMatch.totalPriceUSD + order.totalPriceUSD) * 1.16,
             paymentMethod: 'Card',
             paymentStatus: 'Draft',
             notifiedStatus: 'Not Sent',
             timestamp: new Date().toISOString()
           };
           const refreshedInvs = [newInv, ...invoices];
           setInvoices(refreshedInvs);
           persistState('crescent_invoices', refreshedInvs);
           appendLog(`Synthesized room checkout invoice draft ${newInv.invoiceNumber} for ${bMatch.guestName}.`);
         }
      }
    }

    appendAuditRecord('Place Order', order.department, `Dispatched terminal receipt ${order.orderNumber} with total billing USD ${order.totalPriceUSD}`);
    appendLog(`Dispatched order terminal receipt ${order.orderNumber} (${order.items.length} items)`);
  };

  // Staffing schedules
  const handleAddRoster = (st: StaffSchedule) => {
    const updated = [st, ...staff];
    setStaff(updated);
    persistState('crescent_staff', updated);
    appendAuditRecord('Schedule Duty', st.department, `Assigned rotational duties to ${st.staffName} (${st.role})`);
    appendLog(`Staff Shift assigned for ${st.staffName} as ${st.role}.`);
  };

  const handleLogHours = (id: string, hours: number) => {
    const updated = staff.map(st => st.id === id ? { ...st, hoursLogged: hours } : st);
    setStaff(updated);
    persistState('crescent_staff', updated);
    const match = staff.find(st => st.id === id);
    if (match) {
      appendAuditRecord('Log Hours', match.department, `Certified ${hours} clocked shift hours for ${match.staffName}`);
    }
  };

  // Billing settlement
  const handlePayInvoice = (id: string, method: any, currency: any) => {
    const targetRate = CURRIC_RATES.find(c => c.code === currency)?.rate || 1.0;
    const updated = invoices.map(inv => {
      if (inv.id === id) {
        const cTotal = parseFloat((inv.totalUSD * targetRate).toFixed(2));
        
        // update dynamic analytics trend data if invoice fully paid! Clear daily trend.
        const todayDate = new Date().toISOString().split('T')[0];
        const matchTrend = revenueTrend.find(t => t.date === todayDate);
        
        // find room fee vs POS fee from invoice
        const sumB = inv.items.filter(it => it.source === 'Booking').reduce((s, it) => s + it.amountUSD, 0);
        const sumP = inv.items.filter(it => it.source.startsWith('POS')).reduce((s, it) => s + it.amountUSD, 0);
        const sumE = inv.items.filter(it => it.source === 'Extra Service').reduce((s, it) => s + it.amountUSD, 0);

        if (matchTrend) {
          const revisedTrend = revenueTrend.map(t => {
            if (t.date === todayDate) {
              return {
                ...t,
                accommodationRevUSD: t.accommodationRevUSD + sumB,
                posRevUSD: t.posRevUSD + sumP,
                eventsRevUSD: t.eventsRevUSD + sumE,
                totalRevUSD: t.totalRevUSD + inv.totalUSD
              };
            }
            return t;
          });
          setRevenueTrend(revisedTrend);
        } else {
          // add new day
          const newPoint = {
            date: todayDate,
            accommodationRevUSD: sumB,
            posRevUSD: sumP,
            eventsRevUSD: sumE,
            totalRevUSD: inv.totalUSD
          };
          setRevenueTrend([...revenueTrend, newPoint]);
        }

        return {
          ...inv,
          paymentStatus: 'Fully Paid' as const,
          paymentMethod: method,
          currencySelected: currency,
          convertedTotal: cTotal,
          notifiedStatus: 'Sent Automatically' as const
        };
      }
      return inv;
    });
    setInvoices(updated);
    persistState('crescent_invoices', updated);

    const targetInvoice = invoices.find(inv => inv.id === id);
    if (targetInvoice) {
      appendAuditRecord('Settle Invoice', 'Finance', `Cleared checkout total USD ${targetInvoice.totalUSD} via ${method}`);
      appendLog(`Invoice ${targetInvoice.invoiceNumber} paid in full in currency ${currency}. Paid values synchronized.`);
    }
  };

  const handlePayBookingAccommodation = (id: string, amount: number, method: string, currency: string) => {
    // 1. Update booking layout
    const updatedBookings = bookings.map(b => {
      if (b.id === id) {
        const newPayout = parseFloat(((b.payoutAmount || 0) + amount).toFixed(2));
        const newPaidStatus = newPayout >= b.totalPriceUSD ? 'Paid' as const : 'Partial' as const;
        return {
          ...b,
          payoutAmount: newPayout,
          paidStatus: newPaidStatus
        };
      }
      return b;
    });
    setBookings(updatedBookings);
    persistState('crescent_bookings', updatedBookings);

    // 2. Register standard tourism accommodation daily revenue
    const todayDate = new Date().toISOString().split('T')[0];
    const matchTrend = revenueTrend.find(t => t.date === todayDate);
    if (matchTrend) {
      const revisedTrend = revenueTrend.map(t => {
        if (t.date === todayDate) {
          return {
            ...t,
            accommodationRevUSD: parseFloat((t.accommodationRevUSD + amount).toFixed(2)),
            totalRevUSD: parseFloat((t.totalRevUSD + amount).toFixed(2))
          };
        }
        return t;
      });
      setRevenueTrend(revisedTrend);
    } else {
      const newPoint = {
        date: todayDate,
        accommodationRevUSD: amount,
        posRevUSD: 0,
        eventsRevUSD: 0,
        totalRevUSD: amount
      };
      setRevenueTrend([...revenueTrend, newPoint]);
    }

    // 3. Mark any corresponding Draft/Unpaid invoice for this booking as settled if payout completes totalPriceUSD
    const targetB = bookings.find(b => b.id === id);
    if (targetB) {
      const updatedInvoices = invoices.map(inv => {
        if (inv.guestBookingId === id && inv.paymentStatus !== 'Fully Paid') {
          const newPayout = (targetB.payoutAmount || 0) + amount;
          if (newPayout >= targetB.totalPriceUSD) {
            return {
              ...inv,
              paymentStatus: 'Fully Paid' as const,
              paymentMethod: method as any,
              currencySelected: currency as any
            };
          }
        }
        return inv;
      });
      setInvoices(updatedInvoices);
      persistState('crescent_invoices', updatedInvoices);

      appendAuditRecord('Booking Settle', 'Reception', `Processed accommodation rate payment of USD ${amount} for ${targetB.guestName} via ${method}`);
      appendLog(`Settle: Guest ${targetB.guestName} paid $${amount}. Updated status on room ${targetB.details}.`);
    }
  };

  const handleSettleWholeFolio = (bookingId: string, paymentMethod: string, currency: string) => {
    const bookingMatch = bookings.find(b => b.id === bookingId);
    if (bookingMatch) {
      const balance = bookingMatch.totalPriceUSD - (bookingMatch.payoutAmount || 0);
      if (balance > 0) {
        handlePayBookingAccommodation(bookingId, balance, paymentMethod, currency);
      } else {
        appendLog(`Settle Attempt: Guest ${bookingMatch.guestName} folio is already fully settled.`);
      }
    }
  };

  const handleAddInvoice = (inv: BillingInvoice) => {
    const updated = [inv, ...invoices];
    setInvoices(updated);
    persistState('crescent_invoices', updated);
  };

  // Notification triggers
  const handleTriggerNotificationLog = (noti: any) => {
    const updated = [noti, ...notifications];
    setNotifications(updated);
    persistState('crescent_notifications', updated);
    appendAuditRecord('Guest Notification', 'Public Relations', `Dispatched notification ${noti.id} to guest ${noti.guestName} (${noti.type})`);
  };

  // Sync offline data reconciliation (playing offline sync events)
  const handleTriggerSyncLogs = () => {
    // Sync any staff schedule rows labeled PendingOffline
    let syncCount = 0;
    const reconciledStaff = staff.map(st => {
      if (st.syncStatus === 'PendingOffline') {
        syncCount++;
        return { ...st, syncStatus: 'Synced' as const };
      }
      return st;
    });
    setStaff(reconciledStaff);
    persistState('crescent_staff', reconciledStaff);

    if (syncCount > 0) {
      appendAuditRecord('Sync Ledger', 'Security Admin', `Executed offline database merging. Reconciled ${syncCount} pending staff rosters.`);
      appendLog(`Automated sync executed successfully. Merged ${syncCount} offline entries onto Crescent cloud servers.`);
      setSyncedOverlay(true);
    } else {
      appendLog("System check executed: No cached local documents require server synchronization.");
    }
  };

  // Navigation controller
  const navigateToTab = (tab: string) => {
    setCurrentTab(tab);
    appendLog(`Switched console viewpoint to ${tab.toUpperCase()} pane.`);
  };

  return (
    <div className={`min-h-screen bg-slate-100 flex flex-col font-sans relative antialiased text-slate-800 theme-${activeTheme.toLowerCase().replace(' ', '-')} ${activeDensity === 'Compact' ? 'density-compact' : ''}`}>
      
      {/* Dynamic Sync Confirmed Successful Overlay Modal */}
      <AnimatePresence>
        {syncedOverlay && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/80 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          >
            <motion.div 
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="bg-white p-5 rounded border border-slate-200 shadow-xl w-full max-w-sm text-center space-y-4"
            >
              <div className="h-10 w-10 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
                <CheckCircle className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-md font-bold text-slate-900">System Synchronized</h3>
                <p className="text-xs text-slate-500">
                  All local memory staff rosters have been integrated cleanly onto centralized master servers.
                </p>
              </div>

              <button 
                onClick={() => setSyncedOverlay(false)}
                className="w-full text-xs font-mono bg-teal-600 py-2 rounded text-white font-bold hover:bg-teal-700 transition-colors cursor-pointer"
              >
                Return to Cockpit
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sent Notifications History Panel Drawer */}
      <AnimatePresence>
        {showInboxes && (
          <motion.div 
            initial={{ x: 320, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 320, opacity: 0 }}
            className="fixed right-0 top-0 bottom-0 w-80 sm:w-96 bg-white shadow-2xl border-l border-slate-200 z-40 p-5 flex flex-col justify-between"
          >
            <div className="space-y-4 flex-1 overflow-y-auto">
              {/* Header */}
              <div className="flex justify-between items-center border-b pb-3">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-teal-600" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Sent Comms Receipts</h3>
                </div>
                <button 
                  onClick={() => setShowInboxes(false)}
                  className="p-1 rounded text-slate-400 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {notifications.length === 0 ? (
                <div className="py-24 text-center text-slate-450">
                  <Mail className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-bold">No emails dispatched this session.</p>
                  <p className="text-[10px] text-slate-400 mt-1">Actions like updating or creating bookings trigger automatic receipts.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {notifications.map(not => (
                    <div key={not.id} className="p-3 bg-slate-50 border border-slate-200 rounded text-xs space-y-1.5">
                      <div className="flex justify-between items-start">
                        <span className="text-[9px] font-mono bg-emerald-50 text-emerald-850 border border-emerald-100 font-bold px-1.5 py-0.5 rounded">
                          DISPATCHED {not.type}
                        </span>
                        <span className="text-[9px] text-slate-400 font-mono">ID: {not.id}</span>
                      </div>
                      
                      <div>
                        <span className="text-[9px] text-slate-400 block font-mono">RECIPIENT:</span>
                        <strong className="text-slate-800 text-[11px] block">{not.guestName} &lt;{not.guestEmail}&gt;</strong>
                      </div>

                      <div className="bg-white p-2 rounded border border-slate-150 font-mono text-[9px] text-slate-655 overflow-x-auto">
                        <strong>Subject:</strong> {not.subject}<br/><br/>
                        {not.body}
                      </div>

                      <span className="text-[9px] text-slate-400 block text-right">Sent: {new Date(not.sentTime).toLocaleTimeString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t text-center text-[9px] text-slate-400 font-mono">
              The Crescent Auto-Comms Hub v2.1
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Critical Low-Stock Alerts Drawer */}
      <AnimatePresence>
        {showLowStockBox && (
          <motion.div 
            initial={{ x: 320, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 320, opacity: 0 }}
            className="fixed right-0 top-0 bottom-0 w-80 sm:w-96 bg-white shadow-2xl border-l border-slate-200 z-40 p-5 flex flex-col justify-between"
          >
            <div className="space-y-4 flex-1 overflow-y-auto">
              {/* Header */}
              <div className="flex justify-between items-center border-b pb-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-600 animate-pulse" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Low-Stock Active Alerts</h3>
                </div>
                <button 
                  onClick={() => setShowLowStockBox(false)}
                  className="p-1 rounded text-slate-400 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {inventory.filter(item => item.stock <= item.minStockLevel).length === 0 ? (
                <div className="py-24 text-center text-slate-450 font-sans">
                  <CheckCircle className="h-10 w-10 text-emerald-500 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-800">All inventory floors stable.</p>
                  <p className="text-[10px] text-slate-400 mt-1">Every active division is stocked above defined minimum safety thresholds.</p>
                </div>
              ) : (
                <div className="space-y-3 font-mono">
                  {inventory.filter(item => item.stock <= item.minStockLevel).map(item => (
                    <div key={item.id} className="p-3 bg-rose-50/40 border border-rose-100 rounded text-xs space-y-2 text-left">
                      <div className="flex justify-between items-start">
                        <span className="text-[9px] font-mono bg-rose-100 text-rose-800 font-bold px-1.5 py-0.5 rounded uppercase">
                          {item.department} ALERT
                        </span>
                        <span className="text-[8.5px] text-slate-450 font-mono">ID: {item.sku}</span>
                      </div>
                      
                      <div>
                        <strong className="text-slate-900 text-[11px] block text-left">{item.name}</strong>
                        <div className="text-[10px] text-slate-655 mt-1 space-y-0.5 leading-snug">
                          <div>Current: <strong className="text-rose-600">{item.stock} {item.unit}</strong></div>
                          <div>Safety Limit: <strong className="text-slate-705">{item.minStockLevel} {item.unit}</strong></div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 pt-2 border-t border-rose-100/60 justify-between">
                        <button
                          onClick={() => {
                            handleUpdateStock(item.id, 10);
                            appendLog(`Top-up (Alert Rail): Augmented ${item.name} stock level (+10 ${item.unit}).`);
                          }}
                          className="bg-slate-900 hover:bg-slate-800 text-white text-[9.5px] font-bold py-1 px-2.5 rounded transition-all cursor-pointer leading-none"
                        >
                          Bulk Intake +10
                        </button>
                        <button
                          onClick={() => {
                            setShowLowStockBox(false);
                            navigateToTab('inventory');
                          }}
                          className="border border-slate-205 text-slate-600 hover:bg-slate-50 text-[9.5px] font-bold py-1 px-2 rounded transition-all cursor-pointer leading-none"
                        >
                          Locate SKU
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t text-center text-[9px] text-slate-400 font-mono">
              The Crescent Supply-Chains Alert v2.1
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Staff Accessibility & User Settings Panel Drawer */}
      <AnimatePresence>
        {showSettings && (
          <motion.div 
            initial={{ x: 320, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 320, opacity: 0 }}
            className="fixed right-0 top-0 bottom-0 w-80 sm:w-96 bg-white shadow-2xl border-l border-slate-200 z-40 p-5 flex flex-col justify-between"
          >
            <div className="space-y-5 flex-1 overflow-y-auto">
              {/* Header */}
              <div className="flex justify-between items-center border-b pb-3">
                <div className="flex items-center gap-2">
                  <Settings className="h-4 w-4 text-teal-650" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Staff Terminal Settings</h3>
                </div>
                <button 
                  onClick={() => setShowSettings(false)}
                  className="p-1 rounded text-slate-400 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Theme selection container */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-slate-400">
                  <Palette className="h-3.5 w-3.5 text-teal-500" />
                  <span className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-500">High-Density Themes</span>
                </div>
                
                <p className="text-[10px] text-slate-400 font-sans leading-relaxed">
                  Toggle between color profiles specifically optimized for high-density visibility in different work environment lighting.
                </p>

                <div className="grid grid-cols-1 gap-2">
                  {/* Midnight Theme Options Card */}
                  <button
                    onClick={() => handleThemeChange('Midnight')}
                    className={`w-full p-3 rounded border text-left flex items-start gap-3 transition-all cursor-pointer ${
                      activeTheme === 'Midnight' 
                        ? 'bg-slate-900 border-slate-950 text-white shadow-sm ring-1 ring-teal-500' 
                        : 'bg-slate-50 border-slate-200 text-slate-705 hover:bg-slate-100'
                    }`}
                  >
                    <div className="mt-0.5 p-1 bg-slate-950 rounded text-amber-500">
                      <Moon className="h-4 w-4 text-amber-500" />
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-xs font-bold block uppercase tracking-wide">Midnight Blue</span>
                      <span className="text-[9px] block text-slate-400">Low-light optimized, high-visibility dark mode with bold amber details.</span>
                    </div>
                  </button>

                  {/* Slate Theme Options Card */}
                  <button
                    onClick={() => handleThemeChange('Slate')}
                    className={`w-full p-3 rounded border text-left flex items-start gap-3 transition-all cursor-pointer ${
                      activeTheme === 'Slate' 
                        ? 'bg-slate-800 border-slate-900 text-white shadow-sm ring-1 ring-teal-500' 
                        : 'bg-slate-50 border-slate-200 text-slate-705 hover:bg-slate-100'
                    }`}
                  >
                    <div className="mt-0.5 p-1 bg-slate-700 rounded text-teal-400">
                      <Sliders className="h-4 w-4" />
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-xs font-bold block uppercase tracking-wide">Slate Gray</span>
                      <span className="text-[9px] block text-slate-400">Premium cool aesthetic dark mode to decrease eye-fatigue.</span>
                    </div>
                  </button>

                  {/* Clean White Theme Options Card */}
                  <button
                    onClick={() => handleThemeChange('Clean White')}
                    className={`w-full p-3 rounded border text-left flex items-start gap-3 transition-all cursor-pointer ${
                      activeTheme === 'Clean White' 
                        ? 'bg-slate-50 border-slate-350 text-slate-950 shadow-sm ring-1 ring-teal-500' 
                        : 'bg-white border-slate-200 text-slate-705 hover:bg-slate-50'
                    }`}
                  >
                    <div className="mt-0.5 p-1 bg-slate-100 border rounded text-teal-600">
                      <Sun className="h-4 w-4" />
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-xs font-bold block uppercase tracking-wide">Clean White</span>
                      <span className="text-[9px] block text-slate-400">Maximized daylight contrast white background with crisp graphite text.</span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Layout Density Segment */}
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div className="flex items-center gap-1.5 text-slate-400">
                  <Eye className="h-3.5 w-3.5 text-teal-500" />
                  <span className="text-[10px] font-mono tracking-wider font-bold uppercase text-slate-500">Interface Density</span>
                </div>

                <p className="text-[10px] text-slate-400 font-sans leading-relaxed">
                  Compact modes decrease margins and scale grids so you can read and manage more data without scrolling.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleDensityChange('Standard')}
                    className={`p-2 rounded border text-center transition-all cursor-pointer text-xs font-bold font-mono ${
                      activeDensity === 'Standard'
                        ? 'bg-teal-650 border-teal-600 text-white'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Standard
                  </button>
                  <button
                    onClick={() => handleDensityChange('Compact')}
                    className={`p-2 rounded border text-center transition-all cursor-pointer text-xs font-bold font-mono ${
                      activeDensity === 'Compact'
                        ? 'bg-teal-650 border-teal-600 text-white'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Compact (HD)
                  </button>
                </div>
              </div>

              {/* System info / diagnostics */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded text-[9px] font-mono text-slate-500 space-y-1">
                <div className="flex justify-between">
                  <span>TERMINAL DEVICE:</span>
                  <span className="font-bold text-slate-700">MOBILE_COCKPIT_LITE</span>
                </div>
                <div className="flex justify-between">
                  <span>ACTIVE RENDERER:</span>
                  <span className="font-bold text-slate-700">HARDWARE_GPU</span>
                </div>
                <div className="flex justify-between">
                  <span>STORAGE MODE:</span>
                  <span className="font-bold text-slate-700">PERSISTENT_LOCAL_STORAGE</span>
                </div>
              </div>

            </div>

            <div className="pt-3 border-t text-center text-[9px] text-slate-400 font-mono">
              The Crescent Operators Cabin v2.1
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Structural Split: Left Sidebar + Right High-Density Panel */}
      <div className="flex-1 flex flex-col lg:flex-row items-stretch overflow-hidden">
        
        {/* Left rail menu components with teal details */}
        <Sidebar 
          currentTab={currentTab}
          onTabChange={navigateToTab}
          currentRole={currentRole}
          onRoleChange={(role) => {
            setCurrentRole(role);
            appendLog(`Clearance role shifted to ${role}. Access parameters adjusted.`);
          }}
          isOffline={isOffline}
          onOfflineToggle={() => {
            const state = !isOffline;
            setIsOffline(state);
            appendLog(`System parameters shifted to ${state ? 'OFFLINE_COMPANION' : 'ONLINE_SYNCHRONIZED'}.`);
          }}
          onToggleSettings={() => setShowSettings(!showSettings)}
        />

        {/* Right workspace: Header + Content Viewport + Status footer */}
        <div className="flex-1 flex flex-col overflow-y-auto">
          
          {/* High Density Top Controls Bar */}
          <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0 shadow-sm z-10">
            <div className="flex items-center gap-4 lg:gap-6 flex-1">
              
              {/* Intelligent Quick-Search Anchor */}
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 text-xs">🔍</span>
                <input 
                  type="text" 
                  placeholder="Search Guest, Invoice, Stock..." 
                  className="pl-9 pr-4 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs w-56 sm:w-64 md:w-80 font-sans focus:ring-1 focus:ring-teal-500 focus:outline-none focus:bg-white transition-colors"
                  title="Operational Lookup"
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.trim() !== '') {
                      // Silently logged
                      appendLog(`Query lookup submitted: "${val}"`);
                    }
                  }}
                />
              </div>

              <div className="hidden md:block h-6 w-[1px] bg-slate-200"></div>

              {/* Secure Token Clearance Badge */}
              <div className="hidden md:flex items-center gap-2">
                <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-slate-400">LEDGER CONTEXT:</span>
                <span className="text-xs px-2 py-0.5 bg-teal-50 border border-teal-100 text-teal-700 font-bold font-mono rounded">
                  {currentRole.toUpperCase()} CLEARANCE
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              
              {/* Bell / Receipt Trigger */}
              <button 
                onClick={() => setShowInboxes(!showInboxes)}
                className="p-2 text-slate-400 hover:text-teal-600 relative transition-colors cursor-pointer rounded hover:bg-slate-50"
                title="Inspect Dispatch Registers"
              >
                🔔 {notifications.length > 0 && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white animate-pulse"></span>
                )}
              </button>

              <div className="h-6 w-[1px] bg-slate-200"></div>

              {/* Low Stock Notification Badge Trigger */}
              <button 
                onClick={() => setShowLowStockBox(!showLowStockBox)}
                className={`p-1.5 px-2 relative transition-all duration-300 cursor-pointer rounded flex items-center justify-center gap-1.5 ${
                  inventory.filter(item => item.stock <= item.minStockLevel).length > 0 
                  ? 'text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/50 animate-pulse' 
                  : 'text-slate-400 hover:text-teal-600 hover:bg-slate-50'
                }`}
                title="Critical Supply Checkups"
              >
                <AlertTriangle className={`h-4 w-4 ${inventory.filter(item => item.stock <= item.minStockLevel).length > 0 ? 'text-rose-650' : ''}`} />
                {inventory.filter(item => item.stock <= item.minStockLevel).length > 0 && (
                  <span className="text-[9.5px] font-mono font-bold bg-rose-600 text-white px-1.5 py-0.2 rounded-full leading-tight">
                    {inventory.filter(item => item.stock <= item.minStockLevel).length}
                  </span>
                )}
              </button>

              <div className="h-6 w-[1px] bg-slate-200"></div>

              {/* Settings / Interface Preferences Toggle */}
              <button 
                onClick={() => setShowSettings(!showSettings)}
                className="p-2 text-slate-400 hover:text-teal-600 transition-colors cursor-pointer rounded hover:bg-slate-50 flex items-center justify-center animate-[spin_40s_linear_infinite]"
                title="System Themes and Visibility Options"
              >
                <Settings className="h-4 w-4" />
              </button>

              <div className="h-6 w-[1px] bg-slate-200"></div>

              {/* Profile Bubble */}
              <div className="flex items-center gap-2.5">
                <div className="text-right hidden sm:block">
                  <p className="text-xs font-bold text-slate-900 leading-tight">Ops Officer</p>
                  <p className="text-[10px] text-slate-400 font-mono tracking-tighter uppercase">{currentRole}</p>
                </div>
                <div className="w-8 h-8 rounded bg-teal-600 text-white font-mono font-bold text-xs flex items-center justify-center select-none shadow-sm">
                  {currentRole.slice(0, 2).toUpperCase()}
                </div>
              </div>
            </div>
          </header>

          {/* Core Content Segment with Tight Responsive Padding */}
          <main className="flex-1 p-4 md:p-5 lg:p-6 space-y-4 max-w-7xl w-full mx-auto">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentTab}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.12 }}
              >
                {currentTab === 'dashboard' && (
                  <Dashboard 
                    bookings={bookings}
                    inventory={inventory}
                    orders={orders}
                    invoices={invoices}
                    role={currentRole}
                    isOffline={isOffline}
                    onNavigate={navigateToTab}
                    onUpdateBookingStatus={handleUpdateBookingStatus}
                  />
                )}

                {currentTab === 'bookings' && (
                  <Bookings 
                    bookings={bookings}
                    staff={staff}
                    role={currentRole}
                    onAddBooking={handleAddBooking}
                    onUpdateBookingStatus={handleUpdateBookingStatus}
                    onTriggerNotificationLog={handleTriggerNotificationLog}
                  />
                )}

                {currentTab === 'pos' && (
                  <POS 
                    posItems={posItems}
                    orders={orders}
                    bookings={bookings}
                    staff={staff}
                    role={currentRole}
                    isOffline={isOffline}
                    onAddOrder={handleAddOrder}
                    onAddMessage={appendLog}
                    onPayBookingAccommodation={handlePayBookingAccommodation}
                  />
                )}

                {currentTab === 'guestledger' && (
                  <GuestLedger 
                    bookings={bookings}
                    invoices={invoices}
                    orders={orders}
                    role={currentRole}
                    onPayBookingAccommodation={handlePayBookingAccommodation}
                    onSettleWholeFolio={handleSettleWholeFolio}
                    onAddMessage={appendLog}
                  />
                )}

                {currentTab === 'inventory' && (
                  <Inventory 
                    inventory={inventory}
                    orders={orders}
                    role={currentRole}
                    onUpdateStock={handleUpdateStock}
                    onAddInventoryItem={handleAddInventoryItem}
                    onAddMessage={appendLog}
                  />
                )}

                {currentTab === 'scheduling' && (
                  <Scheduling 
                    staff={staff}
                    role={currentRole}
                    isOffline={isOffline}
                    onAddRoster={handleAddRoster}
                    onLogHours={handleLogHours}
                    onTriggerSyncLogs={handleTriggerSyncLogs}
                    onAddMessage={appendLog}
                  />
                )}

                {currentTab === 'billing' && (
                  <Billing 
                    invoices={invoices}
                    bookings={bookings}
                    role={currentRole}
                    onPayInvoice={handlePayInvoice}
                    onAddInvoice={handleAddInvoice}
                    onTriggerNotificationLog={handleTriggerNotificationLog}
                    onAddMessage={appendLog}
                  />
                )}

                {currentTab === 'analytics' && (
                  <Analytics 
                    revenueTrend={revenueTrend}
                    invoices={invoices}
                    bookings={bookings}
                    activeTheme={activeTheme}
                    onTriggerNotificationLog={handleTriggerNotificationLog}
                    onAddMessage={appendLog}
                  />
                )}

                {currentTab === 'auditlogs' && (
                  <AuditLogs 
                    audits={audits}
                    role={currentRole}
                    onAddMessage={appendLog}
                    onAddAudit={appendAuditRecord}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>

          {/* High Density Standard Status Line Footer */}
          <footer className="h-8 bg-white border-t border-slate-200 px-6 flex items-center justify-between text-[10px] text-slate-500 shrink-0 font-sans select-none">
            <div className="flex gap-4 items-center">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                System Health: <strong className="text-emerald-600 font-bold uppercase">Optimal</strong>
              </span>
              <span className="hidden sm:inline text-slate-300">|</span>
              <span className="hidden sm:flex items-center gap-1">
                Sync Latency: <strong className="text-slate-700 font-mono">14ms</strong>
              </span>
              <span className="hidden md:inline text-slate-300">|</span>
              
              {/* Compact Dynamic Log Feed Scroller */}
              <span className="hidden md:flex items-center gap-1 max-w-sm truncate text-slate-450 italic">
                Logs: <span className="text-slate-600 font-mono font-medium ml-1 truncate">{systemLogs[0] || 'Idle secure monitoring.'}</span>
              </span>
            </div>

            <div className="flex gap-4 items-center">
              <span className="hidden lg:inline italic text-slate-400">
                Receipts: <strong className="text-slate-650 font-bold font-mono">{notifications.length} Issued</strong>
              </span>
              <span className="text-slate-300 hidden lg:inline">|</span>
              <span className="font-mono text-slate-400 uppercase">SERVER_NODE: HQ-01</span>
            </div>
          </footer>

        </div>

      </div>

    </div>
  );
}
