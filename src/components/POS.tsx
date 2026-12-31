import React, { useState, useEffect, useRef } from 'react';
import { api, ApiError } from '../api';
import { 
  ShoppingBag, 
  Trash2, 
  Search, 
  Plus, 
  Minus, 
  CheckCircle, 
  ArrowRight,
  Coffee,
  ChefHat,
  Beef,
  ClipboardCheck,
  Award,
  DollarSign,
  AlertCircle,
  Smartphone,
  CheckCircle2,
  Bookmark,
  Building2,
  Receipt as ReceiptIcon,
  FileText,
  X,
  Ticket,
  Users,
  Pencil,
  Waves,
  Flame,
  Palmtree,
  Car,
  Footprints
} from 'lucide-react';
import ViewToggle, { useViewMode } from './ViewToggle';
import { POSItem, POSOrder, CurrencyType, GuestBooking, CustomerAccount, OperationalRole, StaffSchedule, InventoryItem, Arrival } from '../types';
import { uid } from '../utils';
import CompanyDetails from './CompanyDetails';
import { LOGO_BW } from '../logo';
import { PosSession, StockCount, StockCountLocation } from '../types';
import DailyStockCount from './DailyStockCount';
import { SessionBar, SessionOpenForm } from './PosSessionPanel';
import { ARRIVALS, VEHICLE_REG_MAX, normalVehicleReg, terminalOf, vehicleRegProblem } from '../sales';
import { ZReportModal } from './ZReportView';
import { CompanySettings } from '../company';
import { currencyRates, INITIAL_POS_ITEMS, isStockTracked } from '../data';
import { STAFF_DISCOUNT_PERCENT, atStaffPrice, discountSaved } from '../staffDiscount';
import { atTerminalPrice, DRINKS_MARKUP_PERCENT, hasDrinksMarkup, isWeekendDay } from '../drinksMarkup';
import { today as todayLocal } from '../quotationMoney';
import { cents, formatMoney, isWeighed, lineAmount, roundQty, ticketTotal } from '../saleMoney';
import { closingCurrencies, tillCurrencies } from '../currencies';
import { unpricedStock } from '../menuFromStock';
import TenderPanel from './TenderPanel';
import ThermalReceipt from './ThermalReceipt';
import { printReceipt } from '../printReceipt';
import { effectiveVatRate } from '../vat';
import { buildPosInvoicePdf, posInvoice } from '../posInvoicePdf';

