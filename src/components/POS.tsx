import React, { useState, useEffect } from 'react';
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
  Award,
  DollarSign,
  AlertCircle,
  Smartphone,
  CheckCircle2,
  Bookmark,
  Building2,
  QrCode,
  FileText,
  ShieldCheck,
  X,
  Ticket,
  Users,
  Pencil,
  Waves,
  Flame,
  Palmtree
} from 'lucide-react';
import ViewToggle, { useViewMode } from './ViewToggle';
import { POSItem, POSOrder, GuestBooking, OperationalRole, StaffSchedule, InventoryItem } from '../types';
import { uid } from '../utils';
import { convertCurrency, INITIAL_POS_ITEMS, isStockTracked } from '../data';

interface POSProps {
  posItems: POSItem[];
  inventory: InventoryItem[];
  orders: POSOrder[];
  bookings: GuestBooking[];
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
}

// Entrance tickets live in the shared menu (department 'Entrance') so they can be edited like any item
type EntranceTicket = { key: string; item: POSItem; label: string; hint: string; custom?: boolean };
const ENTRANCE_HINTS: Record<string, string> = {
  'ENT-ADULT': '18 years and above',
  'ENT-CHILD': 'Ages 9 to 17',
  'ENT-UNDER9': 'Under 9 years',
};

const ITEM_CATEGORIES: POSItem['category'][] = ['Appetizer', 'Main Course', 'Beverage', 'Pastry', 'Butchery Meat', 'Conferencing Pack', 'Service Package'];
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

