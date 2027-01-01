import React, { useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { computeRevenueTrend, uid } from './utils';
import { api, attempt, getAgentState, subscribeAgent } from './api';
import { createSync, Collection, Snapshot, Sync } from './sync';
import { loadSessionToken, saveSessionToken, consumeExpiredNotice, touchActivity, clearActivity } from './auth';
import { useIdleTimeout } from './useIdleTimeout';
import { canAccess, canDeleteInventory, canEditMenu, canUseTerminal, pageLabel } from './permissions';
import SessionWarning from './components/SessionWarning';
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
  InventoryItem, CurrencyType, GoodsReceipt, Quotation, PosSession, Expense, StockIssue, StockCount, Supplier, CustomerAccount, AccountPayment, 
  POSItem, 
  POSOrder, 
  StaffSchedule, 
  BillingInvoice, 
  OperationalRole,
  AuditLog,
  AppUser,
  PasswordResetRequest,
  OrderStatus
} from './types';

// Built-in menu items, used to restore deleted ones
import { INITIAL_POS_ITEMS } from './data';

// Import Modular Components
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Bookings from './components/Bookings';
import POS from './components/POS';
import Inventory from './components/Inventory';
import Scheduling from './components/Scheduling';
import Billing from './components/Billing';
import Analytics from './components/Analytics';
import Reports from './components/Reports';
import { bookingAfterInvoice, coveredByFolio, folioOf, paidEarlier, roomPaid, roomStatus } from './folio';
import { cents } from './saleMoney';
import GuestLedger from './components/GuestLedger';
import AuditLogs from './components/AuditLogs';
import TrainingGuide from './components/TrainingGuide';
import UserManagement from './components/UserManagement';
import Login from './components/Login';
import ChangePasswordModal from './components/ChangePasswordModal';
import UserActivityModal from './components/UserActivityModal';
import Kitchen from './components/Kitchen';
import CompanySettingsPage from './components/CompanySettingsPage';
import { CompanySettings, DEFAULT_COMPANY } from './company';
import GoodsReceiving from './components/GoodsReceiving';
import Quotations from './components/Quotations';
import Expenses from './components/Expenses';
import CustomerAccounts from './components/CustomerAccounts';
import StockIssuing from './components/StockIssuing';
import Suppliers from './components/Suppliers';
import { PriceChange, newSellingPrice } from './stockIssues';
import Sales from './components/Sales';
import Transactions from './components/Transactions';
import ZReports from './components/ZReports';
import { netOrders, TERMINALS } from './sales';
import { billedIn } from './invoiceMoney';
import { effectiveVatRate, invoiceTotals, withoutAddedVat } from './vat';

// Helper to convert rate
import { registerCurrencies } from './currencies';
import { menuAfterMove } from './menuFromStock';
import Requisitions from './components/Requisitions';
import { Requisition } from './requisitions';
import { currencyRates, isStockTracked, buildInventoryForPosItem, withoutServiceStock } from './data';

const TAB_TITLES: Record<string, string> = {
  dashboard: 'Dashboard', bookings: 'Bookings', guestledger: 'Guest Ledger', pos: 'Point of Sale', kitchen: 'Kitchen',
  inventory: 'Inventory', receiving: 'Goods Receiving', scheduling: 'Staff Roster', sales: 'Sales', transactions: 'Transactions', zreports: 'Z-Reports', billing: 'Billing', quotations: 'Quotations', accounts: 'Customer Accounts', expenses: 'Expenses', requisitions: 'Requisitions', issuing: 'Stock Issuing', suppliers: 'Suppliers', reports: 'Reports', analytics: 'Analytics', auditlogs: 'Audit Logs', training: 'Training Guide', users: 'User Management', settings: 'Settings'
};

// App state keys and the server collection each one is stored in
const COLLECTION_FOR: Record<string, Collection> = {
  crescent_bookings: 'bookings', crescent_inventory: 'inventory', crescent_pos_items: 'posItems', crescent_orders: 'orders',
  crescent_staff: 'staff', crescent_invoices: 'invoices', crescent_notifications: 'notifications', crescent_settings: 'settings', crescent_quotations: 'quotations', crescent_expenses: 'expenses', crescent_customer_accounts: 'customerAccounts', crescent_account_payments: 'accountPayments', crescent_stock_issues: 'stockIssues', crescent_suppliers: 'suppliers',
};
const POLL_MS = 3000;
const TIMEOUT_NOTICE = 'You were signed out because of inactivity. Please sign in again.';