interface POSProps {
  company: CompanySettings;
  posItems: POSItem[];
  inventory: InventoryItem[];
  orders: POSOrder[];
  bookings: GuestBooking[];
  customerAccounts?: CustomerAccount[]; // accounts a ticket can be charged to
  stockCounts?: StockCount[]; // daily stock counts, for the Cafe Bar and Butchery terminals
  onStockCount?: (count: StockCount, adjust: boolean) => void;
  staff: StaffSchedule[];
  role: OperationalRole;
  isOffline: boolean;
  onAddOrder: (order: POSOrder) => string | null; // error message when inventory cannot cover the order
  onAddPosItem: (item: POSItem, openingStock: number) => void;
  onRemovePosItem: (itemId: string) => void;
  onUpdatePosItem: (item: POSItem) => void;
  onRestoreDefaultItems: (department: POSItem['department']) => void;
  onUpdateBookingDetails: (id: string, changes: { details: string; totalPriceUSD: number }) => void;
  onUpdateBookingStatus: (id: string, status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled') => void;
  onAddMessage: (msg: string) => void;
  onPayBookingAccommodation?: (bookingId: string, amount: number, paymentMethod: string, currency: string) => void;
  sessions: PosSession[];
  terminals: string[]; // the terminals this user may sell on
  canEdit: boolean; // may change the menu and guests' stays
  userId: string;
  canCloseAny: boolean; // managers may close a session someone else opened
  onOpenSession: (terminal: string, openingFloat: Record<string, number>) => Promise<void>;
  onCloseSession: (id: string, counted: Record<string, number>, notes: string) => Promise<void>;
}

// Entrance tickets live in the shared menu (department 'Entrance') so they can be edited like any item
type EntranceTicket = { key: string; item: POSItem; label: string; hint: string; custom?: boolean };
const ENTRANCE_HINTS: Record<string, string> = {
  'ENT-ADULT': '18 years and above',
  'ENT-CHILD': 'Ages 9 to 17',
  'ENT-UNDER9': 'Under 9 years',
};

const ITEM_CATEGORIES: POSItem['category'][] = ['Appetizer', 'Main Course', 'Beverage', 'Drinks', 'Pastry', 'Butchery Meat', 'Conferencing Pack', 'Service Package'];
const DEFAULT_CATEGORY: Record<string, POSItem['category']> = {
  Restaurant: 'Main Course',
  Cafe: 'Beverage',
  Butchery: 'Butchery Meat',
  Pool: 'Service Package',
  Boma: 'Main Course',
  'Mini Island': 'Service Package',
  Conferencing: 'Conferencing Pack',
};

const DEPT_COLORS: Record<string, string> = {
  Restaurant: 'border-t-orange-500 from-orange-50',
  Cafe: 'border-t-amber-500 from-amber-50',
  Butchery: 'border-t-rose-500 from-rose-50',
  Conferencing: 'border-t-violet-500 from-violet-50',
  Pool: 'border-t-sky-500 from-sky-50',
  Boma: 'border-t-red-500 from-red-50',
  'Mini Island': 'border-t-emerald-500 from-emerald-50',
};

export default function POS({ company, 
  posItems, 
  inventory,
  orders, 
  bookings, 
  customerAccounts = [],
  stockCounts = [],
  onStockCount,
  staff,
  role, 
  isOffline,
  onAddOrder,
  onAddPosItem,
  onRemovePosItem,
  onUpdatePosItem,
  onRestoreDefaultItems,
  onUpdateBookingDetails,
  onUpdateBookingStatus,
  onAddMessage,
  onPayBookingAccommodation,
  sessions,
  terminals,
  canEdit,
  userId,
  canCloseAny,
  onOpenSession,
  onCloseSession
}: POSProps) {
  const [viewMode, setViewMode] = useViewMode('crescent_view_pos');
  // Department Tab Filter (Extended to include Accommodation POS terminal)
  const [showCount, setShowCount] = useState(false);
  const [staffPurchase, setStaffPurchase] = useState(false);
  const [staffBuyerId, setStaffBuyerId] = useState('');
  // The discount only takes effect once a manager has approved it for this staff member
  const [staffApproval, setStaffApproval] = useState<{ approvalId: string; approvedBy: string; staffId: string } | null>(null);
  const [mgrEmail, setMgrEmail] = useState('');
  const [mgrPassword, setMgrPassword] = useState('');
  const [approving, setApproving] = useState(false);
  const [approvalError, setApprovalError] = useState('');
  const staffDiscountOn = staffPurchase && !!staffApproval && staffApproval.staffId === staffBuyerId;
  // The till's day decides the weekend price of Cafe Bar drinks; the clock is checked every half minute so it flips at midnight
  const [clockTick, setClockTick] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setClockTick(n => n + 1), 30_000); return () => window.clearInterval(id); }, []);
  const saleDayNow = () => todayLocal();
  const weekend = isWeekendDay(saleDayNow());
  void clockTick;
  const [pickedDept, setSelectedDept] = useState<'Restaurant' | 'Cafe' | 'Butchery' | 'Conferencing' | 'Accommodation' | 'Entrance' | 'Pool' | 'Boma' | 'Mini Island'>('Restaurant');
  
  // A terminal can only be used while it has a session open
  const terminalName = (dept: string) => dept === 'Accommodation' ? 'Suite Room Rate' : terminalOf({ department: dept, items: [] } as unknown as POSOrder);
  const allowed = (dept: string) => terminals.includes(terminalName(dept));
  const selectedDept = allowed(pickedDept) ? pickedDept
    : (['Restaurant', 'Cafe', 'Butchery', 'Conferencing', 'Accommodation', 'Entrance', 'Pool', 'Boma', 'Mini Island'] as const).find(allowed) ?? pickedDept;
  const openOn = (dept: string) => sessions.find(s => s.status === 'Open' && s.terminal === terminalName(dept));
  const terminal = terminalName(selectedDept);
  const session = openOn(selectedDept);
  const [closedSessionId, setClosedSessionId] = useState('');
  const closedSession = sessions.find(s => s.id === closedSessionId && s.report);
  const sessionBadge = (dept: string) => (
    <span className={`text-[11px] px-1 py-0.5 rounded-lg font-bold ${openOn(dept) ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{openOn(dept) ? 'OPEN' : 'CLOSED'}</span>
  );
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Card' | 'Mobile Pay'>('Cash');

  // Till currency, cash tendered and customer, shared by the cart and the entrance gate
  const tillRates = currencyRates(company).filter(r => tillCurrencies(company).includes(r.code));
  const [tillCurrency, setTillCurrency] = useState<CurrencyType>('USD');
  const till = tillRates.find(r => r.code === tillCurrency) || tillRates[0];
  const inTill = (priceUSD: number, quantity = 1) => formatMoney(lineAmount(priceUSD, quantity, till.rate), till.code);
  const [tendered, setTendered] = useState('');
  const [customerName, setCustomerName] = useState('');
  const changeCurrency = (code: CurrencyType) => { setTillCurrency(code); setTendered(''); }; // an amount typed in one currency means nothing in another
  const resetTill = () => { setTillCurrency('USD'); setTendered(''); setCustomerName(''); setPaymentMethod('Cash'); };
  const isShort = (total: number) => tendered !== '' && !(Number(tendered) >= total);
  const paymentFields = (total: number, method: 'Cash' | 'Card' | 'Mobile Pay' | undefined) => ({
    terminal,
    sessionId: session?.id,
    currency: till.code,
    exchangeRate: till.rate,
    paymentMethod: method,
    ...(method === 'Cash' && tendered !== '' ? { amountTendered: cents(Number(tendered)), changeDue: cents(Number(tendered) - total) } : {}),
  });

  // Entrance terminal state
  const [entranceCounts, setEntranceCounts] = useState<Record<string, number>>({});
  const [entrancePayment, setEntrancePayment] = useState<'Cash' | 'Card' | 'Mobile Pay'>('Cash');
  // Visitors walk in or drive in; a drive-in needs the vehicle's registration number
  const [arrival, setArrival] = useState<Arrival>('Walk-in');
  const [vehicleReg, setVehicleReg] = useState('');
  const resetArrival = () => { setArrival('Walk-in'); setVehicleReg(''); };
  const entranceTickets: EntranceTicket[] = posItems
    .filter(i => i.department === 'Entrance')
    .map(item => ({
      key: item.id,
      item,
      label: item.name.replace(/^Entrance - /, ''),
      hint: ENTRANCE_HINTS[item.id] || 'Custom ticket',
      custom: item.custom
    }));
  const countOf = (key: string) => entranceCounts[key] || 0;
  const entranceTotal = entranceTickets.reduce((sum, t) => sum + t.item.priceUSD * countOf(t.key), 0);
  const entranceVisitors = entranceTickets.reduce((sum, t) => sum + countOf(t.key), 0);
  const adjustEntrance = (key: string, delta: number) =>
    setEntranceCounts(c => ({ ...c, [key]: Math.max(0, (c[key] || 0) + delta) }));

  const handleEntranceCheckout = () => {
    if (entranceVisitors === 0) return;
    const takesCash = entrancePayment === 'Cash' && entranceTotal > 0;
    const due = ticketTotal(entranceTickets.map(t => ({ posItem: t.item, quantity: countOf(t.key) })), till.rate);
    if (takesCash && isShort(due)) { setOrderError('The amount tendered is less than the total.'); return; }
    const regProblem = arrival === 'Drive-in' ? vehicleRegProblem(vehicleReg) : '';
    if (regProblem) { setOrderError(regProblem); return; }
    const orderNumber = `ORD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const items = entranceTickets
      .filter(t => countOf(t.key) > 0)
      .map(t => ({ posItem: t.item, quantity: countOf(t.key), notes: '' }));
    const newOrder: POSOrder = {
      id: uid('O'),
      orderNumber,
      department: 'Entrance',
      items,
      status: 'Completed',
      tableOrRoom: 'Entrance Gate',
      customerName: customerName.trim() || undefined,
      arrival,
      vehicleReg: arrival === 'Drive-in' ? normalVehicleReg(vehicleReg) : undefined,
      ...paymentFields(due, entranceTotal > 0 ? entrancePayment : undefined),
      totalPriceUSD: entranceTotal,
      vatRate: effectiveVatRate(company),
      waiterId: effectiveWaiter,
      timestamp: new Date().toISOString()
    };
    const entranceError = onAddOrder(newOrder);
    if (entranceError) { setOrderError(entranceError); return; }
    setOrderError('');
    onAddMessage(isOffline
      ? `Offline entrance ticket ${orderNumber} cached locally (${entranceVisitors} visitors, $${entranceTotal.toFixed(2)} via ${entrancePayment}).`
      : `Entrance ticket ${orderNumber}: ${entranceVisitors} visitors, $${entranceTotal.toFixed(2)} via ${entrancePayment}.`);
    setLastOrderPrinted(newOrder);
    setAccommodationsPaidThisCheckout([]);
    resetTill();
    resetArrival();
    setShowPOSReceipt(true);
    setEntranceCounts({});
  };

  // Built-in items that were deleted from the current terminal and can be brought back
  const restorableCount = (dept: string) =>
    INITIAL_POS_ITEMS.filter(d => d.department === dept && !posItems.some(i => i.id === d.id)).length;

  // Suite Room Rate stay editing state
  const [editingStayId, setEditingStayId] = useState<string | null>(null);
  const [stayRoom, setStayRoom] = useState('');
  const [stayRate, setStayRate] = useState('');
  const editingStay = bookings.find(b => b.id === editingStayId);
  const stayRateNum = parseFloat(stayRate);
  const stayPaid = editingStay?.payoutAmount || 0;
  const canSaveStay = !!editingStay && stayRoom.trim().length > 0 && Number.isFinite(stayRateNum) && stayRateNum >= stayPaid;
  const openEditStay = (b: GuestBooking) => {
    setEditingStayId(b.id);
    setStayRoom(b.details);
    setStayRate(b.totalPriceUSD.toFixed(2));
  };
  const closeEditStay = () => {
    setEditingStayId(null);
    setStayRoom('');
    setStayRate('');
  };
  const handleSaveStay = () => {
    if (!editingStay || !canSaveStay) return;
    onUpdateBookingDetails(editingStay.id, { details: stayRoom.trim(), totalPriceUSD: Math.round(stayRateNum * 100) / 100 });
    // A stay already in the cart carries the old balance, so take it out to be re-added
    setCart(prev => prev.filter(c => c.posItem.id !== `ACC-${editingStay.id}`));
    closeEditStay();
  };

  // Inventory link: a menu item can only be sold while its linked inventory record has stock
  const [orderError, setOrderError] = useState('');
  const stockOf = (item: POSItem) => {
    if (!isStockTracked(item)) return { tracked: false, linked: true, stock: Infinity, unit: '' };
    const inv = item.stockId ? inventory.find(i => i.id === item.stockId) : undefined;
    return { tracked: true, linked: !!inv, stock: inv ? inv.stock : 0, unit: inv?.unit || '', low: !!inv && inv.stock <= inv.minStockLevel };
  };
  const qtyInCart = (itemId: string) => cart.find(c => c.posItem.id === itemId)?.quantity || 0;

  // Custom menu item form state
  const [showAddItem, setShowAddItem] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<POSItem['category']>('Main Course');
  const [newItemStock, setNewItemStock] = useState('10');

  const openAddItem = () => {
    setNewItemCategory(DEFAULT_CATEGORY[selectedDept] || 'Main Course');
    setShowAddItem(true);
  };
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const openEditItem = (item: POSItem) => {
    setEditingItemId(item.id);
    setNewItemName(item.department === 'Entrance' ? item.name.replace(/^Entrance - /, '') : item.name);
    // The form edits the price kept on the menu, not the marked-up price the till charges
    setNewItemPrice((posItems.find(i => i.id === item.id)?.priceUSD ?? item.priceUSD).toFixed(2));
    setNewItemCategory(item.category);
    setShowAddItem(true);
  };
  const closeAddItem = () => {
    setShowAddItem(false);
    setEditingItemId(null);
    setNewItemName('');
    setNewItemPrice('');
    setNewItemStock('10');
  };
  const newItemPriceNum = parseFloat(newItemPrice);
  const newItemStockNum = parseFloat(newItemStock);
  const needsStock = !editingItemId && selectedDept !== 'Accommodation' && isStockTracked({ id: '', department: selectedDept, category: newItemCategory });
  const canSaveItem = newItemName.trim().length > 0 && Number.isFinite(newItemPriceNum) && newItemPriceNum >= 0
    && (!needsStock || (Number.isFinite(newItemStockNum) && newItemStockNum >= 0));
  const handleSaveItem = () => {
    if (!canSaveItem || selectedDept === 'Accommodation') return;
    const price = Math.round(newItemPriceNum * 100) / 100;
    if (editingItemId) {
      const existing = posItems.find(i => i.id === editingItemId);
      if (existing) {
        const updated: POSItem = {
          ...existing,
          // Entrance tickets keep their "Entrance - " prefix so receipts stay clear
          name: existing.department === 'Entrance' && !newItemName.trim().startsWith('Entrance - ')
            ? `Entrance - ${newItemName.trim()}`
            : newItemName.trim(),
          category: existing.department === 'Entrance' ? 'Entrance Fee' : newItemCategory,
          priceUSD: price
        };
        onUpdatePosItem(updated);
        // Keep any copy already in the open cart in sync with the edited item
        setCart(prev => prev.map(c => (c.posItem.id === updated.id ? { ...c, posItem: atTerminalPrice(updated, weekend) } : c)));
      }
      closeAddItem();
      return;
    }
    onAddPosItem({
      id: `CUS-${Date.now().toString(36)}${Math.floor(Math.random() * 100)}`,
      name: newItemName.trim(),
      category: selectedDept === 'Entrance' ? 'Entrance Fee' : newItemCategory,
      priceUSD: Math.round(newItemPriceNum * 100) / 100,
      department: selectedDept,
      available: true,
      custom: true
    }, needsStock ? newItemStockNum : 0);
    closeAddItem();
  };

  // Search state
  const [searchTerm, setSearchTerm] = useState('');
  
  // Cart state
  const [cart, setCart] = useState<{ posItem: POSItem; quantity: number; notes: string }[]>([]);
  // Cafe Bar drinks in the cart are priced for the day they are rung up, so the lines follow the clock past midnight
  // The same goes for Butchery meat when the ticket is a staff purchase
  const repriced = (lines: typeof cart, weekendNow: boolean, staffNow = staffDiscountOn) => lines.map(c => {
    const base = posItems.find(i => i.id === c.posItem.id);
    if (!base) return c;
    const price = atStaffPrice(atTerminalPrice(base, weekendNow), staffNow && base.department === 'Butchery').priceUSD;
    return price === c.posItem.priceUSD ? c : { ...c, posItem: { ...base, priceUSD: price } };
  });
  useEffect(() => {
    setCart(prev => { const next = repriced(prev, weekend); return next.some((c, n) => c !== prev[n]) ? next : prev; });
  }, [weekend, staffDiscountOn]);
  
  // Chosen billing option
  const [tableOrRoom, setTableOrRoom] = useState('Table 1');
  const [chargeToRoom, setChargeToRoom] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [chargeToAccount, setChargeToAccount] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const onCredit = chargeToRoom || chargeToAccount; // not paid at the till
  const chargeable = customerAccounts.filter(a => a.status === 'Active');
  const [selectedWaiter, setSelectedWaiter] = useState('S005'); // Dev default

  // Receipt and invoice modals
  const [lastOrderPrinted, setLastOrderPrinted] = useState<POSOrder | null>(null);
  const [accommodationsPaidThisCheckout, setAccommodationsPaidThisCheckout] = useState<{bookingId: string, guestName: string, room: string, amount: number}[]>([]);
  const [showPOSReceipt, setShowPOSReceipt] = useState(false);
  const receiptRef = useRef<HTMLDivElement>(null);
  const [showPOSInvoice, setShowPOSInvoice] = useState(false);

  // Live search & filters
  // Menu terminals: search + category. Accommodation terminal: search + department, facility/suite, status (same as the Dashboard roster).
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stayDeptFilter, setStayDeptFilter] = useState('All');
  const [stayFacilityFilter, setStayFacilityFilter] = useState('All');
  const [stayStatusFilter, setStayStatusFilter] = useState('All');
  useEffect(() => { setCategoryFilter('All'); }, [selectedDept]);

  const q = searchTerm.trim().toLowerCase();
  const deptItems = posItems.filter(item => item.department === selectedDept).map(i => atStaffPrice(atTerminalPrice(i, weekend), staffDiscountOn && selectedDept === 'Butchery'));
  const categoryOptions = Array.from(new Set(deptItems.map(i => i.category))).sort();

  // Active items based on department, category and search term
  const displayedItems = deptItems.filter(item =>
    (categoryFilter === 'All' || item.category === categoryFilter) &&
    (!q || item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q))
  );

  const unpriced = unpricedStock(selectedDept, inventory, posItems).filter(i => !q || i.name.toLowerCase().includes(q));

  // Unpaid stays shown on the Accommodation terminal
  const unpaidStays = bookings.filter(b => (b.status === 'Confirmed' || b.status === 'Pending') && b.paidStatus !== 'Paid');
  const stayDeptOptions = Array.from(new Set(unpaidStays.map(b => b.bookingType))).sort();
  const stayFacilityOptions = Array.from(new Set(
    unpaidStays.filter(b => stayDeptFilter === 'All' || b.bookingType === stayDeptFilter).map(b => b.details)
  )).sort();
  const filteredStays = unpaidStays.filter(b =>
    (stayDeptFilter === 'All' || b.bookingType === stayDeptFilter) &&
    (stayFacilityFilter === 'All' || b.details === stayFacilityFilter) &&
    (stayStatusFilter === 'All' || b.status === stayStatusFilter) &&
    (!q || [b.guestName, b.guestEmail, b.details, b.bookingType, b.id, b.status].some(v => (v || '').toLowerCase().includes(q)))
  );

  const isAccommodation = selectedDept === 'Accommodation';
  const isFiltering = q !== '' || (isAccommodation
    ? stayDeptFilter !== 'All' || stayFacilityFilter !== 'All' || stayStatusFilter !== 'All'
    : categoryFilter !== 'All');
  const clearFilters = () => {
    setSearchTerm(''); setCategoryFilter('All');
    setStayDeptFilter('All'); setStayFacilityFilter('All'); setStayStatusFilter('All');
  };
  const selectCls = (active: boolean) =>
    `text-sm py-2 px-2.5 rounded-lg border cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-300 ${active ? 'border-orange-400 bg-orange-50 text-orange-700 font-medium' : 'border-slate-200 bg-white text-slate-700'}`;

  const availableWaiters = staff.filter(s => s.department.includes('Kitchen') || s.department.includes('Cafe') || s.department.includes('Butchery') || s.department.includes('Reception') || s.department.includes('Entrance') || s.department.includes('Conferences'));
  const effectiveWaiter = availableWaiters.some(s => s.id === selectedWaiter) ? selectedWaiter : availableWaiters[0]?.id || 'Unassigned';

  // Cart operations
  const addToCart = (item: POSItem, amount = 1) => {
    const info = stockOf(item);
    if (info.tracked) {
      if (!info.linked) { setOrderError(`"${item.name}" is not in inventory, so it cannot be sold.`); return; }
      if (roundQty(qtyInCart(item.id) + amount) > info.stock) {
        setOrderError(`Only ${info.stock} ${info.unit} of "${item.name}" in stock.`);
        return;
      }
    }
    setOrderError('');
    const existing = cart.find(c => c.posItem.id === item.id);
    if (existing) {
      setCart(cart.map(c => c.posItem.id === item.id ? { ...c, quantity: roundQty(c.quantity + amount) } : c));
    } else {
      setCart([...cart, { posItem: item, quantity: amount, notes: '' }]);
    }
  };

  const updateQuantity = (itemId: string, amount: number) => {
    setCart(cart.map(c => {
      if (c.posItem.id === itemId) {
        const newQty = roundQty(c.quantity + amount);
        return newQty > 0 ? { ...c, quantity: newQty } : null;
      }
      return c;
    }).filter((c): c is { posItem: POSItem; quantity: number; notes: string } => c !== null));
  };

  // Typed quantity for a cart line; 0 removes the line, and tracked stock caps it
  const setQuantity = (itemId: string, qty: number) => {
    const line = cart.find(c => c.posItem.id === itemId);
    if (!line) return;
    // Meat is weighed, so its quantity is kilograms to the gram; everything else is whole units
    const n = isWeighed(line) ? roundQty(qty) : Math.floor(qty);
    if (!Number.isFinite(n) || n < 0) return;
    if (n === 0) { setCart(cart.filter(c => c.posItem.id !== itemId)); setOrderError(''); return; }
    const info = stockOf(line.posItem);
    if (info.tracked && n > info.stock) {
      setOrderError(`Only ${info.stock} ${info.unit} of "${line.posItem.name}" in stock.`);
      const cap = isWeighed(line) ? roundQty(info.stock) : Math.floor(info.stock);
      if (cap > 0) setCart(cart.map(c => c.posItem.id === itemId ? { ...c, quantity: cap } : c));
      return;
    }
    setOrderError('');
    setCart(cart.map(c => c.posItem.id === itemId ? { ...c, quantity: n } : c));
  };

  const updateNotes = (itemId: string, notes: string) => {
    setCart(cart.map(c => c.posItem.id === itemId ? { ...c, notes } : c));
  };

  const resetStaffDiscount = () => { setStaffPurchase(false); setStaffBuyerId(''); setStaffApproval(null); setMgrEmail(''); setMgrPassword(''); setApprovalError(''); };
  const clearCart = () => { resetStaffDiscount(); setCart([]); setOrderError(''); closeAddItem(); closeEditStay(); resetTill(); resetArrival(); };

  // The terminal on screen was taken off this user: drop its ticket and move to one they still have
  useEffect(() => {
    if (selectedDept === pickedDept) return;
    setSelectedDept(selectedDept);
    clearCart();
    setEntranceCounts({});
  }, [selectedDept, pickedDept]);

  // Calculate cart totals
  const cartSubtotalUSD = cart.reduce((sum, item) => sum + (item.posItem.priceUSD * item.quantity), 0);

  // Submit Order
  const checkingAccount = useRef(false);
  const handleCheckout = async () => {
    if (cart.length === 0 || checkingAccount.current) return;
    // The day may have turned since the drinks were added: price them for the day of the sale
    const nowWeekend = isWeekendDay(saleDayNow());
    if (staffPurchase && !staffBuyerId) { setOrderError('Choose the staff member who is buying.'); return; }
    if (staffPurchase && !staffDiscountOn) { setOrderError("The staff discount needs a manager's approval. Press Ask manager to approve."); return; }
    const fresh = repriced(cart, nowWeekend);
    if (fresh.some((c, n) => c.posItem.priceUSD !== cart[n].posItem.priceUSD)) {
      setCart(fresh);
      setOrderError(`Drink prices changed with the day (${nowWeekend ? 'weekend' : 'weekday'} prices). Check the ticket and charge again.`);
      return;
    }
    const due = ticketTotal(cart, till.rate);
    if (chargeToAccount && !selectedAccountId) { setOrderError('Choose the customer account to charge.'); return; }
    if (chargeToAccount && cart.some(c => c.posItem.id.startsWith('ACC-'))) { setOrderError('A stay payment cannot be charged to a customer account.'); return; }
    if (!onCredit && paymentMethod === 'Cash' && isShort(due)) { setOrderError('The amount tendered is less than the total.'); return; }

    // The server holds the balance and the credit limit, so it is asked before the receipt prints
    if (chargeToAccount) {
      checkingAccount.current = true;
      try { await api('POST', `/accounts/${selectedAccountId}/check`, { amountUSD: cartSubtotalUSD }); }
      catch (e) { setOrderError(e instanceof ApiError && e.status === 0 ? 'Charging a customer account needs a connection to the server.' : (e as Error).message); return; }
      finally { checkingAccount.current = false; }
    }

    const orderNumber = `ORD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const tableIdentifier = chargeToRoom && selectedBookingId 
      ? `Room ${bookings.find(b => b.id === selectedBookingId)?.details || 'N/A'}` 
      : tableOrRoom;

    // Re-check stock before taking any payment so nothing out of inventory is sold
    const stockProblem = cart.map(c => {
      const info = stockOf(c.posItem);
      if (!info.tracked) return '';
      if (!info.linked) return `"${c.posItem.name}" is not in inventory, so it cannot be sold.`;
      return c.quantity > info.stock ? `Only ${info.stock} ${info.unit} of "${c.posItem.name}" in stock.` : '';
    }).find(Boolean);
    if (stockProblem) { setOrderError(stockProblem); return; }

    // Detect if we have accommodation payment items in this checkout ticket!
    const accumPaidList: {bookingId: string, guestName: string, room: string, amount: number}[] = [];
    cart.forEach(itm => {
      if (itm.posItem.id.startsWith('ACC-')) {
        const bookingId = itm.posItem.id.replace('ACC-', '');
        const bookMatch = bookings.find(b => b.id === bookingId);
        const amountPaid = itm.posItem.priceUSD * itm.quantity;
        if (bookMatch && onPayBookingAccommodation) {
          onPayBookingAccommodation(bookingId, amountPaid, onCredit ? 'Card' : paymentMethod, till.code);
          accumPaidList.push({
            bookingId,
            guestName: bookMatch.guestName,
            room: bookMatch.details,
            amount: amountPaid
          });
        }
      }
    });

    const newOrder: POSOrder = {
      id: uid('O'),
      orderNumber,
      department: selectedDept === 'Accommodation' ? 'Conferencing' : selectedDept,
      items: staffDiscountOn ? cart.map(c => ({ ...c, listPriceUSD: posItems.find(i => i.id === c.posItem.id)?.priceUSD })) : cart,
      status: ['Butchery', 'Pool', 'Mini Island'].includes(selectedDept) ? 'Completed' : 'Pending', // Meat cuts, pool and island services complete immediately; dining goes to chef cooking
      tableOrRoom: tableIdentifier,
      customerName: customerName.trim()
        || (chargeToAccount ? customerAccounts.find(a => a.id === selectedAccountId)?.name : chargeToRoom ? bookings.find(b => b.id === selectedBookingId)?.guestName : accumPaidList.map(a => a.guestName).join(', '))
        || undefined,
      ...paymentFields(due, onCredit ? undefined : paymentMethod),
      totalPriceUSD: cartSubtotalUSD,
      vatRate: effectiveVatRate(company),
      guestBookingId: chargeToRoom ? selectedBookingId : undefined,
      customerAccountId: chargeToAccount ? selectedAccountId : undefined,
      customerAccountName: chargeToAccount ? customerAccounts.find(a => a.id === selectedAccountId)?.name : undefined,
      waiterId: effectiveWaiter,
      saleDay: saleDayNow(),
      staffDiscount: staffDiscountOn && selectedDept === 'Butchery' ? (() => {
        const buyer = staff.find(s => s.id === staffBuyerId);
        return { percent: STAFF_DISCOUNT_PERCENT, staffId: staffBuyerId, staffName: buyer?.staffName || '', savedUSD: discountSaved({ items: cart }, id => posItems.find(i => i.id === id)), approvalId: staffApproval!.approvalId, approvedBy: staffApproval!.approvedBy };
      })() : undefined,
      timestamp: new Date().toISOString()
    };

    const orderRejected = onAddOrder(newOrder);
    if (orderRejected) { setOrderError(orderRejected); return; }
    setOrderError('');

    // Dynamic warning alert for offline mode queue
    if (isOffline) {
      onAddMessage(`Offline order ticket ${orderNumber} cached locally. Synced to system cloud ledger automatically upon restoration!`);
    } else {
      onAddMessage(`Dining/Accommodation ticket ${orderNumber} submitted to Crescent Service Hub.`);
    }

    // Set records for receipt modal triggers
    setLastOrderPrinted(newOrder);
    setAccommodationsPaidThisCheckout(accumPaidList);
    setShowPOSReceipt(true);
    resetTill();

    // Reset Cart and parameters
    resetStaffDiscount();
    setCart([]);
    setTableOrRoom('Table 1');
    setChargeToRoom(false);
    setSelectedBookingId('');
    setChargeToAccount(false);
    setSelectedAccountId('');
  };

  const printedVatRate = lastOrderPrinted?.vatRate ?? effectiveVatRate(company);
  const printedInvoice = lastOrderPrinted && posInvoice(lastOrderPrinted, printedVatRate);
  const cartTotal = ticketTotal(cart, till.rate);
  // What the ticket would cost at the menu's full prices, for showing the staff discount
  const listTotal = cents(cart.reduce((s, c) => s + lineAmount(posItems.find(i => i.id === c.posItem.id)?.priceUSD ?? c.posItem.priceUSD, c.quantity, till.rate), 0));
  const entranceDue = ticketTotal(entranceTickets.map(t => ({ posItem: t.item, quantity: countOf(t.key) })), till.rate);

  const currencyPicker = (
    <label className="flex items-center justify-between gap-3 text-xs font-bold text-slate-700">
      Currency
      <select value={till.code} onChange={e => changeCurrency(e.target.value as CurrencyType)} className="w-48 text-xs p-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer">
        {tillRates.map(r => <option key={r.code} value={r.code}>{r.code} - {r.name}{r.code === 'USD' ? '' : ` @ ${r.rate}`}</option>)}
      </select>
    </label>
  );

  if (terminals.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm p-10 text-center space-y-1">
        <h3 className="text-base font-bold text-slate-900">No POS terminal assigned</h3>
        <p className="text-sm text-slate-500">Ask an administrator to assign you a terminal in User Management.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      
      {/* Tab select and operational header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white">Point-of-Sale Terminals</h2>
          <p className="text-sm text-white/85">Synchronized divisional menu items & legacy guest suite charge routes</p>
        </div>
      </div>

      {/* POS Department Selector Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
        {allowed('Restaurant') && (
          <button
            onClick={() => { setSelectedDept('Restaurant'); clearCart(); }}
            className={`p-2.5 rounded-lg border text-left flex justify-between items-center transition-all cursor-pointer ${
              selectedDept === 'Restaurant' 
                ? 'bg-orange-600 text-white border-slate-950 shadow-xs' 
                : 'bg-white text-slate-705 border-slate-205 hover:border-slate-350'
            }`}
          >
            <div className="space-y-0.5">
              <span className="text-[11px] opacity-80 block font-bold text-slate-455">Terminal 01</span>
              <span className="font-bold text-xs tracking-tight flex items-center gap-1">
                <ChefHat className="h-3.5 w-3.5 text-amber-550" /> Restaurant
              </span>
            </div>
            {sessionBadge('Restaurant')}
          </button>
        )}

        {allowed('Cafe') && (
          <button
            onClick={() => { setSelectedDept('Cafe'); clearCart(); }}
            className={`p-2.5 rounded-lg border text-left flex justify-between items-center transition-all cursor-pointer ${
              selectedDept === 'Cafe' 
                ? 'bg-orange-600 text-white border-slate-950 shadow-xs' 
                : 'bg-white text-slate-705 border-slate-205 hover:border-slate-350'
            }`}
          >
            <div className="space-y-0.5">
              <span className="text-[11px] opacity-80 block font-bold text-slate-455">Terminal 02</span>
              <span className="font-bold text-xs tracking-tight flex items-center gap-1">
                <Coffee className="h-3.5 w-3.5 text-amber-500" /> Cafe Bar
              </span>
            </div>
            {sessionBadge('Cafe')}
          </button>
        )}

        {allowed('Butchery') && (
          <button
            onClick={() => { setSelectedDept('Butchery'); clearCart(); }}
            className={`p-2.5 rounded-lg border text-left flex justify-between items-center transition-all cursor-pointer ${
              selectedDept === 'Butchery' 
                ? 'bg-orange-600 text-white border-slate-950 shadow-xs' 
                : 'bg-white text-slate-705 border-slate-205 hover:border-slate-350'
            }`}
          >
            <div className="space-y-0.5">
              <span className="text-[11px] opacity-80 block font-bold text-slate-455">Terminal 03</span>
              <span className="font-bold text-xs tracking-tight flex items-center gap-1">
                <Beef className="h-3.5 w-3.5 text-red-500" /> Butchery
              </span>
            </div>
            {sessionBadge('Butchery')}
          </button>
        )}

        {allowed('Conferencing') && (
          <button
            onClick={() => { setSelectedDept('Conferencing'); clearCart(); }}
            className={`p-2.5 rounded-lg border text-left flex justify-between items-center transition-all cursor-pointer ${
              selectedDept === 'Conferencing' 
                ? 'bg-orange-600 text-white border-slate-950 shadow-xs' 
                : 'bg-white text-slate-705 border-slate-205 hover:border-slate-350'
            }`}
          >
            <div className="space-y-0.5">
              <span className="text-[11px] opacity-80 block font-bold text-slate-455">Terminal 04</span>
              <span className="font-bold text-xs tracking-tight flex items-center gap-1">
                <Award className="h-3.5 w-3.5 text-orange-500" /> Conferencing
              </span>
            </div>
            {sessionBadge('Conferencing')}
          </button>
        )}

        {allowed('Accommodation') && (
          <button
            onClick={() => { setSelectedDept('Accommodation'); clearCart(); }}
            className={`p-2.5 rounded-lg border text-left flex justify-between items-center transition-all cursor-pointer ${
              selectedDept === 'Accommodation' 
                ? 'bg-orange-600 text-white border-slate-950 shadow-xs' 
                : 'bg-white text-slate-705 border-slate-205 hover:border-slate-350'
            }`}
          >
            <div className="space-y-0.5">
              <span className="text-[11px] opacity-80 block font-bold text-slate-455">Terminal 05</span>
              <span className="font-bold text-xs tracking-tight flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5 text-orange-400" /> Suite Room Rate
              </span>
            </div>
            {sessionBadge('Accommodation')}
          </button>
        )}
        {allowed('Entrance') && (
          <button
            onClick={() => { setSelectedDept('Entrance'); clearCart(); }}
            className={`p-2.5 rounded-lg border text-left flex justify-between items-center transition-all cursor-pointer ${
              selectedDept === 'Entrance' 
                ? 'bg-orange-600 text-white border-slate-950 shadow-xs' 
                : 'bg-white text-slate-705 border-slate-205 hover:border-slate-350'
            }`}
          >
            <div className="space-y-0.5">
              <span className="text-[11px] opacity-80 block font-bold text-slate-455">Terminal 06</span>
              <span className="font-bold text-xs tracking-tight flex items-center gap-1">
                <Ticket className="h-3.5 w-3.5 text-emerald-500" /> Entrance Gate
              </span>
            </div>
            {sessionBadge('Entrance')}
          </button>
        )}

        {([
          { dept: 'Pool', no: '07', label: 'Pool', icon: <Waves className="h-3.5 w-3.5 text-sky-500" /> },
          { dept: 'Boma', no: '08', label: 'Boma', icon: <Flame className="h-3.5 w-3.5 text-red-500" /> },
          { dept: 'Mini Island', no: '09', label: 'Mini Island', icon: <Palmtree className="h-3.5 w-3.5 text-emerald-500" /> },
        ] as const).filter(t => allowed(t.dept)).map(t => (
          <button
            key={t.dept}
            onClick={() => { setSelectedDept(t.dept); clearCart(); }}
            className={`p-2.5 rounded-lg border text-left flex justify-between items-center transition-all cursor-pointer ${
              selectedDept === t.dept 
                ? 'bg-orange-600 text-white border-slate-950 shadow-xs' 
                : 'bg-white text-slate-705 border-slate-205 hover:border-slate-350'
            }`}
          >
            <div className="space-y-0.5">
              <span className="text-[11px] opacity-80 block font-bold text-slate-455">Terminal {t.no}</span>
              <span className="font-bold text-xs tracking-tight flex items-center gap-1">
                {t.icon} {t.label}
              </span>
            </div>
            {sessionBadge(t.dept)}
          </button>
        ))}
      </div>

      {session && (
        <div key={session.id}>
          <SessionBar currencies={closingCurrencies(company, session, orders)} session={session} canClose={canCloseAny || session.openedById === userId}
            onClose={async (counted, notes) => { await onCloseSession(session.id, counted, notes); clearCart(); setEntranceCounts({}); setClosedSessionId(session.id); }} />
        </div>
      )}
      {closedSession && <ZReportModal session={closedSession} company={company} onClose={() => setClosedSessionId('')} />}

      {!session ? (
        <div key={terminal}><SessionOpenForm currencies={tillCurrencies(company)} terminal={terminal} onOpen={openingFloat => onOpenSession(terminal, openingFloat)} /></div>
      ) : selectedDept === 'Entrance' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          <div className="lg:col-span-7 space-y-2">
            <div className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-205">
              <span className="text-xs text-slate-500 px-1">{entranceTickets.length} ticket types</span>
              <div className="flex items-center gap-2">
                {canEdit && restorableCount('Entrance') > 0 && (
                  <button
                    onClick={() => onRestoreDefaultItems('Entrance')}
                    className="text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-205 px-2.5 py-1 rounded-lg cursor-pointer"
                  >
                    Restore deleted ({restorableCount('Entrance')})
                  </button>
                )}
                {canEdit && (
                  <button
                    onClick={() => (showAddItem ? closeAddItem() : openAddItem())}
                    className="text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Custom Ticket
                  </button>
                )}
              </div>
            </div>

            {showAddItem && (
              <div className="bg-orange-50 border border-orange-600/35 rounded-lg p-3 space-y-2 animate-fade-in">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-orange-700">{editingItemId ? 'Edit entrance ticket' : 'New entrance ticket type'}</span>
                  <button onClick={closeAddItem} aria-label="Cancel custom ticket" className="text-slate-400 hover:text-slate-700 cursor-pointer">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={newItemName}
                    onChange={e => setNewItemName(e.target.value)}
                    placeholder="e.g. Senior Citizen, Group of 10"
                    aria-label="Custom ticket name"
                    className="sm:col-span-3 text-xs p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={newItemPrice}
                    onChange={e => setNewItemPrice(e.target.value)}
                    placeholder="USD"
                    title="Price in USD (0 = free)"
                    aria-label="Custom ticket price in USD"
                    className="sm:col-span-1 text-xs p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button onClick={closeAddItem} className="text-xs px-2.5 py-1 rounded-lg bg-white border border-slate-205 text-slate-600 cursor-pointer">Cancel</button>
                  <button
                    onClick={handleSaveItem}
                    disabled={!canSaveItem}
                    className={`text-xs font-bold px-2.5 py-1 rounded-lg ${canSaveItem ? 'bg-orange-600 hover:bg-orange-700 text-white cursor-pointer' : 'bg-slate-300 text-slate-500 cursor-not-allowed'}`}
                  >
                    {editingItemId ? 'Update Ticket' : 'Save Ticket'}
                  </button>
                </div>
              </div>
            )}

            {entranceTickets.map(t => (
              <div key={t.key} className="p-3 bg-white rounded-xl border border-slate-200/70 border-t-4 border-t-emerald-500 shadow-sm flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-800">{t.label}</h4>
                  <p className="text-[11px] text-slate-500">{t.hint}</p>
                  <span className="text-xs font-bold text-slate-900">{t.item.priceUSD === 0 ? 'FREE' : `$${t.item.priceUSD.toFixed(2)} each`}</span>
                </div>
                <div className="flex items-center gap-2">
                {canEdit && (<>
                  <button
                    onClick={() => openEditItem(t.item)}
                    aria-label={`Edit ticket ${t.label}`}
                    className="text-slate-400 hover:text-orange-600 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      const note = t.custom ? '' : ' It is a built-in ticket; you can bring it back with "Restore".';
                      if (window.confirm(`Delete ticket type "${t.label}"?${note}`)) {
                        setEntranceCounts(c => ({ ...c, [t.key]: 0 }));
                        onRemovePosItem(t.key);
                      }
                    }}
                    aria-label={`Remove ticket ${t.label}`}
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>)}
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-205 p-1 rounded-lg">
                  <button onClick={() => adjustEntrance(t.key, -1)} aria-label={`Decrease ${t.label}`} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-200 cursor-pointer">
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="text-base font-bold min-w-[28px] text-center">{countOf(t.key)}</span>
                  <button onClick={() => adjustEntrance(t.key, 1)} aria-label={`Add ${t.label}`} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-200 cursor-pointer">
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 bg-white rounded-lg border border-slate-205 p-3 space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-205 pb-2">
              <div className="flex items-center gap-1.5">
                <Users className="h-4 w-4 text-slate-900" />
                <h3 className="text-xs font-bold text-slate-900">Entrance Ticket</h3>
              </div>
              {entranceVisitors > 0 && (
                <button onClick={() => { setEntranceCounts({}); resetArrival(); setOrderError(''); }} className="text-xs text-red-650 hover:text-red-700 font-bold flex items-center gap-0.5 cursor-pointer">
                  <Trash2 className="h-3 w-3" /> Clear
                </button>
              )}
            </div>

            <div className="space-y-1 text-xs">
              {entranceTickets.map(t => (
                <div key={t.key} className="flex justify-between text-slate-600">
                  <span>{countOf(t.key)} x {t.label}</span>
                  <span>{inTill(t.item.priceUSD, countOf(t.key))}</span>
                </div>
              ))}
              <div className="flex justify-between text-slate-500 pt-1 border-t border-slate-100">
                <span>Total visitors</span>
                <span>{entranceVisitors}</span>
              </div>
              <div className="flex justify-between text-slate-900 font-bold pt-1.5 border-t border-dashed border-slate-205">
                <span>Total Due</span>
                <span className="text-orange-705">{formatMoney(entranceDue, till.code)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-505 block">Payment Method</label>
                <select value={entrancePayment} onChange={e => setEntrancePayment(e.target.value as 'Cash' | 'Card' | 'Mobile Pay')} className="w-full text-xs p-1.5 rounded-lg border border-slate-205 bg-slate-50/50">
                  <option>Cash</option>
                  <option>Card</option>
                  <option>Mobile Pay</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-505 block">Gate Clerk</label>
                <select value={effectiveWaiter} onChange={e => setSelectedWaiter(e.target.value)} className="w-full text-xs p-1.5 rounded-lg border border-slate-205 bg-slate-50/50">
                  {availableWaiters.length === 0 && <option value="Unassigned">No rostered staff</option>}
                  {availableWaiters.map(st => (
                    <option key={st.id} value={st.id}>{st.staffName}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <span id="entranceArrival" className="text-[11px] font-bold text-slate-505 block">Arrival</span>
              <div role="radiogroup" aria-labelledby="entranceArrival" className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 border border-slate-205">
                {ARRIVALS.map(a => {
                  const Icon = a === 'Drive-in' ? Car : Footprints;
                  return (
                    <button
                      key={a}
                      type="button"
                      role="radio"
                      aria-checked={arrival === a}
                      onClick={() => { setArrival(a); setOrderError(''); }}
                      className={`py-1.5 rounded-md text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                        arrival === a ? 'bg-white text-orange-700 shadow-xs border border-orange-200' : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" /> {a}
                    </button>
                  );
                })}
              </div>
            </div>

            {arrival === 'Drive-in' && (
              <div className="space-y-1">
                <label htmlFor="vehicleReg" className="text-[11px] font-bold text-slate-505 block">Vehicle Reg Number</label>
                <input
                  id="vehicleReg"
                  type="text"
                  required
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={VEHICLE_REG_MAX}
                  value={vehicleReg}
                  onChange={e => { setVehicleReg(e.target.value.toUpperCase()); setOrderError(''); }}
                  placeholder="e.g. B 123 ABC"
                  className="w-full text-xs font-bold tracking-wider p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none focus:border-orange-400"
                />
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="entranceCustomer" className="text-[11px] font-bold text-slate-505 block">Customer / Group Name (optional)</label>
              <input id="entranceCustomer" type="text" maxLength={120} value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="e.g. Moyo family" className="w-full text-[11px] p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none" />
            </div>

            {currencyPicker}
            {entrancePayment === 'Cash' && entranceTotal > 0 && (
              <TenderPanel total={entranceDue} currency={till.code} value={tendered} onChange={v => { setTendered(v); setOrderError(''); }} />
            )}
            {orderError && <p role="alert" className="text-[11px] text-red-700">{orderError}</p>}

            <button
              onClick={handleEntranceCheckout}
              disabled={entranceVisitors === 0}
              className={`w-full py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                entranceVisitors === 0 ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-orange-600 hover:bg-orange-700 text-white cursor-pointer'
              }`}
            >
              {entranceTotal === 0 && entranceVisitors > 0 ? 'Issue Free Entry Pass' : `Charge ${formatMoney(entranceDue, till.code)} & Issue Ticket`}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            {lastOrderPrinted?.department === 'Entrance' && (
              <div className="bg-slate-50 border border-slate-205 rounded-lg p-2 text-center text-[11px] space-y-1">
                <span className="text-slate-500">Retrieval: {lastOrderPrinted.orderNumber}</span>
                <div className="flex gap-1.5 justify-center">
                  <button onClick={() => { setShowPOSReceipt(true); setShowPOSInvoice(false); }} className="px-1.5 py-0.5 bg-orange-600 hover:bg-orange-700 rounded-lg text-white flex items-center gap-0.5 text-[11px] cursor-pointer">
                    <ReceiptIcon className="h-2.5 w-2.5 text-emerald-400" /> Receipt
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
      <>

      {(selectedDept === 'Cafe' || selectedDept === 'Butchery') && onStockCount && (() => {
        const loc: StockCountLocation = selectedDept === 'Cafe' ? 'Cafe Bar' : 'Butchery';
        return (
          <div className="mb-3 space-y-2">
            <button type="button" onClick={() => setShowCount(v => !v)} aria-expanded={showCount}
              className="text-xs font-bold flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer">
              <ClipboardCheck className="h-3.5 w-3.5 text-orange-600" /> {showCount ? 'Hide' : 'Open'} Daily Stock Count
            </button>
            {showCount && <DailyStockCount location={loc} inventory={inventory} counts={stockCounts} role={role} onSubmit={onStockCount} />}
          </div>
        );
      })()}

      {/* Main split: Menu Item Cards vs Cart Ledger Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        
        {/* Menu selections left side */}
        <div className="lg:col-span-7 space-y-3">
          <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-sm space-y-2">
            <div className="space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-orange-400" />
                <input
                  type="text"
                  placeholder={isAccommodation ? 'Search guest, email, facility, booking ID...' : `Search ${selectedDept} items or categories...`}
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="w-full text-sm pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-gradient-to-r from-orange-50/60 to-white focus:outline-none focus:ring-2 focus:ring-orange-300"
                />
                {searchTerm && (
                  <button onClick={() => setSearchTerm('')} className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer" title="Clear search">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {isAccommodation ? (
                <>
                  <select value={stayDeptFilter} onChange={e => { setStayDeptFilter(e.target.value); setStayFacilityFilter('All'); }} className={selectCls(stayDeptFilter !== 'All')} title="Booking Department">
                    <option value="All">All departments</option>
                    {stayDeptOptions.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <select value={stayFacilityFilter} onChange={e => setStayFacilityFilter(e.target.value)} className={`${selectCls(stayFacilityFilter !== 'All')} min-w-0`} title="Facility / Suite">
                    <option value="All">All facilities / suites</option>
                    {stayFacilityOptions.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                  <select value={stayStatusFilter} onChange={e => setStayStatusFilter(e.target.value)} className={selectCls(stayStatusFilter !== 'All')} title="Status">
                    <option value="All">All statuses</option>
                    <option value="Confirmed">Confirmed</option>
                    <option value="Pending">Pending</option>
                  </select>
                </>
              ) : (
                <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className={selectCls(categoryFilter !== 'All')} title="Category">
                  <option value="All">All categories</option>
                  {categoryOptions.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Showing <strong className="text-slate-800">{isAccommodation ? filteredStays.length : displayedItems.length}</strong> of {isAccommodation ? `${unpaidStays.length} unpaid stays` : `${deptItems.length} ${selectedDept} items`}
              </span>
              <div className="flex items-center gap-2">
                {isFiltering && (
                  <button onClick={clearFilters} className="text-orange-600 hover:text-orange-800 font-semibold cursor-pointer">Clear filters</button>
                )}
                {canEdit && !isAccommodation && restorableCount(selectedDept) > 0 && (
                  <button
                    onClick={() => onRestoreDefaultItems(selectedDept as POSItem['department'])}
                    className="text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-205 px-2.5 py-1 rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    Restore deleted ({restorableCount(selectedDept)})
                  </button>
                )}
                {!isAccommodation && <ViewToggle mode={viewMode} onChange={setViewMode} />}
                {canEdit && !isAccommodation && (
                  <button
                    onClick={() => (showAddItem ? closeAddItem() : openAddItem())}
                    className="text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 px-2.5 py-1 rounded-lg flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Custom Item
                  </button>
                )}
              </div>
            </div>
          </div>

          {showAddItem && selectedDept !== 'Accommodation' && (
            <div className="bg-orange-50 border border-orange-600/35 rounded-lg p-3 space-y-2 animate-fade-in">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-orange-700">{editingItemId ? `Edit ${selectedDept} menu item` : `New ${selectedDept} menu item`}</span>
                <button onClick={closeAddItem} aria-label="Cancel custom item" className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                <input
                  type="text"
                  value={newItemName}
                  onChange={e => setNewItemName(e.target.value)}
                  placeholder="Item name"
                  aria-label="Custom item name"
                  className="sm:col-span-3 text-xs p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none"
                />
                <select
                  value={newItemCategory}
                  onChange={e => setNewItemCategory(e.target.value as POSItem['category'])}
                  aria-label="Custom item category"
                  className="sm:col-span-2 text-xs p-1.5 rounded-lg border border-slate-205 bg-white"
                >
                  {ITEM_CATEGORIES.filter(c => c !== 'Drinks' || selectedDept === 'Cafe' || newItemCategory === 'Drinks').map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newItemPrice}
                  onChange={e => setNewItemPrice(e.target.value)}
                  placeholder="USD"
                  aria-label="Custom item price in USD"
                  className="sm:col-span-1 text-xs p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none"
                />
              </div>
              {selectedDept === 'Cafe' && newItemCategory === 'Drinks' && (
                <p className="text-[11px] text-orange-700" role="note">
                  On Saturdays and Sundays, drinks are sold at {DRINKS_MARKUP_PERCENT}% above this price on the Cafe Bar terminal
                  {Number(newItemPrice) > 0 ? ` ($${(Math.round(Number(newItemPrice) * (1 + DRINKS_MARKUP_PERCENT / 100) * 100) / 100).toFixed(2)})` : ''}. On weekdays they are sold at this price.
                </p>
              )}
              {needsStock ? (
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-bold text-slate-600" htmlFor="custom-item-stock">Opening stock</label>
                  <input
                    id="custom-item-stock"
                    type="number"
                    min="0"
                    step="1"
                    value={newItemStock}
                    onChange={e => setNewItemStock(e.target.value)}
                    aria-label="Opening stock quantity"
                    className="w-24 text-xs p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none"
                  />
                  <span className="text-[11px] text-slate-500">This item is also registered in Inventory with this quantity.</span>
                </div>
              ) : editingItemId ? (
                <p className="text-[11px] text-slate-500">Stock is managed in Inventory.</p>
              ) : null}
              <div className="flex justify-end gap-2">
                <button onClick={closeAddItem} className="text-xs px-2.5 py-1 rounded-lg bg-white border border-slate-205 text-slate-600 cursor-pointer">Cancel</button>
                <button
                  onClick={handleSaveItem}
                  disabled={!canSaveItem}
                  className={`text-xs font-bold px-2.5 py-1 rounded-lg ${canSaveItem ? 'bg-orange-600 hover:bg-orange-700 text-white cursor-pointer' : 'bg-slate-300 text-slate-500 cursor-not-allowed'}`}
                >
                  {editingItemId ? 'Update Item' : 'Save Item'}
                </button>
              </div>
            </div>
          )}

          {selectedDept === 'Accommodation' ? (
            (() => {
              const unpaidActiveBookings = filteredStays;

              if (unpaidActiveBookings.length === 0) {
                return (
                  <div className="bg-white py-12 text-center border rounded-lg border-dashed border-slate-205 text-slate-400">
                    <AlertCircle className="h-6 w-6 text-slate-300 mx-auto mb-1.5" />
                    <p className="text-xs font-bold">{unpaidStays.length > 0 ? 'No Stays Match Your Search or Filters' : 'No Outstanding Accommodation Stays'}</p>
                    <p className="text-[13px] mt-0.5 font-sans">{unpaidStays.length > 0 ? 'Try clearing the search or filters above.' : 'All active checked-in residents have fully paid their suites checkouts.'}</p>
                  </div>
                );
              }

              return (
                <>
                {editingStay && (
                  <div className="bg-orange-50 border border-orange-600/35 rounded-lg p-3 space-y-2 mb-2 animate-fade-in">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-orange-700">Edit stay - {editingStay.guestName}</span>
                      <button onClick={closeEditStay} aria-label="Cancel stay edit" className="text-slate-400 hover:text-slate-700 cursor-pointer">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={stayRoom}
                        onChange={e => setStayRoom(e.target.value)}
                        placeholder="Room / suite"
                        aria-label="Stay room"
                        className="sm:col-span-2 text-xs p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={stayRate}
                        onChange={e => setStayRate(e.target.value)}
                        placeholder="Total USD"
                        title="Total stay rate in USD"
                        aria-label="Stay total rate in USD"
                        className="sm:col-span-2 text-xs p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none"
                      />
                    </div>
                    {stayRateNum < stayPaid && (
                      <p className="text-[11px] text-red-600">Rate cannot be below the ${stayPaid.toFixed(2)} already paid.</p>
                    )}
                    <div className="flex justify-end gap-2">
                      <button onClick={closeEditStay} className="text-xs px-2.5 py-1 rounded-lg bg-white border border-slate-205 text-slate-600 cursor-pointer">Cancel</button>
                      <button
                        onClick={handleSaveStay}
                        disabled={!canSaveStay}
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg ${canSaveStay ? 'bg-orange-600 hover:bg-orange-700 text-white cursor-pointer' : 'bg-slate-300 text-slate-500 cursor-not-allowed'}`}
                      >
                        Update Stay
                      </button>
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {unpaidActiveBookings.map(b => {
                    const balance = b.totalPriceUSD - (b.payoutAmount || 0);
                    const isBInCart = cart.some(c => c.posItem.id === `ACC-${b.id}`);
                    return (
                      <div 
                        key={b.id}
                        onClick={() => {
                          if (isBInCart) return;
                          // Synthesize visual POSItem representation representing the Accommodation stay
                          const accomItem: POSItem = {
                            id: `ACC-${b.id}`,
                            name: `Accommodation - ${b.guestName} (${b.details})`,
                            category: 'Conferencing Pack',
                            priceUSD: balance,
                            department: 'Conferencing',
                            available: true
                          };
                          addToCart(accomItem);
                        }}
                        className={`p-3 bg-white rounded-lg border transition-all cursor-pointer shadow-xs group flex flex-col justify-between gap-2.5 relative ${
                          isBInCart 
                            ? 'border-emerald-350 bg-emerald-50/10 cursor-not-allowed' 
                            : 'border-emerald-250 hover:border-emerald-500 hover:bg-emerald-50/5'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex justify-between items-start gap-2">
                            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-1.5 py-0.2 rounded-lg">
                              Suite Room {b.details}
                            </span>
                            <span className="text-[11px] text-slate-400">ID: {b.id}</span>
                          </div>
                          <h4 className="text-xs font-bold text-slate-850 line-clamp-1 group-hover:text-emerald-700 transition-colors leading-tight">{b.guestName}</h4>
                          <p className="text-[11px] text-slate-500">Stay: {b.startDate} to {b.endDate}</p>
                        </div>

                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                          <div className="space-y-0.5">
                            <span className="text-[11px] text-slate-400 block leading-none">REMAINING RATE SYSTEM DUE</span>
                            <span className="text-xs font-bold text-slate-900">${balance.toFixed(2)}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {canEdit && (<>
                              <button
                                onClick={e => { e.stopPropagation(); openEditStay(b); }}
                                aria-label={`Edit stay ${b.guestName}`}
                                className="text-slate-400 hover:text-orange-600 cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                onClick={e => {
                                  e.stopPropagation();
                                  if (window.confirm(`Delete the stay for ${b.guestName} (${b.details})? It is marked Cancelled in Bookings and removed from this terminal.`)) {
                                    setCart(prev => prev.filter(c => c.posItem.id !== `ACC-${b.id}`));
                                    if (editingStayId === b.id) closeEditStay();
                                    onUpdateBookingStatus(b.id, 'Cancelled');
                                  }
                                }}
                                aria-label={`Delete stay ${b.guestName}`}
                                className="text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </>)}
                            <button
                              disabled={isBInCart}
                              className={`text-[11px] font-bold flex items-center gap-0.5 cursor-pointer ${
                                isBInCart ? 'text-slate-400' : 'text-emerald-700 hover:text-emerald-850'
                              }`}
                            >
                              <Plus className="h-2.5 w-2.5" /> {isBInCart ? 'ADDED TICKET' : 'ADD TICKET'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                </>
              );
            })()
          ) : displayedItems.length === 0 ? (
            <div className="bg-white py-12 text-center border rounded-lg border-dashed border-slate-205 text-slate-400">
              <AlertCircle className="h-6 w-6 text-slate-300 mx-auto mb-1.5" />
              <p className="text-xs font-bold">No Items Match Query</p>
            </div>
          ) : viewMode === 'list' ? (
            <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Item</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Category</th>
                    <th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Stock</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap text-right">Price</th>
                    <th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap text-right">In cart</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedItems.map(item => {
                    const inCartCount = qtyInCart(item.id);
                    const stk = stockOf(item);
                    const soldOut = stk.tracked && (!stk.linked || stk.stock <= 0);
                    return (
                      <tr
                        key={item.id}
                        onClick={() => addToCart(item)}
                        aria-disabled={soldOut}
                        className={`cursor-pointer hover:bg-orange-50/60 ${soldOut ? 'opacity-55' : ''}`}
                      >
                        <td className="px-3 py-2 font-bold text-slate-800">{item.name}</td>
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{item.category}{hasDrinksMarkup(item) ? (weekend ? ` · +${DRINKS_MARKUP_PERCENT}% weekend` : ` · +${DRINKS_MARKUP_PERCENT}% at weekends`) : ''}{item.custom ? ' · Custom' : ''}</td>
                        <td className={`px-3 py-2 font-bold whitespace-nowrap ${soldOut ? 'text-red-600' : stk.low ? 'text-amber-600' : 'text-emerald-700'}`}>
                          {!stk.tracked ? '-' : !stk.linked ? 'Not in inventory' : stk.stock <= 0 ? 'Out of stock' : `${stk.stock} ${stk.unit}${stk.low ? ' (low)' : ''}`}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-slate-900">${item.priceUSD.toFixed(2)}</td>
                        <td className="px-3 py-2 text-right">
                          {inCartCount > 0 && <span className="text-[11px] bg-orange-600 text-white font-bold px-1.5 py-0.5 rounded-full">{inCartCount}</span>}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            {canEdit && (<>
                              <button
                                onClick={e => { e.stopPropagation(); openEditItem(item); }}
                                aria-label={`Edit ${item.name}`}
                                className="text-slate-400 hover:text-orange-600 cursor-pointer"
                              ><Pencil className="h-3 w-3" /></button>
                              <button
                                onClick={e => {
                                  e.stopPropagation();
                                  const note = item.custom ? '' : ' It is a built-in item; you can bring it back with "Restore deleted".';
                                  if (window.confirm(`Delete "${item.name}" from the menu?${note}`)) {
                                    setCart(prev => prev.filter(c => c.posItem.id !== item.id));
                                    onRemovePosItem(item.id);
                                  }
                                }}
                                aria-label={`Remove ${item.name}`}
                                className="text-slate-400 hover:text-red-600 cursor-pointer"
                              ><Trash2 className="h-3 w-3" /></button>
                            </>)}
                            <button className="text-[11px] font-bold text-slate-600 hover:text-orange-700 flex items-center gap-0.5 cursor-pointer">
                              <Plus className="h-2.5 w-2.5" /> ADD
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {displayedItems.map(item => {
                const inCartCount = cart.find(c => c.posItem.id === item.id)?.quantity || 0;
                const stk = stockOf(item);
                const soldOut = stk.tracked && (!stk.linked || stk.stock <= 0);
                return (
                  <div 
                    key={item.id}
                    onClick={() => addToCart(item)}
                    aria-disabled={soldOut}
                    className={`${soldOut ? 'opacity-55 ' : ''}p-3 bg-gradient-to-br ${DEPT_COLORS[item.department] || ''} to-white rounded-xl border border-slate-200/70 border-t-4 hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer shadow-sm group flex flex-col justify-between gap-2.5 relative`}
                  >
                    <div className="space-y-1">
                      <div className="flex justify-between items-start gap-2">
                        <span className="text-[11px] font-bold text-slate-455 bg-slate-50 border border-slate-150 px-1.5 py-0.2 rounded-lg">
                          {item.category}{hasDrinksMarkup(item) ? (weekend ? ` · +${DRINKS_MARKUP_PERCENT}% weekend` : ` · +${DRINKS_MARKUP_PERCENT}% at weekends`) : ''}{item.custom ? ' · Custom' : ''}
                        </span>
                        {inCartCount > 0 && (
                          <span className="text-[11px] bg-orange-600 border border-orange-700 text-white font-bold h-4 w-4 rounded-full flex items-center justify-center">
                            {inCartCount}
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs font-bold text-slate-800 line-clamp-1 group-hover:text-orange-700 transition-colors leading-tight">{item.name}</h4>
                      {stk.tracked && (
                        <span className={`text-[11px] font-bold ${soldOut ? 'text-red-600' : stk.low ? 'text-amber-600' : 'text-emerald-700'}`}>
                          {!stk.linked ? 'Not in inventory' : stk.stock <= 0 ? 'Out of stock' : `${stk.stock} ${stk.unit} in stock${stk.low ? ' (low)' : ''}`}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                      <span className="text-xs font-bold text-slate-900">${item.priceUSD.toFixed(2)}</span>
                      <div className="flex items-center gap-2">
                        {canEdit && (<>
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              openEditItem(item);
                            }}
                            aria-label={`Edit ${item.name}`}
                            className="text-slate-400 hover:text-orange-600 cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              const note = item.custom ? '' : ' It is a built-in item; you can bring it back with "Restore deleted".';
                              if (window.confirm(`Delete "${item.name}" from the menu?${note}`)) {
                                setCart(prev => prev.filter(c => c.posItem.id !== item.id));
                                onRemovePosItem(item.id);
                              }
                            }}
                            aria-label={`Remove ${item.name}`}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>)}
                        <button className="text-[11px] font-bold text-slate-555 hover:text-orange-700 flex items-center gap-0.5 cursor-pointer">
                          <Plus className="h-2.5 w-2.5" /> ADDCART
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!isAccommodation && categoryFilter === 'All' && unpriced.length > 0 && (
            <section aria-label="Stock without a selling price" className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
              <h3 className="text-xs font-bold text-amber-900">In inventory, but cannot be sold yet: no selling price ({unpriced.length})</h3>
              <p className="text-[11px] text-amber-800">To sell one, open Inventory, switch to List view and press Update (or tick several and change their selling price). It joins this menu once it has a price.</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {unpriced.map(i => (
                  <li key={i.id} className="bg-white border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-700">{i.name}</span>
                    <span className="text-[11px] text-slate-500 whitespace-nowrap">{i.stock} {i.unit} · no price</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Right side checkout drawer */}
        <div className="lg:col-span-5 bg-white rounded-lg border border-slate-205 p-3 space-y-4 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-205 pb-2">
            <div className="flex items-center gap-1.5">
              <ShoppingBag className="h-4 w-4 text-slate-900" />
              <h3 className="text-xs font-bold text-slate-900">Current Ticket Cart</h3>
            </div>
            {cart.length > 0 && (
              <button 
                onClick={clearCart}
                className="text-xs text-red-650 hover:text-red-700 font-bold flex items-center gap-0.5 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" /> Clear Cart
              </button>
            )}
          </div>

          {orderError && (
            <div role="alert" className="flex items-start gap-1.5 text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-px" />
              <span className="flex-1">{orderError}</span>
              <button onClick={() => setOrderError('')} aria-label="Dismiss" className="cursor-pointer"><X className="h-3 w-3" /></button>
            </div>
          )}

          {/* Cart item elements */}
          {cart.length === 0 ? (
            <div className="py-12 text-center text-slate-400 border border-dashed border-slate-205 rounded-lg">
              <ShoppingBag className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-600">Terminal Ticket is Empty</p>
              <p className="text-xs text-slate-450 mt-0.5">Select items from the left catalogue menu.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                {cart.map((item) => (
                  <div key={item.posItem.id} className="p-2 bg-slate-50 border border-slate-205 rounded-lg space-y-1.5 animate-fade-in">
                    <div className="flex justify-between items-start gap-4">
                      <div>
                        <h4 className="text-[11px] font-bold text-slate-800 leading-tight">{item.posItem.name}</h4>
                        <span className="text-[11px] text-slate-450">{inTill(item.posItem.priceUSD)} {isWeighed(item) ? 'per kg' : 'each'} · {inTill(item.posItem.priceUSD, item.quantity)}</span>
                      </div>
                      
                      {/* Quantity tools */}
                      <div className="flex items-center gap-1.5 bg-white border border-slate-205 p-0.5 rounded-lg">
                        <button onClick={() => updateQuantity(item.posItem.id, isWeighed(item) ? -0.5 : -1)} className="p-0.5 rounded-lg text-slate-505 hover:bg-slate-105 cursor-pointer">
                          <Minus className="h-2.5 w-2.5" />
                        </button>
                        {isWeighed(item)
                          ? <><QtyInput decimal value={item.quantity} label={`Weight in kg of ${item.posItem.name}`} onCommit={n => setQuantity(item.posItem.id, n)} /><span className="text-[11px] font-bold text-slate-500 pr-0.5">kg</span></>
                          : <QtyInput value={item.quantity} label={`Units of ${item.posItem.name}`} onCommit={n => setQuantity(item.posItem.id, n)} />}
                        <button onClick={() => addToCart(item.posItem, isWeighed(item) ? 0.5 : 1)} className="p-0.5 rounded-lg text-slate-505 hover:bg-slate-105 cursor-pointer">
                          <Plus className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    </div>

                    {/* Operational cooking notes */}
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="Add cooking specs / notes..."
                        value={item.notes}
                        onChange={e => updateNotes(item.posItem.id, e.target.value)}
                        className="w-full text-[11px] p-1 border border-slate-205 focus:outline-none focus:border-slate-500 rounded-lg bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Waiter Assign Profile */}
              <div className="pt-3 border-t border-slate-205 grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-505 block">Clerk Waiter ID</label>
                  <select 
                    value={effectiveWaiter}
                    onChange={e => setSelectedWaiter(e.target.value)}
                    className="w-full text-xs p-1.5 rounded-lg border border-slate-205 bg-slate-50/50"
                  >
                    {availableWaiters.length === 0 && <option value="Unassigned">No rostered staff</option>}
                    {availableWaiters.map(st => (
                      <option key={st.id} value={st.id}>{st.staffName}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-505 block">Ticket Route</label>
                  <div className="flex items-center gap-1.5 pt-2">
                    <input 
                      type="checkbox" 
                      id="roomCharge" 
                      checked={chargeToRoom}
                      onChange={e => { setChargeToRoom(e.target.checked); if (e.target.checked) { setChargeToAccount(false); setSelectedAccountId(''); } setOrderError(''); }}
                      className="rounded border-slate-300 text-orange-600"
                    />
                    <label htmlFor="roomCharge" className="text-xs text-slate-705 font-bold cursor-pointer">To Room?</label>
                  </div>
                  {selectedDept === 'Butchery' && (
                    <div className="flex items-center gap-1.5 pt-1">
                      <input type="checkbox" id="staffPurchase" checked={staffPurchase}
                        onChange={e => { if (e.target.checked) setStaffPurchase(true); else resetStaffDiscount(); setOrderError(''); }}
                        className="rounded border-slate-300 text-orange-600" />
                      <label htmlFor="staffPurchase" className="text-xs text-slate-705 font-bold cursor-pointer">Staff purchase ({STAFF_DISCOUNT_PERCENT}% off)</label>
                    </div>
                  )}
                  {selectedDept !== 'Accommodation' && (
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="checkbox"
                        id="accountCharge"
                        checked={chargeToAccount}
                        onChange={e => { setChargeToAccount(e.target.checked); if (e.target.checked) { setChargeToRoom(false); setSelectedBookingId(''); } else setSelectedAccountId(''); setOrderError(''); }}
                        className="rounded border-slate-300 text-orange-600"
                      />
                      <label htmlFor="accountCharge" className="text-xs text-slate-705 font-bold cursor-pointer">To Customer Account?</label>
                    </div>
                  )}
                </div>
              </div>

              {staffPurchase && selectedDept === 'Butchery' && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg space-y-1 animate-fade-in">
                  <label htmlFor="staffBuyer" className="text-[11px] font-bold text-emerald-800">Staff member buying ({STAFF_DISCOUNT_PERCENT}% staff discount)</label>
                  <select id="staffBuyer" value={staffBuyerId} onChange={e => { setStaffBuyerId(e.target.value); setStaffApproval(null); setApprovalError(''); setOrderError(''); }} className="w-full text-[11px] p-1 rounded-lg border border-slate-205 bg-white">
                    <option value="">-- Choose the staff member --</option>
                    {[...staff].sort((a, b) => a.staffName.localeCompare(b.staffName)).map(s => <option key={s.id} value={s.id}>{s.staffName}</option>)}
                  </select>
                  {staffDiscountOn ? (
                    <p className="text-[11px] text-emerald-800 font-bold" role="status">Approved by {staffApproval!.approvedBy}. Every Butchery item on this ticket is at half price, and the sale is recorded against the staff member.</p>
                  ) : staffBuyerId ? (
                    <div className="space-y-1" role="group" aria-label="Manager approval">
                      <p className="text-[11px] text-emerald-800">A manager (Admin or General Manager) must approve the discount: they type their own email and password here.</p>
                      <input type="email" value={mgrEmail} onChange={e => setMgrEmail(e.target.value)} placeholder="Manager email" aria-label="Manager email" autoComplete="off" className="w-full text-[11px] p-1.5 rounded-lg border border-slate-205 bg-white" />
                      <input type="password" value={mgrPassword} onChange={e => setMgrPassword(e.target.value)} placeholder="Manager password" aria-label="Manager password" autoComplete="new-password" className="w-full text-[11px] p-1.5 rounded-lg border border-slate-205 bg-white" />
                      {approvalError && <p role="alert" className="text-[11px] text-rose-600">{approvalError}</p>}
                      <button type="button" disabled={approving || !mgrEmail.trim() || !mgrPassword}
                        onClick={async () => {
                          setApproving(true); setApprovalError('');
                          try {
                            const r = await api<{ approvalId: string; approvedBy: string; staffId: string }>('POST', '/staff-discount/approve', { email: mgrEmail, password: mgrPassword, staffId: staffBuyerId });
                            setStaffApproval({ approvalId: r.approvalId, approvedBy: r.approvedBy, staffId: r.staffId });
                            setMgrEmail(''); setMgrPassword(''); setOrderError('');
                          } catch (e) { setApprovalError(e instanceof ApiError && e.status === 0 ? 'Approving a staff discount needs a connection to the server.' : (e as Error).message); setMgrPassword(''); }
                          finally { setApproving(false); }
                        }}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">Ask manager to approve</button>
                    </div>
                  ) : <p className="text-[11px] text-emerald-800">Choose the staff member, then a manager approves the discount.</p>}
                </div>
              )}

              {/* Conditional Destination detail forms */}
              {chargeToAccount ? (
                <div className="p-2.5 bg-violet-50 border border-violet-300 rounded-lg space-y-1 animate-fade-in">
                  <label htmlFor="accountPick" className="text-[11px] font-bold text-violet-800 flex items-center gap-1">Customer account</label>
                  <select
                    id="accountPick"
                    value={selectedAccountId}
                    onChange={e => { setSelectedAccountId(e.target.value); setOrderError(''); }}
                    className="w-full text-[11px] p-1 rounded-lg border border-slate-205 bg-white"
                  >
                    <option value="">-- Choose an account --</option>
                    {chargeable.map(a => <option key={a.id} value={a.id}>{a.accountNumber} · {a.name}</option>)}
                  </select>
                  {chargeable.length === 0 && <p className="text-[11px] text-slate-500">No active customer accounts. Ask management to open one.</p>}
                  <label className="text-[11px] font-bold text-slate-650 block pt-1">TABLE OR LOCATION</label>
                  <input type="text" value={tableOrRoom} onChange={e => setTableOrRoom(e.target.value)} className="w-full text-[11px] p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none" placeholder="e.g. Table 18" />
                </div>
              ) : chargeToRoom ? (
                <div className="p-2.5 bg-orange-50 border border-orange-600/35 rounded-lg space-y-1 animate-fade-in">
                  <label className="text-[11px] font-bold text-orange-700 flex items-center gap-1">
                    <Bookmark className="h-2.5 w-2.5" /> Room suite ledger
                  </label>
                  <select
                    value={selectedBookingId}
                    onChange={e => setSelectedBookingId(e.target.value)}
                    className="w-full text-[11px] p-1 rounded-lg border border-slate-205 bg-white"
                  >
                    <option value="">-- Active Check-Ins --</option>
                    {bookings.filter(b => b.status === 'Confirmed').map(b => (
                      <option key={b.id} value={b.id}>{b.guestName} ({b.details})</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="p-2.5 bg-slate-50 border border-slate-150 rounded-lg space-y-1 animate-fade-in">
                  <label className="text-[11px] font-bold text-slate-650">TABLE OR LOCATION</label>
                  <input
                    type="text"
                    value={tableOrRoom}
                    onChange={e => setTableOrRoom(e.target.value)}
                    className="w-full text-[11px] p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none"
                    placeholder="e.g. Table 18, Sunset Garden Lawn"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="cartCustomer" className="text-[11px] font-bold text-slate-505 block">Customer Name (optional)</label>
                <input id="cartCustomer" type="text" maxLength={120} value={customerName} onChange={e => setCustomerName(e.target.value)}
                  placeholder={chargeToAccount ? 'Defaults to the account name' : chargeToRoom ? 'Defaults to the room guest' : 'Printed on the receipt and invoice'}
                  className="w-full text-[11px] p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none" />
              </div>
              {currencyPicker}

              {/* Ticket Pricing calculations */}
              <div className="pt-3 border-t border-slate-205 space-y-1 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Cart Subtotal</span>
                  <span>{formatMoney(staffDiscountOn ? listTotal : cartTotal, till.code)}</span>
                </div>
                {staffDiscountOn && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Staff discount ({STAFF_DISCOUNT_PERCENT}%, approved by {staffApproval!.approvedBy})</span>
                    <span>-{formatMoney(cents(listTotal - cartTotal), till.code)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-500">
                  <span>Resort Levies (0.00%)</span>
                  <span>{formatMoney(0, till.code)}</span>
                </div>
                <div className="flex justify-between text-slate-900 font-bold text-xs pt-1.5 border-t border-dashed border-slate-205">
                  <span>Gross Order Ticket</span>
                  <span className="text-orange-705 font-bold">{formatMoney(cartTotal, till.code)}</span>
                </div>
              </div>

              {!onCredit && (
                <label className="flex items-center justify-between gap-3 text-xs font-bold text-slate-700">
                  Payment
                  <select value={paymentMethod} onChange={e => { setPaymentMethod(e.target.value as 'Cash' | 'Card' | 'Mobile Pay'); setTendered(''); setOrderError(''); }} className="w-48 text-xs p-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer">
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Mobile Pay">Mobile Pay</option>
                  </select>
                </label>
              )}

              {!onCredit && paymentMethod === 'Cash' && (
                <TenderPanel total={cartTotal} currency={till.code} value={tendered} onChange={v => { setTendered(v); setOrderError(''); }} />
              )}

              {/* Submit Buttons */}
              <button
                onClick={handleCheckout}
                disabled={(chargeToRoom && !selectedBookingId) || (chargeToAccount && !selectedAccountId)}
                className={`w-full py-2.5 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  (chargeToRoom && !selectedBookingId) || (chargeToAccount && !selectedAccountId)
                    ? 'bg-slate-350 cursor-not-allowed text-slate-500' 
                    : 'bg-orange-600 hover:bg-orange-700'
                }`}
              >
                {chargeToAccount ? 'Charge to Customer Account' : chargeToRoom ? 'Validate Room Charge' : 'Transmit Ticket Order'}
                <ArrowRight className="h-3.5 w-3.5 text-orange-400" />
              </button>

              {/* Quick retrieval of last ticket if available */}
              {lastOrderPrinted && (
                <div className="pt-2 bg-slate-50 border border-slate-205 rounded-lg p-2 text-center text-[11px] space-y-1">
                  <span className="text-slate-500">Retrieval: {lastOrderPrinted.orderNumber}</span>
                  <div className="flex gap-1.5 justify-center">
                    <button 
                      onClick={() => { setShowPOSReceipt(true); setShowPOSInvoice(false); }} 
                      className="px-1.5 py-0.5 bg-orange-600 hover:bg-orange-700 rounded-lg text-white flex items-center gap-0.5 text-[11px] cursor-pointer"
                    >
                      <ReceiptIcon className="h-2.5 w-2.5 text-emerald-400" /> Receipt
                    </button>
                    <button 
                      onClick={() => { setShowPOSInvoice(true); setShowPOSReceipt(false); }} 
                      className="px-1.5 py-0.5 bg-slate-200 hover:bg-slate-250 text-slate-800 rounded-lg font-bold flex items-center gap-0.5 text-[11px] cursor-pointer"
                    >
                      <FileText className="h-2.5 w-2.5 text-sky-600" /> Invoice
                    </button>
                  </div>
                </div>
              )}

            </div>
          )}

        </div>

      </div>
      </>
      )}

      {/* 🧾 THERMAL POS RECEIPT MODAL */}
      {showPOSReceipt && lastOrderPrinted && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in" role="dialog" aria-modal="true" aria-label="POS receipt">
          <div className="bg-white rounded-xl shadow-2xl p-4 w-full max-w-sm flex flex-col max-h-[92vh]">
            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5"><ReceiptIcon className="h-4 w-4 text-brand-800" /> Receipt preview (80mm)</span>
              <button onClick={() => setShowPOSReceipt(false)} aria-label="Close" className="text-slate-400 hover:text-slate-800 p-1 rounded-full cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto my-3 bg-slate-200 rounded-lg py-3">
              <div className="mx-auto w-[80mm] max-w-full bg-white shadow-md py-1">
                <ThermalReceipt
                  ref={receiptRef}
                  company={company}
                  order={lastOrderPrinted}
                  vatRate={printedVatRate}
                  servedBy={staff.find(s => s.id === lastOrderPrinted.waiterId)?.staffName}
                  staysPaid={accommodationsPaidThisCheckout}
                />
              </div>
            </div>

            <div className="space-y-2">
              <button
                onClick={() => receiptRef.current && printReceipt(receiptRef.current)}
                className="w-full py-2.5 bg-brand-800 hover:bg-brand-900 text-gold-100 rounded-lg text-xs font-bold cursor-pointer"
              >
                Print receipt
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => { setShowPOSInvoice(true); setShowPOSReceipt(false); }}
                  className="py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <FileText className="h-3 w-3" /> View A4 Tax Invoice
                </button>
                <button onClick={() => setShowPOSReceipt(false)} className="py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-[11px] font-bold cursor-pointer">
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 📄 A4 TAX INVOICE PREVIEW */}
      {showPOSInvoice && lastOrderPrinted && printedInvoice && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in" role="dialog" aria-modal="true" aria-label="A4 tax invoice">
          <div className="bg-white rounded-xl shadow-2xl p-4 w-full max-w-2xl flex flex-col max-h-[92vh]">
            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5"><FileText className="h-4 w-4 text-brand-800" /> Tax invoice preview (A4)</span>
              <button onClick={() => setShowPOSInvoice(false)} aria-label="Close" className="text-slate-400 hover:text-slate-800 p-1 rounded-full cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-auto my-3 bg-slate-200 rounded-lg p-3">
              {/* Laid out like the downloaded PDF */}
              <div className="bg-white shadow-md p-6 min-w-[30rem] space-y-4 text-slate-900 text-[11px]">
                <div className="flex justify-between items-start gap-4 pb-3 border-b border-slate-300">
                  <div className="min-w-0">
                    <img src={LOGO_BW} alt="The Crescent Lifestyle logo" className="w-44 mb-2" />
                    <strong className="text-sm block">{company.name}</strong>
                    <CompanyDetails company={company} className="leading-relaxed break-words" />
                  </div>
                  <div className="text-right shrink-0">
                    <h2 className="text-lg font-bold">TAX INVOICE</h2>
                    <span className="block">Invoice No: {printedInvoice.number}</span>
                    <span className="block">Date: {printedInvoice.date}</span>
                    <span className="block">Status: {printedInvoice.status}</span>
                  </div>
                </div>

                <div className="break-words">
                  <strong className="block">Bill to</strong>
                  <span className="text-xs block">{printedInvoice.customer}</span>
                  {printedInvoice.tableOrRoom && <span className="block">Table / room: {printedInvoice.tableOrRoom}</span>}
                  {printedInvoice.vehicleReg && <span className="block">Vehicle reg: {printedInvoice.vehicleReg}</span>}
                </div>

                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300 align-bottom">
                      <th className="py-1.5 text-left">Description</th>
                      <th className="py-1.5 pl-2 text-right">Qty</th>
                      <th className="py-1.5 pl-2 text-right">Unit price ({printedInvoice.currency})</th>
                      {printedVatRate > 0 && <th className="py-1.5 pl-2 text-right">VAT ({printedVatRate}%)</th>}
                      <th className="py-1.5 pl-2 text-right">Amount ({printedInvoice.currency})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printedInvoice.lines.map((item, idx) => (
                      <tr key={idx} className="align-top">
                        <td className="py-1.5">{item.description}{item.notes && <span className="block">[{item.notes}]</span>}</td>
                        <td className="py-1.5 pl-2 text-right">{item.quantity}</td>
                        <td className="py-1.5 pl-2 text-right">{item.unit}</td>
                        {printedVatRate > 0 && <td className="py-1.5 pl-2 text-right">{item.vat}</td>}
                        <td className="py-1.5 pl-2 text-right">{item.amount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="border-t border-slate-300 pt-2 flex justify-end">
                  <div className="w-60 space-y-1 text-xs">
                    {printedInvoice.totals.map(t => (
                      <div key={t.label} className={`flex justify-between gap-3 ${t.bold ? 'font-bold' : ''}`}><span>{t.label}</span><span>{t.value}</span></div>
                    ))}
                  </div>
                </div>

                <p className="text-center pt-2">Thank you for patronizing {company.name}.</p>
              </div>
            </div>

            <div className="space-y-2">
              <button
                onClick={() => buildPosInvoicePdf(lastOrderPrinted, printedVatRate, company).save(`Crescent_${printedInvoice.number.replace(/[^A-Za-z0-9_-]+/g, '_')}.pdf`)}
                className="w-full py-2.5 bg-brand-800 hover:bg-brand-900 text-gold-100 rounded-lg text-xs font-bold cursor-pointer"
              >
                Download PDF
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => { setShowPOSReceipt(true); setShowPOSInvoice(false); }}
                  className="py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ReceiptIcon className="h-3 w-3" /> Back to Thermal Receipt
                </button>
                <button onClick={() => setShowPOSInvoice(false)} className="py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-[11px] font-bold cursor-pointer">
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}


/** Number box for a cart line: type the units, then Enter or leave the box to apply them. */
function QtyInput({ value, label, onCommit, decimal }: { value: number; label: string; onCommit: (n: number) => void; decimal?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft.trim() !== '') { const n = Number(draft); if (Number.isFinite(n)) onCommit(n); }
    setDraft(null);
  };
  return (
    <input
      type="number" inputMode={decimal ? 'decimal' : 'numeric'} min={0} step={decimal ? 0.001 : 1}
      aria-label={label} title={decimal ? 'Type the weight in kg, e.g. 0.35 for 350 g' : 'Type the number of units'}
      value={draft ?? String(value)}
      onFocus={e => e.currentTarget.select()}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(); e.currentTarget.blur(); } if (e.key === 'Escape') setDraft(null); }}
      className={`${decimal ? 'w-16' : 'w-12'} text-xs font-bold text-center border border-slate-200 rounded bg-white py-0.5 focus:outline-none focus:ring-2 focus:ring-orange-300 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
    />
  );
}