export default function POS({ 
  posItems, 
  inventory,
  orders, 
  bookings, 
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
  onPayBookingAccommodation
}: POSProps) {
  const [viewMode, setViewMode] = useViewMode('crescent_view_pos');
  // Department Tab Filter (Extended to include Accommodation POS terminal)
  const [selectedDept, setSelectedDept] = useState<'Restaurant' | 'Cafe' | 'Butchery' | 'Conferencing' | 'Accommodation' | 'Entrance' | 'Pool' | 'Boma' | 'Mini Island'>('Restaurant');
  
  // Entrance terminal state
  const [entranceCounts, setEntranceCounts] = useState<Record<string, number>>({});
  const [entrancePayment, setEntrancePayment] = useState<'Cash' | 'Card' | 'Mobile Pay'>('Cash');
  const [entranceVisitor, setEntranceVisitor] = useState('');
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
      tableOrRoom: entranceVisitor.trim() ? `Entrance Gate - ${entranceVisitor.trim()}` : 'Entrance Gate',
      totalPriceUSD: entranceTotal,
      waiterId: effectiveWaiter,
      timestamp: new Date().toISOString()
    };
    const entranceError = onAddOrder(newOrder);
    if (entranceError) { setOrderError(entranceError); return; }
    setOrderError('');
    onAddMessage(isOffline
      ? `Offline entrance ticket ${orderNumber} cached locally (${entranceVisitors} visitors, $${entranceTotal.toFixed(2)} via ${entrancePayment}).`
      : `Entrance ticket ${orderNumber}: ${entranceVisitors} visitors, $${entranceTotal.toFixed(2)} via ${entrancePayment}, fiscalized.`);
    setLastOrderPrinted(newOrder);
    setAccommodationsPaidThisCheckout([]);
    setShowPOSReceipt(true);
    setEntranceCounts({});
    setEntranceVisitor('');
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
    setNewItemPrice(item.priceUSD.toFixed(2));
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
  const needsStock = !editingItemId && selectedDept !== 'Entrance' && selectedDept !== 'Accommodation';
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
        setCart(prev => prev.map(c => (c.posItem.id === updated.id ? { ...c, posItem: updated } : c)));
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
  
  // Chosen billing option
  const [tableOrRoom, setTableOrRoom] = useState('Table 1');
  const [chargeToRoom, setChargeToRoom] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [selectedWaiter, setSelectedWaiter] = useState('S005'); // Dev default

  // Fiscal receipt and invoice modals
  const [lastOrderPrinted, setLastOrderPrinted] = useState<POSOrder | null>(null);
  const [accommodationsPaidThisCheckout, setAccommodationsPaidThisCheckout] = useState<{bookingId: string, guestName: string, room: string, amount: number}[]>([]);
  const [showPOSReceipt, setShowPOSReceipt] = useState(false);
  const [showPOSInvoice, setShowPOSInvoice] = useState(false);

  // Generate unique virtual fiscal signatures
  const generateFiscalCode = (pref: string, seed: string) => {
    let hash = 0;
    const str = `${pref}-${seed}-${new Date().toISOString().slice(0, 10)}`;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    const hex = Math.abs(hash).toString(16).toUpperCase().padStart(8, '0');
    return `${pref}-${hex}-${Math.floor(100 + Math.random() * 900)}`;
  };

  // Live search & filters
  // Menu terminals: search + category. Accommodation terminal: search + department, facility/suite, status (same as the Dashboard roster).
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stayDeptFilter, setStayDeptFilter] = useState('All');
  const [stayFacilityFilter, setStayFacilityFilter] = useState('All');
  const [stayStatusFilter, setStayStatusFilter] = useState('All');
  useEffect(() => { setCategoryFilter('All'); }, [selectedDept]);

  const q = searchTerm.trim().toLowerCase();
  const deptItems = posItems.filter(item => item.department === selectedDept);
  const categoryOptions = Array.from(new Set(deptItems.map(i => i.category))).sort();

  // Active items based on department, category and search term
  const displayedItems = deptItems.filter(item =>
    (categoryFilter === 'All' || item.category === categoryFilter) &&
    (!q || item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q))
  );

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

  const availableWaiters = staff.filter(s => s.department.includes('Kitchen') || s.department.includes('Cafe') || s.department.includes('Butchery') || s.department.includes('Reception'));
  const effectiveWaiter = availableWaiters.some(s => s.id === selectedWaiter) ? selectedWaiter : availableWaiters[0]?.id || 'Unassigned';

  // Cart operations
  const addToCart = (item: POSItem) => {
    const info = stockOf(item);
    if (info.tracked) {
      if (!info.linked) { setOrderError(`"${item.name}" is not in inventory, so it cannot be sold.`); return; }
      if (qtyInCart(item.id) + 1 > info.stock) {
        setOrderError(`Only ${info.stock} ${info.unit} of "${item.name}" in stock.`);
        return;
      }
    }
    setOrderError('');
    const existing = cart.find(c => c.posItem.id === item.id);
    if (existing) {
      setCart(cart.map(c => c.posItem.id === item.id ? { ...c, quantity: c.quantity + 1 } : c));
    } else {
      setCart([...cart, { posItem: item, quantity: 1, notes: '' }]);
    }
  };

  const updateQuantity = (itemId: string, amount: number) => {
    setCart(cart.map(c => {
      if (c.posItem.id === itemId) {
        const newQty = c.quantity + amount;
        return newQty > 0 ? { ...c, quantity: newQty } : null;
      }
      return c;
    }).filter((c): c is { posItem: POSItem; quantity: number; notes: string } => c !== null));
  };

  const updateNotes = (itemId: string, notes: string) => {
    setCart(cart.map(c => c.posItem.id === itemId ? { ...c, notes } : c));
  };

  const clearCart = () => { setCart([]); setOrderError(''); closeAddItem(); closeEditStay(); };

  // Calculate cart totals
  const cartSubtotalUSD = cart.reduce((sum, item) => sum + (item.posItem.priceUSD * item.quantity), 0);

  // Submit Order
  const handleCheckout = () => {
    if (cart.length === 0) return;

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
          onPayBookingAccommodation(bookingId, amountPaid, 'Card', 'USD');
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
      items: cart,
      status: ['Butchery', 'Pool', 'Mini Island'].includes(selectedDept) ? 'Completed' : 'Pending', // Meat cuts, pool and island services complete immediately; dining goes to chef cooking
      tableOrRoom: tableIdentifier,
      totalPriceUSD: cartSubtotalUSD,
      guestBookingId: chargeToRoom ? selectedBookingId : undefined,
      waiterId: effectiveWaiter,
      timestamp: new Date().toISOString()
    };

    const orderRejected = onAddOrder(newOrder);
    if (orderRejected) { setOrderError(orderRejected); return; }
    setOrderError('');

    // Dynamic warning alert for offline mode queue
    if (isOffline) {
      onAddMessage(`Offline order ticket ${orderNumber} cached locally. Synced to system cloud ledger automatically upon restoration!`);
    } else {
      onAddMessage(`Dining/Accommodation ticket ${orderNumber} submitted to Crescent Service Hub and fiscalized.`);
    }

    // Set records for receipt modal triggers
    setLastOrderPrinted(newOrder);
    setAccommodationsPaidThisCheckout(accumPaidList);
    setShowPOSReceipt(true);

    // Reset Cart and parameters
    setCart([]);
    setTableOrRoom('Table 1');
    setChargeToRoom(false);
    setSelectedBookingId('');
  };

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
              <ChefHat className="h-3.5 w-3.5 text-amber-550" /> Dining Room
            </span>
          </div>
          <span className="text-[11px] px-1 py-0.5 bg-slate-100 rounded-lg text-slate-600 font-bold">ONLINE</span>
        </button>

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
              <Coffee className="h-3.5 w-3.5 text-amber-500" /> Espresso Bar
            </span>
          </div>
          <span className="text-[11px] px-1 py-0.5 bg-slate-100 rounded-lg text-slate-600 font-bold">ONLINE</span>
        </button>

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
              <Beef className="h-3.5 w-3.5 text-red-500" /> The Butchery
            </span>
          </div>
          <span className="text-[11px] px-1 py-0.5 bg-slate-100 rounded-lg text-slate-600 font-bold">ONLINE</span>
        </button>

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
              <Award className="h-3.5 w-3.5 text-orange-500" /> Conferences
            </span>
          </div>
          <span className="text-[11px] px-1 py-0.5 bg-slate-100 rounded-lg text-slate-600 font-bold">ONLINE</span>
        </button>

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
          <span className="text-[11px] px-1 py-0.5 bg-slate-100 rounded-lg text-slate-600 font-bold">POS DESK</span>
        </button>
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
          <span className="text-[11px] px-1 py-0.5 bg-slate-100 rounded-lg text-slate-600 font-bold">ONLINE</span>
        </button>

        {([
          { dept: 'Pool', no: '07', label: 'Pool', icon: <Waves className="h-3.5 w-3.5 text-sky-500" /> },
          { dept: 'Boma', no: '08', label: 'Boma', icon: <Flame className="h-3.5 w-3.5 text-red-500" /> },
          { dept: 'Mini Island', no: '09', label: 'Mini Island', icon: <Palmtree className="h-3.5 w-3.5 text-emerald-500" /> },
        ] as const).map(t => (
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
            <span className="text-[11px] px-1 py-0.5 bg-slate-100 rounded-lg text-slate-600 font-bold">ONLINE</span>
          </button>
        ))}
      </div>

      {selectedDept === 'Entrance' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          <div className="lg:col-span-7 space-y-2">
            <div className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-205">
              <span className="text-xs text-slate-500 px-1">{entranceTickets.length} ticket types</span>
              <div className="flex items-center gap-2">
                {restorableCount('Entrance') > 0 && (
                  <button
                    onClick={() => onRestoreDefaultItems('Entrance')}
                    className="text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-205 px-2.5 py-1 rounded-lg cursor-pointer"
                  >
                    Restore deleted ({restorableCount('Entrance')})
                  </button>
                )}
                <button
                  onClick={() => (showAddItem ? closeAddItem() : openAddItem())}
                  className="text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Custom Ticket
                </button>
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
                <button onClick={() => setEntranceCounts({})} className="text-xs text-red-650 hover:text-red-700 font-bold flex items-center gap-0.5 cursor-pointer">
                  <Trash2 className="h-3 w-3" /> Clear
                </button>
              )}
            </div>

            <div className="space-y-1 text-xs">
              {entranceTickets.map(t => (
                <div key={t.key} className="flex justify-between text-slate-600">
                  <span>{countOf(t.key)} x {t.label}</span>
                  <span>${(t.item.priceUSD * countOf(t.key)).toFixed(2)}</span>
                </div>
              ))}
              <div className="flex justify-between text-slate-500 pt-1 border-t border-slate-100">
                <span>Total visitors</span>
                <span>{entranceVisitors}</span>
              </div>
              <div className="flex justify-between text-slate-900 font-bold pt-1.5 border-t border-dashed border-slate-205">
                <span>Total Due</span>
                <span className="text-orange-705">${entranceTotal.toFixed(2)}</span>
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
              <label className="text-[11px] font-bold text-slate-505 block">Visitor / Group Name (optional)</label>
              <input type="text" value={entranceVisitor} onChange={e => setEntranceVisitor(e.target.value)} placeholder="e.g. Kamau family" className="w-full text-[11px] p-1.5 rounded-lg border border-slate-205 bg-white focus:outline-none" />
            </div>

            <button
              onClick={handleEntranceCheckout}
              disabled={entranceVisitors === 0}
              className={`w-full py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                entranceVisitors === 0 ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-orange-600 hover:bg-orange-700 text-white cursor-pointer'
              }`}
            >
              {entranceTotal === 0 && entranceVisitors > 0 ? 'Issue Free Entry Pass' : `Charge $${entranceTotal.toFixed(2)} & Issue Ticket`}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            {lastOrderPrinted?.department === 'Entrance' && (
              <div className="bg-slate-50 border border-slate-205 rounded-lg p-2 text-center text-[11px] space-y-1">
                <span className="text-slate-500">Retrieval: {lastOrderPrinted.orderNumber}</span>
                <div className="flex gap-1.5 justify-center">
                  <button onClick={() => { setShowPOSReceipt(true); setShowPOSInvoice(false); }} className="px-1.5 py-0.5 bg-orange-600 hover:bg-orange-700 rounded-lg text-white flex items-center gap-0.5 text-[11px] cursor-pointer">
                    <QrCode className="h-2.5 w-2.5 text-emerald-400" /> Receipt
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
      <>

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
                {!isAccommodation && restorableCount(selectedDept) > 0 && (
                  <button
                    onClick={() => onRestoreDefaultItems(selectedDept as POSItem['department'])}
                    className="text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-205 px-2.5 py-1 rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    Restore deleted ({restorableCount(selectedDept)})
                  </button>
                )}
                {!isAccommodation && <ViewToggle mode={viewMode} onChange={setViewMode} />}
                {!isAccommodation && (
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
                  {ITEM_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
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
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{item.category}{item.custom ? ' · Custom' : ''}</td>
                        <td className={`px-3 py-2 font-bold whitespace-nowrap ${soldOut ? 'text-red-600' : stk.low ? 'text-amber-600' : 'text-emerald-700'}`}>
                          {!stk.tracked ? '-' : !stk.linked ? 'Not in inventory' : stk.stock <= 0 ? 'Out of stock' : `${stk.stock} ${stk.unit}${stk.low ? ' (low)' : ''}`}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-slate-900">${item.priceUSD.toFixed(2)}</td>
                        <td className="px-3 py-2 text-right">
                          {inCartCount > 0 && <span className="text-[11px] bg-orange-600 text-white font-bold px-1.5 py-0.5 rounded-full">{inCartCount}</span>}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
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
                          {item.category}{item.custom ? ' · Custom' : ''}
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
                        <span className="text-[11px] text-slate-450">${item.posItem.priceUSD.toFixed(2)} each</span>
                      </div>
                      
                      {/* Quantity tools */}
                      <div className="flex items-center gap-1.5 bg-white border border-slate-205 p-0.5 rounded-lg">
                        <button onClick={() => updateQuantity(item.posItem.id, -1)} className="p-0.5 rounded-lg text-slate-505 hover:bg-slate-105 cursor-pointer">
                          <Minus className="h-2.5 w-2.5" />
                        </button>
                        <span className="text-xs font-bold px-1 min-w-[12px] text-center">{item.quantity}</span>
                        <button onClick={() => addToCart(item.posItem)} className="p-0.5 rounded-lg text-slate-505 hover:bg-slate-105 cursor-pointer">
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
                      onChange={e => setChargeToRoom(e.target.checked)}
                      className="rounded border-slate-300 text-orange-600"
                    />
                    <label htmlFor="roomCharge" className="text-xs text-slate-705 font-bold cursor-pointer">To Room?</label>
                  </div>
                </div>
              </div>

              {/* Conditional Destination detail forms */}
              {chargeToRoom ? (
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

              {/* Ticket Pricing calculations */}
              <div className="pt-3 border-t border-slate-205 space-y-1 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Cart Subtotal</span>
                  <span>${cartSubtotalUSD.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Resort Levies (0.00%)</span>
                  <span>$0.00</span>
                </div>
                <div className="flex justify-between text-slate-900 font-bold text-xs pt-1.5 border-t border-dashed border-slate-205">
                  <span>Gross Order Ticket</span>
                  <span className="text-orange-705 font-bold">${cartSubtotalUSD.toFixed(2)}</span>
                </div>
              </div>

              {/* Submit Buttons */}
              <button
                onClick={handleCheckout}
                disabled={chargeToRoom && !selectedBookingId}
                className={`w-full py-2.5 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  chargeToRoom && !selectedBookingId 
                    ? 'bg-slate-350 cursor-not-allowed text-slate-500' 
                    : 'bg-orange-600 hover:bg-orange-700'
                }`}
              >
                {chargeToRoom ? 'Validate Room Charge' : 'Transmit Ticket Order'}
                <ArrowRight className="h-3.5 w-3.5 text-orange-400" />
              </button>

              {/* Quick retrieval of last fiscal ticket if available */}
              {lastOrderPrinted && (
                <div className="pt-2 bg-slate-50 border border-slate-205 rounded-lg p-2 text-center text-[11px] space-y-1">
                  <span className="text-slate-500">Retrieval: {lastOrderPrinted.orderNumber}</span>
                  <div className="flex gap-1.5 justify-center">
                    <button 
                      onClick={() => { setShowPOSReceipt(true); setShowPOSInvoice(false); }} 
                      className="px-1.5 py-0.5 bg-orange-600 hover:bg-orange-700 rounded-lg text-white flex items-center gap-0.5 text-[11px] cursor-pointer"
                    >
                      <QrCode className="h-2.5 w-2.5 text-emerald-400" /> Receipt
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

      {/* 🧾 THERMAL POS FISCAL RECEIPT MODAL */}
      {showPOSReceipt && lastOrderPrinted && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-orange-600 text-white rounded-lg shadow-2xl border border-slate-750 p-5 w-full max-w-sm flex flex-col justify-between max-h-[90vh]">
            <div className="flex justify-between items-center pb-2 border-b border-slate-800">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span className="text-xs font-bold text-orange-400">POS FISCALIZED RECEIPT</span>
              </div>
              <button 
                onClick={() => setShowPOSReceipt(false)}
                className="text-slate-400 hover:text-white p-1 rounded-full cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Receipt Body */}
            <div className="flex-1 overflow-y-auto my-3 pr-1 bg-white text-slate-900 p-4 rounded-lg text-[11px] shadow-inner space-y-4">
              
              {/* Header */}
              <div className="text-center space-y-1 pb-2 border-b border-dashed border-slate-300">
                <h3 className="font-bold text-sm text-slate-955">CRESCENT RESORT</h3>
                <p className="text-[11px] text-slate-500 leading-tight">Crescent Suite & Spa Luxury Atoll Drive<br />Tax PIN: P05118402T | VAT Reg: v-99042</p>
                <p className="text-[11px] font-bold text-slate-800 bg-slate-100 rounded-lg py-0.5 mt-1">E.T.R. OFFICIAL CASH CASH RECEIPT</p>
              </div>

              {/* Meta */}
              <div className="space-y-0.5 text-slate-600">
                <div className="flex justify-between">
                  <span>DATE: {new Date(lastOrderPrinted.timestamp).toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>RECEIPT NO: {lastOrderPrinted.orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>TERMINAL ID: {({ Restaurant: 'T-01_DINING_POS', Cafe: 'T-02_CAFE_POS', Butchery: 'T-03_BUTCHERY_POS', Conferencing: 'T-04_CONF_POS', Entrance: 'T-06_ENTRANCE_POS', Pool: 'T-07_POOL_POS', Boma: 'T-08_BOMA_POS', 'Mini Island': 'T-09_ISLAND_POS' } as Record<string, string>)[lastOrderPrinted.department] || 'T-05_ACCOM_POS'}</span>
                </div>
                <div className="flex justify-between">
                  <span>CASHIER ID: OPERATOR_{lastOrderPrinted.waiterId || 'SYSTEM'}</span>
                </div>
                <div className="flex justify-between">
                  <span>BILL ROUTE: <span className="font-bold text-slate-800 bg-slate-100 px-1 rounded-lg">{lastOrderPrinted.tableOrRoom}</span></span>
                </div>
                {accommodationsPaidThisCheckout.length > 0 && (
                  <div className="bg-emerald-50 text-emerald-800 p-1 rounded-lg border border-emerald-200 mt-1">
                    <span className="font-bold block">FOLIO RESIDENT ACCOMMODATION DETECTED:</span>
                    {accommodationsPaidThisCheckout.map(x => (
                      <span key={x.bookingId} className="block text-[11px]">• {x.guestName} (Room {x.room}) paid ${x.amount.toFixed(2)}</span>
                    ))}
                  </div>
                )}
              </div>

              {/* Items Table */}
              <div className="space-y-1.5 pt-3 border-t border-dashed border-slate-300">
                <div className="flex justify-between font-bold text-slate-800">
                  <span className="w-1/2">ITEM DESCRIPTION</span>
                  <span className="w-1/6 text-center">QTY</span>
                  <span className="w-1/3 text-right">TOTAL (USD)</span>
                </div>
                
                {lastOrderPrinted.items.map((itm, idx) => (
                  <div key={idx} className="flex justify-between text-slate-700 leading-tight">
                    <span className="w-1/2 break-words">{itm.posItem.name}</span>
                    <span className="w-1/6 text-center">{itm.quantity}</span>
                    <span className="w-1/3 text-right font-bold">${(itm.posItem.priceUSD * itm.quantity).toFixed(2)}</span>
                  </div>
                ))}
              </div>

              {/* Totals & Tax */}
              <div className="pt-3 border-t border-dashed border-slate-300 space-y-1">
                <div className="flex justify-between text-slate-705">
                  <span>SUBTOTAL</span>
                  <span>${lastOrderPrinted.totalPriceUSD.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-605">
                  <span>VAT (16.00% VAT INC)</span>
                  <span>${(lastOrderPrinted.totalPriceUSD * 0.13793).toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-950 text-xs border-t border-slate-300 pt-1">
                  <span>TOTAL CASH USD</span>
                  <span>${lastOrderPrinted.totalPriceUSD.toFixed(2)}</span>
                </div>
              </div>

              {/* ETR Stamp & QR */}
              <div className="pt-3 border-t border-dashed border-slate-300 flex flex-col items-center space-y-2">
                <div className="bg-slate-100 p-1.5 rounded-lg flex items-center justify-center border border-slate-250">
                  {/* Visual QR simulation */}
                  <div className="grid grid-cols-5 gap-0.5">
                    {[...Array(25)].map((_, i) => (
                      <div 
                        key={i} 
                        className={`h-1.5 w-1.5 ${(i % 3 === 0 || i % 7 === 1 || i === 0 || i === 4 || i === 20 || i === 24) ? 'bg-orange-600' : 'bg-transparent'}`} 
                      />
                    ))}
                  </div>
                </div>
                <div className="text-[7.5px] text-center space-y-0.5 text-slate-500">
                  <span className="block font-bold">KRA FISCAL ESD Approved SIGNATURE</span>
                  <span className="block tracking-tight text-slate-800">{generateFiscalCode("KRA-ESD", lastOrderPrinted.id)}</span>
                  <span className="block font-bold mt-1 text-slate-850">*** THANK YOU FOR VISITING CRESCENT ***</span>
                </div>
              </div>

            </div>

            {/* Modal Controls */}
            <div className="space-y-2 mt-2 pt-2 border-t border-slate-800">
              <button 
                onClick={() => { setShowPOSInvoice(true); setShowPOSReceipt(false); }}
                className="w-full py-1.5 bg-slate-800 hover:bg-slate-750 text-[11px] font-bold text-sky-400 border border-sky-900 rounded-lg flex items-center justify-center gap-1 cursor-pointer"
              >
                <FileText className="h-3 w-3" /> Upgrade to Full A4 Fiscal Invoice
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button 
                  onClick={() => window.print()}
                  className="py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                >
                  PRINT COLD TICKET
                </button>
                <button 
                  onClick={() => setShowPOSReceipt(false)}
                  className="py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] font-bold cursor-pointer"
                >
                  CLOSE REGISTER
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 📄 A4 ELEVATED GENERAL BUSINESS INVOICE OVERLAY */}
      {showPOSInvoice && lastOrderPrinted && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-lg shadow-2xl border border-slate-300 p-6 w-full max-w-2xl flex flex-col justify-between max-h-[92vh]">
            <div className="flex justify-between items-center pb-2 border-b border-slate-205">
              <div className="flex items-center gap-1.5 text-slate-900">
                <FileText className="h-4 w-4 text-sky-600" />
                <span className="text-xs font-bold text-slate-500">KRA FISCAL APPROVED BUSINESS INVOICE</span>
              </div>
              <button 
                onClick={() => setShowPOSInvoice(false)}
                className="text-slate-400 hover:text-slate-800 p-1 rounded-full cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Full-width elegant layout resembling standard tax invoice */}
            <div className="flex-1 overflow-y-auto my-3 pr-2 space-y-4 text-slate-800 p-4 rounded-xl border border-slate-200/70 shadow-sm">
              <div className="flex justify-between items-start">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-lg">
                    Tax Invoice Document
                  </span>
                  <h2 className="text-[17px] font-serif font-bold text-slate-900">Crescent Luxury Resort</h2>
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    Plot 448 Luxury Coastal Atoll Drive<br />
                    Phone: (+254) 711 002 021 | Billing: accounts@crescentresort.com<br />
                    KRA PIN: P05118402T | VAT Reg: 052441-X
                  </p>
                </div>
                
                {/* Visual Official Stamp */}
                <div className="border-2 border-emerald-650 text-emerald-800 p-1.5 rounded-lg text-[11px] tracking-tighter text-center rotate-3 shrink-0 font-bold bg-emerald-50">
                  <span className="block border-b border-dashed border-emerald-300 pb-0.5">APPROVED FISCAL DEVICE</span>
                  <span className="block text-[7px] text-slate-600 mt-0.5 font-bold">DEVICE ID: ETR-V5000-8840</span>
                </div>
              </div>

              {/* Invoice Specific Metadata Grid */}
              <div className="grid grid-cols-2 gap-4 border-t border-b border-slate-205 py-3 text-xs bg-slate-50 p-2.5 rounded-lg">
                <div className="space-y-0.5">
                  <span className="text-[11px] text-slate-400 block">BILL TO CUSTOMER</span>
                  <span className="font-bold block text-slate-900">
                    {accommodationsPaidThisCheckout.length > 0 
                      ? accommodationsPaidThisCheckout.map(x => x.guestName).join(', ')
                      : `Walk-In Resident Customer (${lastOrderPrinted.tableOrRoom})`
                    }
                  </span>
                  <span className="block text-slate-505">Room Route Assigned: {lastOrderPrinted.tableOrRoom}</span>
                </div>

                <div className="space-y-0.5 text-right flex flex-col items-end">
                  <span className="text-[11px] text-slate-400 block">DOCUMENT METADATA</span>
                  <span className="font-bold text-slate-900">INVOICE NO: {lastOrderPrinted.orderNumber.replace('ORD-', 'INV-')}</span>
                  <span>Date Declared: {new Date(lastOrderPrinted.timestamp).toLocaleString()}</span>
                  <span className="text-[11px] bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded-lg font-bold mt-1">
                    STATUS: PAID IN FULL
                  </span>
                </div>
              </div>

              {/* Invoice Itemized table lines */}
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-350 text-slate-500 text-[11px]">
                    <th className="py-1.5">Line Description</th>
                    <th className="py-1.5 text-center">Unit Price (USD)</th>
                    <th className="py-1.5 text-center">Quantity</th>
                    <th className="py-1.5 text-right">Tax Class (16%)</th>
                    <th className="py-1.5 text-right">Total USD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lastOrderPrinted.items.map((itm, idx) => (
                    <tr key={idx} className="text-slate-805">
                      <td className="py-2.5 font-bold">{itm.posItem.name} {itm.notes && <span className="block text-[11px] text-slate-400 italic">[{itm.notes}]</span>}</td>
                      <td className="py-2.5 text-center">${itm.posItem.priceUSD.toFixed(2)}</td>
                      <td className="py-2.5 text-center">{itm.quantity}</td>
                      <td className="py-2.5 text-right">${(itm.posItem.priceUSD * itm.quantity * 0.13793).toFixed(2)}</td>
                      <td className="py-2.5 text-right font-bold">${(itm.posItem.priceUSD * itm.quantity).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Tax Breakouts & Totals summary block */}
              <div className="flex justify-end pt-2">
                <div className="w-64 space-y-1 text-xs text-slate-650">
                  <div className="flex justify-between">
                    <span>Taxable Base Subtotal:</span>
                    <span>${(lastOrderPrinted.totalPriceUSD * 0.86207).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>VAT Standard (16.00%):</span>
                    <span>${(lastOrderPrinted.totalPriceUSD * 0.13793).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-300 pt-1 font-bold text-slate-900 text-[11px]">
                    <span>Grand Settled Invoice Total:</span>
                    <span>${lastOrderPrinted.totalPriceUSD.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Legal Note footer */}
              <div className="pt-2 border-t border-slate-205 grid grid-cols-2 gap-4 text-[7px] text-slate-450 bg-slate-50/50 p-2 rounded-lg">
                <div>
                  <span className="block font-bold">VIRTUAL FISCAL STAMP INTEGRATOR:</span>
                  <span className="block">GENUINE DIGITAL INTACT DEPUTY REGISTER</span>
                  <span className="block font-bold text-slate-800">ETR SHA SIGNATURE: {generateFiscalCode("KRA-SIGN", lastOrderPrinted.id)}</span>
                </div>
                <div className="text-right flex flex-col justify-end">
                  <span className="block">Thank you for patronizing Crescent Resort.</span>
                  <span className="block font-bold text-slate-700">Accountability Desk Copy Verified</span>
                </div>
              </div>
            </div>

            {/* Modal Controls */}
            <div className="space-y-2 mt-2 pt-2 border-t border-slate-205">
              <button 
                onClick={() => { setShowPOSReceipt(true); setShowPOSInvoice(false); }}
                className="w-full py-1.5 bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 border border-slate-300 rounded-lg flex items-center justify-center gap-1 cursor-pointer"
              >
                <X className="h-3 w-3" /> Convert Back to ETR Thermal Receipt view
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button 
                  onClick={() => window.print()}
                  className="py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                >
                  DOWNLOAD AS PDF
                </button>
                <button 
                  onClick={() => setShowPOSInvoice(false)}
                  className="py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] font-bold cursor-pointer"
                >
                  CLOSE REGISTER
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