export default function App() {
  // Navigation & Role states
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [accessNotice, setAccessNotice] = useState('');
  const [activityUserId, setActivityUserId] = useState<string | null>(null);
  const [showChangePw, setShowChangePw] = useState(false);
  const [resetRequests, setResetRequests] = useState<PasswordResetRequest[]>([]);
  const [token, setToken] = useState<string | null>(() => loadSessionToken());
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const [saveError, setSaveError] = useState('');
  const syncRef = useRef<Sync | null>(null);
  const [logoutNotice, setLogoutNotice] = useState<string>(() => (consumeExpiredNotice() ? TIMEOUT_NOTICE : ''));
  const agent = useSyncExternalStore(subscribeAgent, getAgentState);
  const isOffline = !connected || agent.mode === 'offline';
  const [syncedOverlay, setSyncedOverlay] = useState<boolean>(false);

  // Core database state variables
  const [bookings, setBookings] = useState<GuestBooking[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [posItems, setPosItems] = useState<POSItem[]>([]);
  const [orders, setOrders] = useState<POSOrder[]>([]);
  const [deletedDefaultIds, setDeletedDefaultIds] = useState<string[]>([]);
  const [staff, setStaff] = useState<StaffSchedule[]>([]);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [customerAccounts, setCustomerAccounts] = useState<CustomerAccount[]>([]);
  const [accountPayments, setAccountPayments] = useState<AccountPayment[]>([]);
  const [stockIssues, setStockIssues] = useState<StockIssue[]>([]);
  const [stockCounts, setStockCounts] = useState<StockCount[]>([]);
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [posSessions, setPosSessions] = useState<PosSession[]>([]);
  const [audits, setAudits] = useState<AuditLog[]>([]);
  // Sales less voids and returns
  const liveOrders = useMemo(() => netOrders(orders), [orders]);
  // Daily revenue trend derived from real orders, bookings and paid invoices
  const revenueTrend = useMemo(() => computeRevenueTrend(liveOrders, bookings, invoices), [liveOrders, bookings, invoices]);
  // What the menu sells each stock item for
  const sellingPrices = useMemo(() => {
    const prices: Record<string, number[]> = {};
    for (const i of posItems) (prices[i.stockId || `INV-${i.id}`] ||= []).push(i.priceUSD);
    return prices;
  }, [posItems]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [company, setCompany] = useState<CompanySettings>(DEFAULT_COMPANY);
  const [goodsReceipts, setGoodsReceipts] = useState<GoodsReceipt[]>([]);

  // Signed-in user (a suspended or deleted account is signed out automatically)
  const currentUser = users.find(u => u.id === sessionUserId && u.status === 'Active') || null;
  const currentRole: OperationalRole = currentUser?.role || 'Receptionist';

  // Messages log feed
  const [systemLogs, setSystemLogs] = useState<string[]>([]);
  const [showInboxes, setShowInboxes] = useState<boolean>(false);
  const [showLowStockBox, setShowLowStockBox] = useState<boolean>(false);

  const applySnapshot = (s: Snapshot) => {
    const c = s.collections;
    setBookings(c.bookings);
    setInventory(withoutServiceStock(c.inventory, c.posItems));
    setPosItems(c.posItems);
    setDeletedDefaultIds(c.posDeleted.map(d => d.id));
    setOrders(c.orders);
    setStaff(c.staff);
    setInvoices(c.invoices.map(withoutAddedVat));
    setNotifications(c.notifications);
    setAudits(c.audits);
    const loaded = { ...DEFAULT_COMPANY, ...c.settings[0] };
    registerCurrencies(loaded);
    setCompany(loaded);
    setGoodsReceipts(c.goodsReceived);
    setQuotations(c.quotations);
    setStockIssues(c.stockIssues || []);
    setStockCounts(c.stockCounts || []);
    setRequisitions(c.requisitions || []);
    setSuppliers(c.suppliers || []);
    setExpenses(c.expenses || []); // a copy saved by an older version of the app has none
    setCustomerAccounts(c.customerAccounts || []);
    setAccountPayments(c.accountPayments || []);
    setPosSessions(c.posSessions);
    setUsers(s.users);
    setResetRequests(s.resetRequests);
    setSessionUserId(s.me);
  };

  const endSession = (notice: string) => {
    syncRef.current?.stop();
    syncRef.current = null;
    clearActivity();
    saveSessionToken(null);
    setToken(null);
    setSessionUserId(null);
    setUsers([]);
    setShowChangePw(false);
    setActivityUserId(null);
    setSaveError('');
    setConnected(true);
    setLogoutNotice(notice);
  };

  // While signed in, keep this screen in step with the server database
  useEffect(() => {
    if (!token) return;
    const sync = createSync({
      onSnapshot: applySnapshot,
      onConnection: setConnected,
      onRejected: message => setSaveError(message),
      onSignedOut: () => endSession('Your session has ended. Please sign in again.'),
    });
    syncRef.current = sync;
    void sync.refresh(true);
    const timer = window.setInterval(() => void sync.refresh(), POLL_MS);
    const warnUnsaved = (e: BeforeUnloadEvent) => { if (sync.hasUnsaved()) e.preventDefault(); };
    window.addEventListener('beforeunload', warnUnsaved);
    return () => {
      sync.stop();
      window.clearInterval(timer);
      window.removeEventListener('beforeunload', warnUnsaved);
    };
  }, [token]);

  // Sends changed records to the server
  const persistState = (key: string, data: any[]) => {
    const collection = COLLECTION_FOR[key];
    if (collection) syncRef.current?.save(collection, data);
    else if (key === 'crescent_pos_deleted') syncRef.current?.save('posDeleted', data.map(id => ({ id })));
  };

  // Add system console log
  const appendLog = (msg: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setSystemLogs(prev => [`[${timestamp}] ${msg}`, ...prev.slice(0, 50)]);
  };

  // Actions
  const appendAuditRecord = (action: string, dept: string, details: string) => {
    const newLog: AuditLog = {
      id: uid('AD'),
      timestamp: new Date().toISOString(),
      userId: currentUser?.id || 'system',
      userName: currentUser?.name || 'System',
      userRole: currentRole,
      action,
      department: dept,
      details
    };
    setAudits(prev => [newLog, ...prev]);
    syncRef.current?.add('audits', newLog);
  };

  // Bookings modification helpers
  const handleAddBooking = (newB: GuestBooking) => {
    const updated = [{ ...newB, vatRate: effectiveVatRate(company) }, ...bookings];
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
        const newStock = parseFloat((Math.max(item.stock + delta, 0)).toFixed(3));
        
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

  // The server refuses it for anyone but an Admin or General Manager, or while a menu item sells from the item
  const handleDeleteInventoryItem = (id: string) => {
    const target = inventory.find(i => i.id === id);
    if (!target || !canDeleteInventory(currentRole)) return;
    setInventory(inventory.filter(i => i.id !== id));
    syncRef.current?.remove('inventory', id);
    appendAuditRecord('Delete SKU', target.department, `Deleted ${target.name} (SKU ${target.sku}) with ${target.stock} ${target.unit} in stock`);
    appendLog(`Stock item ${target.sku} deleted from inventory.`);
  };

  // Spreadsheet import: all rows are saved together
  const handleImportInventory = (added: InventoryItem[], changed: InventoryItem[], fileName: string) => {
    const byId = new Map(changed.map(i => [i.id, i]));
    const updated = [...added, ...inventory.map(i => byId.get(i.id) || i)];
    setInventory(updated);
    persistState('crescent_inventory', updated);
    appendAuditRecord('Import Inventory', 'Inventory', `Imported ${fileName}: ${added.length} item(s) added, ${changed.length} updated`);
    appendLog(`Inventory import: ${added.length} added, ${changed.length} updated.`);
  };

  const handleSaveCompany = (next: CompanySettings) => {
    registerCurrencies(next);
    setCompany(next);
    persistState('crescent_settings', [next]);
    appendAuditRecord('Update Settings', 'Security Admin', `Updated settings for ${next.name}: VAT ${next.vatRate}% (prices ${next.pricesIncludeVat ? 'include' : 'exclude'} VAT), 1 USD = ZAR ${next.zarRate}, BWP ${next.bwpRate || 'not set'}${(next.currencies || []).length ? `; other currencies ${(next.currencies || []).map(c => `${c.code} ${c.rate}${c.active ? '' : ' (off)'}${c.cash ? ' cash' : ''}`).join(', ')}` : ''}`);
  };

  // The server adds the received quantities to stock; the new levels arrive as soon as it confirms
  const handleReceiveGoods = (receipt: GoodsReceipt) => {
    setGoodsReceipts(prev => [receipt, ...prev]);
    syncRef.current?.add('goodsReceived', receipt);
    appendAuditRecord('Receive Goods', 'Inventory', `${receipt.grnNumber} from ${receipt.supplier}: ${receipt.items.map(i => `${i.quantity} ${i.unit} ${i.name}`).join(', ')}`);
    appendLog(`Goods received from ${receipt.supplier} (${receipt.grnNumber}).`);
  };

  // The server does the work (stock, invoice, audit) in one step; the screen then reloads from it
  // Requisitions are submitted and decided on the server, which numbers them and moves them along the approval steps
  const handleSubmitRequisition = async (doc: object) => {
    await api('POST', '/requisitions', doc);
    await syncRef.current?.refresh(true);
  };
  const handleDecideRequisition = async (r: Requisition, decision: 'approve' | 'reject', note: string) => {
    try { await api('POST', `/requisitions/${encodeURIComponent(r.id)}/decision`, { decision, note, status: r.status }); }
    finally { await syncRef.current?.refresh(true); }
  };
  const handleFlagRequisition = async (r: Requisition, note: string) => {
    try { await api('POST', `/requisitions/${encodeURIComponent(r.id)}/flag`, { note, status: r.status }); }
    finally { await syncRef.current?.refresh(true); }
  };
  const handleClarifyRequisition = async (r: Requisition, note: string, details?: object) => {
    try { await api('POST', `/requisitions/${encodeURIComponent(r.id)}/clarify`, { note, details }); }
    finally { await syncRef.current?.refresh(true); }
  };
  const requisitionCall = (r: Requisition, action: string) => async (body: object) => {
    try { await api('POST', `/requisitions/${encodeURIComponent(r.id)}/${action}`, body); }
    finally { await syncRef.current?.refresh(true); }
  };
  const handleCancelRequisition = async (r: Requisition) => {
    try { await api('POST', `/requisitions/${encodeURIComponent(r.id)}/cancel`, {}); }
    finally { await syncRef.current?.refresh(true); }
  };

  const handleSaleAction = async (orderId: string, action: 'void' | 'return', body: object) => {
    await api('POST', `/sales/${encodeURIComponent(orderId)}/${action}`, body);
    await syncRef.current?.refresh(true);
  };

  const handleOpenSession = async (terminal: string, openingFloat: Record<string, number>) => {
    await api('POST', '/pos-sessions', { terminal, openingFloat });
    await syncRef.current?.refresh(true);
  };
  const handleCloseSession = async (id: string, counted: Record<string, number>, notes: string) => {
    // A sale still on its way to the server would be missing from the Z-report
    if (syncRef.current?.hasUnsaved()) throw new Error('Some sales are still being saved. Wait a moment, then close the session.');
    await api('POST', `/pos-sessions/${encodeURIComponent(id)}/close`, { counted, notes });
    await syncRef.current?.refresh(true);
  };

  const handleSaveQuotation = (quote: Quotation) => {
    const existing = quotations.find(q => q.id === quote.id);
    const updated = existing ? quotations.map(q => q.id === quote.id ? quote : q) : [quote, ...quotations];
    setQuotations(updated);
    persistState('crescent_quotations', updated);
    const action = !existing ? 'Create Quotation' : existing.status !== quote.status ? 'Quotation Status' : 'Update Quotation';
    appendAuditRecord(action, 'Finance', `${quote.quoteNumber || 'New quotation'} for ${quote.customerName}: USD ${quote.totalUSD.toFixed(2)}, ${quote.status}`);
  };

  // The server takes the stock off the shelf, numbers the issue and writes the audit entry; the new levels arrive when it confirms
  const handleIssueStock = (issue: StockIssue) => {
    setStockIssues(prev => [issue, ...prev]);
    syncRef.current?.add('stockIssues', issue);
  };
  // The server compares the count with the stock on record, numbers it and (when asked) sets the stock to the count
  const handleRecordStockCount = (count: StockCount, adjust: boolean) => {
    setStockCounts(prev => [count, ...prev]);
    syncRef.current?.add('stockCounts', { ...count, adjust });
  };
  const handleCloseIssue = (issue: StockIssue) => {
    const closed: StockIssue = { ...issue, status: 'Closed' };
    setStockIssues(prev => prev.map(i => i.id === issue.id ? closed : i));
    syncRef.current?.save('stockIssues', stockIssues.map(i => i.id === issue.id ? closed : i));
  };

  // One stock item's details and selling price. A menu item that sells from it takes the new price too.
  const handleUpdateInventoryItem = (item: InventoryItem, sellingPrice: number | null) => {
    const updated = inventory.map(i => i.id === item.id ? item : i);
    setInventory(updated);
    persistState('crescent_inventory', updated);
    const before = inventory.find(i => i.id === item.id);
    let menu = before ? menuAfterMove(posItems, before, item) : posItems;
    if (sellingPrice !== null) menu = menu.map(m => (m.stockId || `INV-${m.id}`) === item.id ? { ...m, priceUSD: sellingPrice } : m);
    setPosItems(menu);
    persistState('crescent_pos_items', menu);
    appendAuditRecord('Update SKU', item.department, `Updated ${item.name} (SKU ${item.sku}): cost USD ${item.unitCostUSD.toFixed(2)}, selling price ${sellingPrice === null ? 'not set' : `USD ${sellingPrice.toFixed(2)}`}`);
  };

  // Bulk selling price change for the ticked items, saved together with the menu prices it moves
  const handleChangeSellingPrices = (ids: string[], change: PriceChange) => {
    const chosen = new Set(ids);
    const updated = inventory.map(i => {
      if (!chosen.has(i.id)) return i;
      const linked = posItems.find(m => (m.stockId || `INV-${m.id}`) === i.id);
      const base = linked ? linked.priceUSD : i.sellingPriceUSD;
      return { ...i, sellingPriceUSD: newSellingPrice(base ?? 0, change), lastUpdated: new Date().toISOString() };
    });
    const menu = posItems.map(m => chosen.has(m.stockId || `INV-${m.id}`) ? { ...m, priceUSD: newSellingPrice(m.priceUSD, change) } : m);
    setInventory(updated);
    setPosItems(menu);
    persistState('crescent_inventory', updated);
    persistState('crescent_pos_items', menu);
    const what = change.mode === 'set' ? `set to USD ${change.value.toFixed(2)}` : `${change.mode === 'increase' ? 'increased' : 'decreased'} by ${change.value}%`;
    appendAuditRecord('Bulk Selling Price', 'Inventory', `Selling price ${what} for ${ids.length} item(s): ${updated.filter(i => chosen.has(i.id)).slice(0, 20).map(i => `${i.sku} USD ${(i.sellingPriceUSD ?? 0).toFixed(2)}`).join(', ')}${ids.length > 20 ? ', …' : ''}`);
  };

  // The server numbers the expense and writes the audit entries for capturing, editing and deleting it
  const handleSaveExpense = (expense: Expense, isNew: boolean) => {
    const updated = isNew ? [expense, ...expenses] : expenses.map(e => e.id === expense.id ? expense : e);
    setExpenses(updated);
    persistState('crescent_expenses', updated);
  };
  // The server numbers accounts and receipts, keeps account names unique and writes the audit entries
  const handleSaveAccount = (account: CustomerAccount, isNew: boolean) => {
    const updated = isNew ? [account, ...customerAccounts] : customerAccounts.map(a => a.id === account.id ? account : a);
    setCustomerAccounts(updated);
    persistState('crescent_customer_accounts', updated);
  };
  const handleDeleteAccount = (account: CustomerAccount) => {
    setCustomerAccounts(prev => prev.filter(a => a.id !== account.id));
    syncRef.current?.remove('customerAccounts', account.id);
  };
  const handleAddAccountPayment = (payment: AccountPayment) => {
    const updated = [payment, ...accountPayments];
    setAccountPayments(updated);
    persistState('crescent_account_payments', updated);
  };
  const handleDeleteAccountPayment = (payment: AccountPayment) => {
    setAccountPayments(prev => prev.filter(p => p.id !== payment.id));
    syncRef.current?.remove('accountPayments', payment.id);
  };
  // The server records who registered a supplier, keeps names unique, and carries a rename over to the stock items
  const handleSaveSupplier = (supplier: Supplier, isNew: boolean) => {
    const updated = isNew ? [supplier, ...suppliers] : suppliers.map(s => s.id === supplier.id ? supplier : s);
    setSuppliers(updated);
    persistState('crescent_suppliers', updated);
  };
  const handleDeleteSupplier = (supplier: Supplier) => {
    setSuppliers(prev => prev.filter(s => s.id !== supplier.id));
    syncRef.current?.remove('suppliers', supplier.id);
  };
  const handleDeleteExpense = (expense: Expense) => {
    setExpenses(prev => prev.filter(e => e.id !== expense.id));
    syncRef.current?.remove('expenses', expense.id);
  };

  // Custom POS menu items
  // A custom item is registered in inventory in the same step, so the menu and stock never drift apart
  const handleAddPosItem = (item: POSItem, openingStock = 0) => {
    let menuItem = item;
    if (isStockTracked(item)) {
      const invItem = buildInventoryForPosItem(item, openingStock);
      menuItem = { ...item, stockId: invItem.id };
      const updatedInv = [invItem, ...inventory];
      setInventory(updatedInv);
      persistState('crescent_inventory', updatedInv);
      appendAuditRecord('Register SKU', invItem.department, `Auto-registered ${invItem.name} (SKU ${invItem.sku}) in inventory from POS custom item, opening stock ${openingStock}`);
    }
    const updated = [...posItems, menuItem];
    setPosItems(updated);
    persistState('crescent_pos_items', updated);
    appendAuditRecord('Add Menu Item', item.department, `Added custom menu item "${item.name}" at USD ${item.priceUSD.toFixed(2)}`);
    appendLog(`Custom menu item "${item.name}" added to ${item.department} terminal${isStockTracked(item) ? ' and to inventory' : ''}.`);
  };

  const handleUpdatePosItem = (item: POSItem) => {
    const before = posItems.find(i => i.id === item.id);
    if (!before) return;
    // A service changed into goods needs a stock record, starting at zero
    const nowCounted = !isStockTracked(before) && isStockTracked(item);
    const record = nowCounted ? buildInventoryForPosItem(item, 0) : null;
    const saved = record ? { ...item, stockId: record.id } : item;
    const updated = posItems.map(i => (i.id === item.id ? saved : i));
    setPosItems(updated);
    persistState('crescent_pos_items', updated);
    if (record) {
      const updatedInv = [record, ...inventory.filter(i => i.id !== record.id)];
      setInventory(updatedInv);
      persistState('crescent_inventory', updatedInv);
    } else if (item.stockId && before.name !== item.name) {
      const updatedInv = inventory.map(i => (i.id === item.stockId ? { ...i, name: item.name, lastUpdated: new Date().toISOString() } : i));
      setInventory(updatedInv);
      persistState('crescent_inventory', updatedInv);
    }
    appendAuditRecord('Edit Menu Item', item.department, `Edited menu item "${before.name}" (USD ${before.priceUSD.toFixed(2)}) -> "${item.name}" (USD ${item.priceUSD.toFixed(2)})`);
    appendLog(`Menu item "${item.name}" updated on ${item.department} terminal.`);
  };

  const handleRemovePosItem = (itemId: string) => {
    const target = posItems.find(i => i.id === itemId);
    if (!target) return;
    const updated = posItems.filter(i => i.id !== itemId);
    setPosItems(updated);
    persistState('crescent_pos_items', updated);
    // Remember deleted built-in items so they are not re-added on the next load
    if (INITIAL_POS_ITEMS.some(d => d.id === itemId)) {
      setDeletedDefaultIds(prev => {
        const next = prev.includes(itemId) ? prev : [...prev, itemId];
        persistState('crescent_pos_deleted', next);
        return next;
      });
    }
    appendAuditRecord('Remove Menu Item', target.department, `Removed ${target.custom ? 'custom' : 'built-in'} menu item "${target.name}"`);
    appendLog(`Menu item "${target.name}" removed from ${target.department} terminal.`);
  };

  // Bring back deleted built-in items for one terminal (original names and prices)
  const handleRestoreDefaultItems = (department: POSItem['department']) => {
    const toRestore = INITIAL_POS_ITEMS.filter(d => d.department === department && !posItems.some(i => i.id === d.id));
    if (toRestore.length === 0) return;
    const updated = [...posItems, ...toRestore];
    setPosItems(updated);
    persistState('crescent_pos_items', updated);
    const restoredIds = toRestore.map(i => i.id);
    setDeletedDefaultIds(prev => {
      const next = prev.filter(id => !restoredIds.includes(id));
      persistState('crescent_pos_deleted', next);
      return next;
    });
    appendAuditRecord('Restore Menu Items', department, `Restored ${toRestore.length} built-in menu item(s)`);
    appendLog(`Restored ${toRestore.length} built-in menu item(s) on ${department} terminal.`);
  };

  // Edit the rate / room of a stay from the Suite Room Rate terminal
  const handleUpdateBookingDetails = (id: string, changes: { details: string; totalPriceUSD: number }) => {
    const target = bookings.find(b => b.id === id);
    if (!target) return;
    const updated = bookings.map(b => (b.id === id ? { ...b, ...changes } : b));
    setBookings(updated);
    persistState('crescent_bookings', updated);
    appendAuditRecord('Edit Stay Rate', target.bookingType, `Edited ${target.guestName}: room "${target.details}" -> "${changes.details}", rate USD ${target.totalPriceUSD.toFixed(2)} -> ${changes.totalPriceUSD.toFixed(2)}`);
    appendLog(`Stay ${id} for ${target.guestName} updated from the Suite Room Rate terminal.`);
  };

  // POS addition
  // Returns an error message when the order cannot be fulfilled from inventory (nothing is recorded then)
  const handleAddOrder = (order: POSOrder): string | null => {
    // Total demand per inventory record across all lines of the ticket
    const demand: Record<string, { qty: number; name: string }> = {};
    for (const itm of order.items) {
      if (!isStockTracked(itm.posItem)) continue;
      const stockId = itm.posItem.stockId;
      if (!stockId || !inventory.some(i => i.id === stockId)) {
        return `"${itm.posItem.name}" is not in inventory, so it cannot be sold.`;
      }
      demand[stockId] = { qty: (demand[stockId]?.qty || 0) + itm.quantity, name: itm.posItem.name };
    }
    for (const [stockId, d] of Object.entries(demand)) {
      const inv = inventory.find(i => i.id === stockId)!;
      if (d.qty > inv.stock) {
        return `Insufficient stock for "${d.name}": ${inv.stock} ${inv.unit} available, ${d.qty} requested.`;
      }
    }

    const updated = [order, ...orders];
    setOrders(updated);
    persistState('crescent_orders', updated);

    // Deduct all stock in one pass (separate updates would overwrite each other)
    if (Object.keys(demand).length > 0) {
      const now = new Date().toISOString();
      const updatedInv = inventory.map(inv => {
        const d = demand[inv.id];
        if (!d) return inv;
        const newStock = parseFloat((inv.stock - d.qty).toFixed(3));
        if (newStock <= inv.minStockLevel) {
          appendLog(`⚠ CRITICAL RESTOCK NOTICE: ${inv.name} stock level fell below trigger volume limit.`);
        }
        return { ...inv, stock: newStock, lastUpdated: now };
      });
      setInventory(updatedInv);
      persistState('crescent_inventory', updatedInv);
      appendAuditRecord('Deduct Stock', order.department, `Order ${order.orderNumber} deducted ${Object.values(demand).map(d => `${d.qty} x ${d.name}`).join(', ')} from inventory`);
    }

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
           const totals = invoiceTotals(subtotal, effectiveVatRate(company));
           const refreshedInvs = invoices.map((invoice, idx) => {
             if (idx === matchingInvoiceIndex) {
               return billedIn({ ...invoice, items: updatedInvItems, ...totals }, invoice.currencySelected, currencyRates(company));
             }
             return invoice;
           });
           setInvoices(refreshedInvs);
           persistState('crescent_invoices', refreshedInvs);
           appendLog(`Added dining order ${order.orderNumber} charges onto ${bMatch.guestName} checking ledger.`);
         } else {
           // create a brand new draft invoices
           const subtotal = order.totalPriceUSD;
           const roomBilled = invoices.some(i => i.guestBookingId === order.guestBookingId && i.items.some(it => it.source === 'Booking'));
           const totals = invoiceTotals((roomBilled ? 0 : bMatch.totalPriceUSD) + subtotal, effectiveVatRate(company));
           const newInv: BillingInvoice = {
             id: uid('INV'),
             invoiceNumber: `INV-CRES-2026-000${invoices.length + 1}`,
             guestBookingId: order.guestBookingId,
             guestName: bMatch.guestName,
             guestEmail: bMatch.guestEmail,
             items: [
               ...(roomBilled ? [] : [{ description: `Initial Room Charges - ${bMatch.details}`, amountUSD: bMatch.totalPriceUSD, source: 'Booking' as const }]),
               { description: `POS Order ${order.orderNumber} ${order.department}`, amountUSD: order.totalPriceUSD, source: `POS ${order.department}` as any }
             ],
             ...totals,
             discountUSD: 0,
             currencySelected: 'USD',
             convertedTotal: totals.totalUSD,
             paymentMethod: 'Card',
             paymentStatus: 'Draft',
             notifiedStatus: 'Not Sent',
             timestamp: new Date().toISOString()
           };
           const refreshedInvs = [billedIn(newInv, bMatch.currencyCharged, currencyRates(company)), ...invoices];
           setInvoices(refreshedInvs);
           persistState('crescent_invoices', refreshedInvs);
           appendLog(`Synthesized room checkout invoice draft ${newInv.invoiceNumber} for ${bMatch.guestName}.`);
         }
      }
    }

    appendAuditRecord('Place Order', order.department, `Dispatched terminal receipt ${order.orderNumber} with total billing USD ${order.totalPriceUSD}`);
    appendLog(`Dispatched order terminal receipt ${order.orderNumber} (${order.items.length} items)`);
    return null;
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

  // Choosing the billing currency of an unpaid invoice
  const handleSetInvoiceCurrency = (id: string, currency: CurrencyType) => {
    const updated = invoices.map(inv => inv.id === id && inv.paymentStatus !== 'Fully Paid' ? billedIn(inv, currency, currencyRates(company)) : inv);
    setInvoices(updated);
    persistState('crescent_invoices', updated);
  };

  // Billing settlement
  const handlePayInvoice = (id: string, method: any, cash?: { amountTendered: number; changeDue: number }) => {
    const open = invoices.find(inv => inv.id === id && inv.paymentStatus !== 'Fully Paid');
    if (!open) return;
    const collectedUSD = cents(open.totalUSD - paidEarlier(open, bookings, invoices));
    const stay = bookings.find(b => b.id === open.guestBookingId);
    if (stay) {
      const updatedBookings = bookings.map(b => b.id === stay.id ? bookingAfterInvoice(b, open, invoices) : b);
      setBookings(updatedBookings);
      persistState('crescent_bookings', updatedBookings);
    }
    const updated = invoices.map(inv => inv.id === id ? {
      ...billedIn(inv, inv.currencySelected, currencyRates(company)),
      collectedUSD,
      paymentStatus: 'Fully Paid' as const,
      paidAt: new Date().toISOString(),
      paymentMethod: method,
      notifiedStatus: 'Sent Automatically' as const,
      ...cash
    } : inv);
    setInvoices(updated);
    persistState('crescent_invoices', updated);

    const targetInvoice = invoices.find(inv => inv.id === id);
    if (targetInvoice) {
      appendAuditRecord('Settle Invoice', 'Finance', `Cleared checkout total USD ${targetInvoice.totalUSD} (received now USD ${collectedUSD.toFixed(2)}) via ${method}${cash ? ` (tendered ${targetInvoice.currencySelected} ${cash.amountTendered.toFixed(2)}, change ${cash.changeDue.toFixed(2)})` : ''}`);
      appendLog(`Invoice ${targetInvoice.invoiceNumber} paid in full in currency ${targetInvoice.currencySelected}. Paid values synchronized.`);
    }
  };

  // Money taken against a stay at the till or on the Guest Ledger.
  // viaTill: it is already on a POS receipt, so it is not recorded a second time.
  const recordFolioPayment = (id: string, paid: { room: number; charges: number }, method: string, currency: string, viaTill = false) => {
    const target = bookings.find(b => b.id === id);
    const amount = cents(paid.room + paid.charges);
    if (!target || amount <= 0) return;
    const next: GuestBooking = {
      ...target,
      payoutAmount: cents((target.payoutAmount || 0) + paid.room),
      chargesPaid: cents((target.chargesPaid || 0) + paid.charges),
      ...(viaTill ? {} : { payments: [...(target.payments || []), { at: new Date().toISOString(), amount, method }] }),
    };
    next.paidStatus = roomStatus(roomPaid(next, invoices), next.totalPriceUSD);
    const updatedBookings = bookings.map(b => b.id === id ? next : b);
    setBookings(updatedBookings);
    persistState('crescent_bookings', updatedBookings);

    // Close the stay's invoices only when everything on them has now been paid
    const folio = folioOf(next, liveOrders, invoices);
    const updatedInvoices = invoices.map(inv => inv.guestBookingId === id && inv.paymentStatus !== 'Fully Paid' && coveredByFolio(inv, folio)
      ? { ...billedIn(inv, currency as CurrencyType, currencyRates(company)), paymentStatus: 'Fully Paid' as const, paidAt: new Date().toISOString(), settledByBooking: true, paymentMethod: method as any }
      : inv);
    setInvoices(updatedInvoices);
    persistState('crescent_invoices', updatedInvoices);

    appendAuditRecord('Booking Settle', 'Reception', `Processed folio payment of USD ${amount.toFixed(2)} (room ${paid.room.toFixed(2)}, charges ${paid.charges.toFixed(2)}) for ${target.guestName} via ${method}`);
    appendLog(`Settle: Guest ${target.guestName} paid $${amount.toFixed(2)}. Updated status on room ${target.details}.`);
  };

  const handlePayBookingAccommodation = (id: string, amount: number, method: string, currency: string, viaTill = false) =>
    recordFolioPayment(id, { room: amount, charges: 0 }, method, currency, viaTill);

  const handleSettleWholeFolio = (bookingId: string, paymentMethod: string, currency: string) => {
    const bookingMatch = bookings.find(b => b.id === bookingId);
    if (!bookingMatch) return;
    const folio = folioOf(bookingMatch, liveOrders, invoices);
    if (folio.balance > 0) {
      recordFolioPayment(bookingId, { room: folio.roomDue, charges: folio.chargesDue }, paymentMethod, currency);
    } else {
      appendLog(`Settle Attempt: Guest ${bookingMatch.guestName} folio is already fully settled.`);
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

  const lowStockCount = inventory.filter(item => item.stock <= item.minStockLevel).length;

  // Account actions are carried out and audited by the server; the screen then reloads from it
  const afterAccountChange = async (request: Promise<unknown>) => {
    const failed = await attempt(request);
    if (!failed) await syncRef.current?.refresh(true);
    return failed;
  };
  const handleRequestPasswordReset = (email: string) => attempt(api('POST', '/forgot', { email }));
  const handleDismissResetRequest = (userId: string) => { void afterAccountChange(api('DELETE', `/reset-requests/${userId}`)); };
  const handleAddUser = (u: { name: string; email: string; role: OperationalRole; password: string; posTerminals: string[] }) => afterAccountChange(api('POST', '/users', u));
  const handleUpdateUser = async (id: string, patch: { role?: OperationalRole; status?: AppUser['status']; password?: string; posTerminals?: string[] }) => {
    const failed = await afterAccountChange(api('PATCH', `/users/${id}`, patch));
    if (failed && !patch.password && !patch.posTerminals) setSaveError(failed); // those dialogs show their own errors
    return failed;
  };
  const handleDeleteUser = (id: string) => {
    void afterAccountChange(api('DELETE', `/users/${id}`)).then(failed => { if (failed) setSaveError(failed); });
  };

  const handleLogin = async (email: string, password: string) => {
    try {
      const res = await api<{ token: string }>('POST', '/login', { email, password });
      touchActivity();
      saveSessionToken(res.token);
      setLogoutNotice('');
      setCurrentTab('dashboard');
      setToken(res.token);
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };
  const handleChangePassword = (current: string, next: string) => attempt(api('POST', '/password', { current, next }));
  const handleSessionTimeout = () => {
    void attempt(api('POST', '/logout', { reason: 'timeout' }));
    endSession(TIMEOUT_NOTICE);
  };
  const handleLogout = () => {
    void attempt(api('POST', '/logout', {}));
    endSession('');
  };

  // Kitchen staff own the status of dining-room orders
  const KITCHEN_FLOW: Record<string, OrderStatus[]> = {
    Pending: ['Processing', 'Paused'],
    Processing: ['Ready for Collection', 'Paused'],
    'Ready for Collection': ['Completed', 'Processing'],
    Paused: ['Processing'],
  };
  const handleUpdateOrderStatus = (orderId: string, next: OrderStatus) => {
    if (currentRole !== 'Chef/Kitchen' || !currentUser) return;
    const order = orders.find(o => o.id === orderId);
    if (!order || order.department !== 'Restaurant' || !KITCHEN_FLOW[order.status]?.includes(next)) return;
    const updated = orders.map(o => (o.id === orderId ? { ...o, status: next, statusUpdatedAt: new Date().toISOString(), statusUpdatedBy: currentUser.name } : o));
    setOrders(updated);
    persistState('crescent_orders', updated);
    appendAuditRecord('Kitchen Order Status', 'Kitchen & Restaurant', `Order ${order.orderNumber} (${order.tableOrRoom || 'no table'}): ${order.status} -> ${next}`);
    appendLog(`Kitchen: order ${order.orderNumber} is now ${next}.`);
  };

  // Navigation controller
  const navigateToTab = (tab: string) => {
    if (!canAccess(currentRole, tab)) {
      const msg = `Access denied: the ${currentRole} role cannot open ${pageLabel(tab)}.`;
      setAccessNotice(msg);
      appendLog(msg);
      appendAuditRecord('Access Denied', 'Security Admin', `${currentUser?.name} (${currentRole}) tried to open ${pageLabel(tab)}`);
      return;
    }
    setAccessNotice('');
    setCurrentTab(tab);
    window.scrollTo(0, 0);
    appendLog(`Switched console viewpoint to ${tab.toUpperCase()} pane.`);
  };

  const idle = useIdleTimeout(!!currentUser, handleSessionTimeout);

  // Never render a page the signed-in role cannot access; fall back to the dashboard
  const activeTab = canAccess(currentRole, currentTab) ? currentTab : 'dashboard';
  useEffect(() => {
    if (currentUser && activeTab !== currentTab) {
      setAccessNotice(`Your role (${currentRole}) no longer has access to ${pageLabel(currentTab)}.`);
      setCurrentTab('dashboard');
    }
  }, [currentUser, activeTab, currentTab, currentRole]);

  if (token && !currentUser) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
        <p role="status">{connected ? 'Loading resort data…' : 'Cannot reach the server. Retrying…'}</p>
        <button onClick={handleLogout} className="text-xs font-semibold underline cursor-pointer">Back to sign in</button>
      </div>
    );
  }
  if (!currentUser) return <Login notice={logoutNotice} onLogin={handleLogin} onRequestPasswordReset={handleRequestPasswordReset} />;

  return (
    <div className={`min-h-screen flex flex-col font-sans relative antialiased text-slate-800`}>
      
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
              <div className="h-10 w-10 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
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
                className="w-full text-xs bg-indigo-600 py-2 rounded text-white font-bold hover:bg-indigo-700 transition-colors cursor-pointer"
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
                  <Mail className="h-4 w-4 text-indigo-600" />
                  <h3 className="text-xs font-bold text-slate-900">Sent Comms Receipts</h3>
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
                  <p className="text-xs text-slate-400 mt-1">Actions like updating or creating bookings trigger automatic receipts.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {notifications.map(not => (
                    <div key={not.id} className="p-3 bg-slate-50 border border-slate-200 rounded text-xs space-y-1.5">
                      <div className="flex justify-between items-start">
                        <span className="text-[11px] bg-emerald-50 text-emerald-850 border border-emerald-100 font-bold px-1.5 py-0.5 rounded">
                          DISPATCHED {not.type}
                        </span>
                        <span className="text-[11px] text-slate-400">ID: {not.id}</span>
                      </div>
                      
                      <div>
                        <span className="text-[11px] text-slate-400 block">RECIPIENT:</span>
                        <strong className="text-slate-800 text-[11px] block">{not.guestName} &lt;{not.guestEmail}&gt;</strong>
                      </div>

                      <div className="bg-white p-2 rounded border border-slate-150 text-[11px] text-slate-655 overflow-x-auto">
                        <strong>Subject:</strong> {not.subject}<br/><br/>
                        {not.body}
                      </div>

                      <span className="text-[11px] text-slate-400 block text-right">Sent: {new Date(not.sentTime).toLocaleTimeString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t text-center text-[11px] text-slate-400">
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
                  <ShieldAlert className="h-4 w-4 text-rose-600" />
                  <h3 className="text-xs font-bold text-slate-900">Low-Stock Active Alerts</h3>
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
                  <p className="text-xs text-slate-400 mt-1">Every active division is stocked above defined minimum safety thresholds.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {inventory.filter(item => item.stock <= item.minStockLevel).map(item => (
                    <div key={item.id} className="p-3 bg-rose-50/40 border border-rose-100 rounded text-xs space-y-2 text-left">
                      <div className="flex justify-between items-start">
                        <span className="text-[11px] bg-rose-100 text-rose-800 font-bold px-1.5 py-0.5 rounded">
                          {item.department} ALERT
                        </span>
                        <span className="text-[11px] text-slate-450">ID: {item.sku}</span>
                      </div>
                      
                      <div>
                        <strong className="text-slate-900 text-[11px] block text-left">{item.name}</strong>
                        <div className="text-xs text-slate-655 mt-1 space-y-0.5 leading-snug">
                          <div>Current: <strong className="text-rose-600">{item.stock} {item.unit}</strong></div>
                          <div>Safety Limit: <strong className="text-slate-705">{item.minStockLevel} {item.unit}</strong></div>
                        </div>
                      </div>

                      {canAccess(currentRole, 'inventory') ? (
                      <div className="flex items-center gap-1.5 pt-2 border-t border-rose-100/60 justify-between">
                        <button
                          onClick={() => {
                            handleUpdateStock(item.id, 10);
                            appendLog(`Top-up (Alert Rail): Augmented ${item.name} stock level (+10 ${item.unit}).`);
                          }}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold py-1 px-2.5 rounded transition-all cursor-pointer leading-none"
                        >
                          Bulk Intake +10
                        </button>
                        <button
                          onClick={() => {
                            setShowLowStockBox(false);
                            navigateToTab('inventory');
                          }}
                          className="border border-slate-205 text-slate-600 hover:bg-slate-50 text-[11px] font-bold py-1 px-2 rounded transition-all cursor-pointer leading-none"
                        >
                          Locate SKU
                        </button>
                      </div>
                      ) : (
                        <p className="pt-2 border-t border-rose-100/60 text-[11px] text-slate-500">Restocking is handled by Inventory staff.</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t text-center text-[11px] text-slate-400">
              The Crescent Supply-Chains Alert v2.1
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {idle.secondsLeft !== null && <SessionWarning secondsLeft={idle.secondsLeft} onStay={idle.stayActive} onSignOut={handleLogout} />}
      {activityUserId && users.find(u => u.id === activityUserId) && (
        <UserActivityModal user={users.find(u => u.id === activityUserId)!} audits={audits} isSelf={activityUserId === currentUser.id} onClose={() => setActivityUserId(null)} onExported={count => appendAuditRecord('Export Activity Log', 'Security Admin', `Exported ${count} activity record${count === 1 ? '' : 's'} for ${users.find(u => u.id === activityUserId)?.name} to CSV`)} />
      )}
      {showChangePw && <ChangePasswordModal user={currentUser} onClose={() => setShowChangePw(false)} onChange={handleChangePassword} />}
      <div className="flex-1 flex flex-col lg:flex-row items-stretch">
        <Sidebar currentTab={activeTab} onTabChange={navigateToTab} currentRole={currentRole} />

        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-16 bg-white/70 backdrop-blur border-b border-white px-6 sticky top-0 z-20 flex items-center justify-between shrink-0">
            <h2 className="text-xl font-bold text-slate-900">{TAB_TITLES[activeTab] || 'Dashboard'}</h2>
            <div className="flex items-center gap-2">
              <span
                role="status"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs border ${isOffline ? 'bg-amber-50 border-amber-200 text-amber-700' : 'bg-white border-slate-200 text-slate-600'}`}
                title={isOffline ? 'Cannot reach the server' : 'Connected to the server'}
              >
                {isOffline ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
                {isOffline ? 'Offline' : 'Online'}
              </span>
              <div className="hidden sm:flex items-center gap-2 pl-2 pr-1 py-1 border border-slate-200 rounded-lg bg-white" title={currentUser.email}>
                <div className="leading-tight text-right">
                  <div className="text-xs font-semibold text-slate-800">{currentUser.name}</div>
                  <div className="text-[11px] text-slate-500">{currentRole}</div>
                </div>
                <button
                  onClick={() => setActivityUserId(currentUser.id)}
                  className="text-xs font-semibold px-2 py-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  My activity
                </button>
                <button
                  onClick={() => setShowChangePw(true)}
                  className="text-xs font-semibold px-2 py-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Change password
                </button>
                <button
                  onClick={handleLogout}
                  className="text-xs font-semibold px-2 py-1 rounded-md bg-brand-800 text-gold-100 hover:bg-brand-900 cursor-pointer"
                >
                  Sign out
                </button>
              </div>
              <button
                onClick={() => setShowChangePw(true)}
                className="sm:hidden text-xs font-semibold px-2 py-1.5 rounded-md border border-slate-200 text-slate-600 cursor-pointer"
              >
                Password
              </button>
              <button
                onClick={handleLogout}
                className="sm:hidden text-xs font-semibold px-2 py-1.5 rounded-md bg-brand-800 text-gold-100 cursor-pointer"
                aria-label="Sign out"
              >
                Sign out
              </button>
              <button
                onClick={() => setShowInboxes(!showInboxes)}
                className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-slate-50 rounded-md relative cursor-pointer"
                title="Sent notifications"
              >
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-indigo-500 rounded-full"></span>}
              </button>
              <button
                onClick={() => setShowLowStockBox(!showLowStockBox)}
                className={`p-2 rounded-md flex items-center gap-1 cursor-pointer hover:bg-slate-50 ${lowStockCount > 0 ? 'text-rose-600' : 'text-slate-500 hover:text-indigo-600'}`}
                title="Low stock alerts"
              >
                <AlertTriangle className="h-4 w-4" />
                {lowStockCount > 0 && <span className="text-xs font-medium">{lowStockCount}</span>}
              </button>
            </div>
          </header>

          {/* Core Content Segment with Tight Responsive Padding */}
          <main className="flex-1 p-4 md:p-5 lg:p-6 space-y-4 max-w-7xl w-full mx-auto">
            {isOffline && agent.mode === 'offline' && (
              <div role="alert" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                <strong>Working offline.</strong> Sales and till closing are saved on this computer ({agent.queued} waiting) and are sent to the server automatically when it can be reached. Opening a till, charging a room, stay payments, voids and changes to bookings, stock or staff need the server.
              </div>
            )}
            {agent.mode === 'syncing' && (
              <div role="status" className="text-sm text-sky-900 bg-sky-50 border border-sky-200 rounded-xl px-4 py-3">
                The server is back. Sending {agent.queued} saved change{agent.queued === 1 ? '' : 's'} from this computer…
              </div>
            )}
            {isOffline && agent.mode !== 'offline' && (
              <div role="alert" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                Cannot reach the server. Changes made now are not saved until the connection returns, so keep this page open.
              </div>
            )}
            {saveError && (
              <div role="alert" className="flex items-start justify-between gap-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                <span><strong>Your last change was not saved.</strong> {saveError} The screen now shows the latest data, so please check it and try again.</span>
                <button onClick={() => setSaveError('')} aria-label="Dismiss" className="font-bold cursor-pointer">×</button>
              </div>
            )}
            {accessNotice && (
              <div role="alert" className="flex items-start justify-between gap-3 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                <span>{accessNotice}</span>
                <button onClick={() => setAccessNotice('')} aria-label="Dismiss" className="text-amber-700 hover:text-amber-900 cursor-pointer font-bold">×</button>
              </div>
            )}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.12 }}
              >
                {activeTab === 'dashboard' && (
                  <Dashboard 
                    bookings={bookings}
                    inventory={inventory}
                    orders={liveOrders}
                    invoices={invoices}
                    role={currentRole}
                    userId={currentUser?.id || ''}
                    requisitions={requisitions}
                    isOffline={isOffline}
                    onNavigate={navigateToTab}
                    canNavigate={tab => canAccess(currentRole, tab)}
                    onUpdateBookingStatus={handleUpdateBookingStatus}
                  />
                )}

                {activeTab === 'bookings' && (
                  <Bookings 
                    company={company}
                    bookings={bookings}
                    staff={staff}
                    role={currentRole}
                    onAddBooking={handleAddBooking}
                    onUpdateBookingStatus={handleUpdateBookingStatus}
                    onTriggerNotificationLog={handleTriggerNotificationLog}
                  />
                )}

                {activeTab === 'pos' && (
                  <POS 
                    company={company}
                    sessions={posSessions}
                    userId={currentUser.id}
                    terminals={TERMINALS.filter(t => canUseTerminal(currentUser, t))}
                    canEdit={canEditMenu(currentRole)}
                    canCloseAny={canAccess(currentRole, 'sales')}
                    onOpenSession={handleOpenSession}
                    onCloseSession={handleCloseSession}
                    posItems={posItems}
                    inventory={inventory}
                    orders={orders}
                    bookings={bookings}
                    customerAccounts={customerAccounts}
                    staff={staff}
                    role={currentRole}
                    isOffline={isOffline}
                    onAddOrder={handleAddOrder}
                    onAddPosItem={handleAddPosItem}
                    onUpdatePosItem={handleUpdatePosItem}
                    onRemovePosItem={handleRemovePosItem}
                    onRestoreDefaultItems={handleRestoreDefaultItems}
                    onUpdateBookingDetails={handleUpdateBookingDetails}
                    onUpdateBookingStatus={handleUpdateBookingStatus}
                    onAddMessage={appendLog}
                    stockCounts={stockCounts}
                    onStockCount={handleRecordStockCount}
                    onPayBookingAccommodation={(id, amount, method, currency) => handlePayBookingAccommodation(id, amount, method, currency, true)}
                  />
                )}

                {activeTab === 'guestledger' && (
                  <GuestLedger 
                    company={company}
                    bookings={bookings}
                    invoices={invoices}
                    orders={liveOrders}
                    role={currentRole}
                    onPayBookingAccommodation={handlePayBookingAccommodation}
                    onSettleWholeFolio={handleSettleWholeFolio}
                    onAddMessage={appendLog}
                  />
                )}

                {activeTab === 'sales' && (
                  <Sales
                    company={company}
                    orders={orders}
                    onVoid={(id, body) => handleSaleAction(id, 'void', body)}
                    onReturn={(id, body) => handleSaleAction(id, 'return', body)}
                  />
                )}

                {activeTab === 'transactions' && <Transactions orders={orders} />}

                {activeTab === 'zreports' && <ZReports sessions={posSessions} company={company} />}

                {activeTab === 'kitchen' && (
                  <Kitchen
                    orders={liveOrders}
                    staff={staff}
                    role={currentRole}
                    onUpdateStatus={handleUpdateOrderStatus}
                    inventory={inventory}
                    stockCounts={stockCounts}
                    onStockCount={handleRecordStockCount}
                  />
                )}

                {activeTab === 'inventory' && (
                  <Inventory 
                    inventory={inventory}
                    registeredSuppliers={suppliers.filter(s => s.status === 'Active').map(s => s.name)}
                    orders={liveOrders}
                    role={currentRole}
                    onUpdateStock={handleUpdateStock}
                    onAddInventoryItem={handleAddInventoryItem}
                    onDeleteInventoryItem={handleDeleteInventoryItem}
                    posLinkedIds={new Set(posItems.map(i => i.stockId || ''))}
                    sellingPrices={sellingPrices}
                    onImportInventory={handleImportInventory}
                    onAddMessage={appendLog}
                    issues={stockIssues}
                    onUpdateInventoryItem={handleUpdateInventoryItem}
                    onChangeSellingPrices={handleChangeSellingPrices}
                  />
                )}

                {activeTab === 'issuing' && (
                  <StockIssuing inventory={inventory} issues={stockIssues} role={currentRole} onIssue={handleIssueStock} onClose={handleCloseIssue} />
                )}

                {activeTab === 'receiving' && (
                  <GoodsReceiving inventory={inventory} receipts={goodsReceipts} registered={suppliers.filter(s => s.status === 'Active').map(s => s.name)} onReceive={handleReceiveGoods} />
                )}

                {activeTab === 'quotations' && (
                  <Quotations quotations={quotations} menu={posItems} company={company} onSave={handleSaveQuotation} />
                )}

                {activeTab === 'suppliers' && (
                  <Suppliers suppliers={suppliers} inventory={inventory} receipts={goodsReceipts} role={currentRole} onSave={handleSaveSupplier} onDelete={handleDeleteSupplier} />
                )}

                {activeTab === 'accounts' && (
                  <CustomerAccounts accounts={customerAccounts} orders={orders} payments={accountPayments} role={currentRole} company={company} onSaveAccount={handleSaveAccount} onDeleteAccount={handleDeleteAccount} onAddPayment={handleAddAccountPayment} onDeletePayment={handleDeleteAccountPayment} />
                )}

                {activeTab === 'requisitions' && currentUser && (
                  <Requisitions requisitions={requisitions} company={company} onFlag={handleFlagRequisition} onClarify={handleClarifyRequisition} onUpdate={(r, d) => requisitionCall(r, 'update')(d)} onDisburse={(r, b) => requisitionCall(r, 'disburse')(b)} onAcquit={(r, b) => requisitionCall(r, 'acquit')(b)} user={{ id: currentUser.id, name: currentUser.name, role: currentRole }} onSubmit={handleSubmitRequisition} onDecide={handleDecideRequisition} onCancel={handleCancelRequisition} />
                )}

                {activeTab === 'expenses' && (
                  <Expenses expenses={expenses} role={currentRole} company={company} onSave={handleSaveExpense} onDelete={handleDeleteExpense} />
                )}

                {activeTab === 'scheduling' && (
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

                {activeTab === 'billing' && (
                  <Billing 
                    company={company}
                    invoices={invoices}
                    bookings={bookings}
                    role={currentRole}
                    onPayInvoice={handlePayInvoice}
                    onSetCurrency={handleSetInvoiceCurrency}
                    onAddInvoice={handleAddInvoice}
                    onTriggerNotificationLog={handleTriggerNotificationLog}
                    onAddMessage={appendLog}
                  />
                )}

                {activeTab === 'reports' && (
                  <Reports data={{ orders, bookings, invoices, inventory, goodsReceived: goodsReceipts, accountPayments, sessions: posSessions, quotations, staff, stockIssues }} company={company} />
                )}

                {activeTab === 'analytics' && (
                  <Analytics 
                    reportData={{ orders, bookings, invoices, inventory, goodsReceived: goodsReceipts, accountPayments, sessions: posSessions, quotations, staff, stockIssues }}
                    company={company}
                    revenueTrend={revenueTrend}
                    invoices={invoices}
                    bookings={bookings}
                    orders={liveOrders}
                    onAddMessage={appendLog}
                  />
                )}

                {activeTab === 'users' && (
                  <UserManagement
                    users={users}
                    currentRole={currentRole}
                    currentUserId={currentUser.id}
                    audits={audits}
                    onViewActivity={setActivityUserId}
                    resetRequests={resetRequests}
                    onDismissResetRequest={handleDismissResetRequest}
                    onAddUser={handleAddUser}
                    onUpdateUser={handleUpdateUser}
                    onDeleteUser={handleDeleteUser}
                  />
                )}

                {activeTab === 'settings' && (
                  <CompanySettingsPage company={company} onSave={handleSaveCompany} />
                )}

                {activeTab === 'training' && <TrainingGuide />}

                {activeTab === 'auditlogs' && (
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


        </div>

      </div>

    </div>
  );
}
