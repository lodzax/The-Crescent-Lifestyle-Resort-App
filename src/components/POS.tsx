import React, { useState } from 'react';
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
  X
} from 'lucide-react';
import { POSItem, POSOrder, GuestBooking, OperationalRole, StaffSchedule } from '../types';
import { convertCurrency } from '../data';

interface POSProps {
  posItems: POSItem[];
  orders: POSOrder[];
  bookings: GuestBooking[];
  staff: StaffSchedule[];
  role: OperationalRole;
  isOffline: boolean;
  onAddOrder: (order: POSOrder) => void;
  onAddMessage: (msg: string) => void;
  onPayBookingAccommodation?: (bookingId: string, amount: number, paymentMethod: string, currency: string) => void;
}

export default function POS({ 
  posItems, 
  orders, 
  bookings, 
  staff,
  role, 
  isOffline,
  onAddOrder,
  onAddMessage,
  onPayBookingAccommodation
}: POSProps) {
  // Department Tab Filter (Extended to include Accommodation POS terminal)
  const [selectedDept, setSelectedDept] = useState<'Restaurant' | 'Cafe' | 'Butchery' | 'Conferencing' | 'Accommodation'>('Restaurant');
  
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

  // Active items based on department and search term
  const displayedItems = posItems.filter(item => {
    const matchesDept = item.department === selectedDept;
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesDept && matchesSearch;
  });

  const availableWaiters = staff.filter(s => s.department.includes('Kitchen') || s.department.includes('Cafe') || s.department.includes('Butchery') || s.department.includes('Reception'));

  // Cart operations
  const addToCart = (item: POSItem) => {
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

  const clearCart = () => setCart([]);

  // Calculate cart totals
  const cartSubtotalUSD = cart.reduce((sum, item) => sum + (item.posItem.priceUSD * item.quantity), 0);

  // Submit Order
  const handleCheckout = () => {
    if (cart.length === 0) return;

    const orderNumber = `ORD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const tableIdentifier = chargeToRoom && selectedBookingId 
      ? `Room ${bookings.find(b => b.id === selectedBookingId)?.details || 'N/A'}` 
      : tableOrRoom;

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
      id: `O-${Math.floor(1000 + Math.random() * 9000)}`,
      orderNumber,
      department: selectedDept === 'Accommodation' ? 'Conferencing' : selectedDept,
      items: cart,
      status: selectedDept === 'Butchery' ? 'Completed' : 'Pending', // Meat cuts completed immediately, dining goes to chef cooking
      tableOrRoom: tableIdentifier,
      totalPriceUSD: cartSubtotalUSD,
      guestBookingId: chargeToRoom ? selectedBookingId : undefined,
      waiterId: selectedWaiter,
      timestamp: new Date().toISOString()
    };

    onAddOrder(newOrder);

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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-1.5 border-b border-slate-205">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900">Point-of-Sale Terminals</h2>
          <p className="text-[10px] text-slate-505 font-mono">Synchronized divisional menu items & legacy guest suite charge routes</p>
        </div>

        {/* Sync Offline status panel */}
        {isOffline && (
          <div className="flex items-center gap-1.5 bg-rose-50 text-rose-800 text-[9px] px-2 py-1 rounded border border-rose-150 font-mono font-bold animate-pulse">
            <Smartphone className="h-3 w-3" />
            STAFF COMPANION OFFLINE CORE
          </div>
        )}
      </div>

      {/* POS Department Selector Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
        <button
          onClick={() => { setSelectedDept('Restaurant'); clearCart(); }}
          className={`p-2.5 rounded border text-left flex justify-between items-center transition-all cursor-pointer ${
            selectedDept === 'Restaurant' 
              ? 'bg-slate-900 text-white border-slate-950 shadow-xs' 
              : 'bg-white text-slate-705 border-slate-205 hover:border-slate-350'
          }`}
        >
          <div className="space-y-0.5">
            <span className="text-[9px] font-mono opacity-80 block uppercase font-bold text-slate-455">Terminal 01</span>
            <span className="font-bold text-xs tracking-tight flex items-center gap-1">
              <ChefHat className="h-3.5 w-3.5 text-amber-550" /> Dining Room
            </span>
          </div>
          <span className="text-[8px] font-mono px-1 py-0.5 bg-slate-100 rounded text-slate-600 font-bold">ONLINE</span>
        </button>

        <button
          onClick={() => { setSelectedDept('Cafe'); clearCart(); }}
          className={`p-2.5 rounded border text-left flex justify-between items-center transition-all cursor-pointer ${
            selectedDept === 'Cafe' 
              ? 'bg-slate-900 text-white border-slate-950 shadow-xs' 
              : 'bg-white text-slate-705 border-slate-205 hover:border-slate-350'
          }`}
        >
          <div className="space-y-0.5">
            <span className="text-[9px] font-mono opacity-80 block uppercase font-bold text-slate-455">Terminal 02</span>
            <span className="font-bold text-xs tracking-tight flex items-center gap-1">
              <Coffee className="h-3.5 w-3.5 text-amber-500" /> Espresso Bar
            </span>
          </div>
          <span className="text-[8px] font-mono px-1 py-0.5 bg-slate-100 rounded text-slate-600 font-bold">ONLINE</span>
        </button>

        <button
          onClick={() => { setSelectedDept('Butchery'); clearCart(); }}
          className={`p-2.5 rounded border text-left flex justify-between items-center transition-all cursor-pointer ${
            selectedDept === 'Butchery' 
              ? 'bg-slate-900 text-white border-slate-950 shadow-xs' 
              : 'bg-white text-slate-705 border-slate-205 hover:border-slate-350'
          }`}
        >
          <div className="space-y-0.5">
            <span className="text-[9px] font-mono opacity-80 block uppercase font-bold text-slate-455">Terminal 03</span>
            <span className="font-bold text-xs tracking-tight flex items-center gap-1">
              <Beef className="h-3.5 w-3.5 text-red-500" /> The Butchery
            </span>
          </div>
          <span className="text-[8px] font-mono px-1 py-0.5 bg-slate-100 rounded text-slate-600 font-bold">ONLINE</span>
        </button>

        <button
          onClick={() => { setSelectedDept('Conferencing'); clearCart(); }}
          className={`p-2.5 rounded border text-left flex justify-between items-center transition-all cursor-pointer ${
            selectedDept === 'Conferencing' 
              ? 'bg-slate-900 text-white border-slate-950 shadow-xs' 
              : 'bg-white text-slate-705 border-slate-205 hover:border-slate-350'
          }`}
        >
          <div className="space-y-0.5">
            <span className="text-[9px] font-mono opacity-80 block uppercase font-bold text-slate-455">Terminal 04</span>
            <span className="font-bold text-xs tracking-tight flex items-center gap-1">
              <Award className="h-3.5 w-3.5 text-indigo-500" /> Conferences
            </span>
          </div>
          <span className="text-[8px] font-mono px-1 py-0.5 bg-slate-100 rounded text-slate-600 font-bold">ONLINE</span>
        </button>

        <button
          onClick={() => { setSelectedDept('Accommodation'); clearCart(); }}
          className={`p-2.5 rounded border text-left flex justify-between items-center transition-all cursor-pointer ${
            selectedDept === 'Accommodation' 
              ? 'bg-slate-900 text-white border-slate-950 shadow-xs' 
              : 'bg-white text-slate-705 border-slate-205 hover:border-slate-350'
          }`}
        >
          <div className="space-y-0.5">
            <span className="text-[9px] font-mono opacity-80 block uppercase font-bold text-slate-455">Terminal 05</span>
            <span className="font-bold text-xs tracking-tight flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5 text-teal-400" /> Suite Room Rate
            </span>
          </div>
          <span className="text-[8px] font-mono px-1 py-0.5 bg-slate-100 rounded text-slate-600 font-bold">POS DESK</span>
        </button>
      </div>

      {/* Main split: Menu Item Cards vs Cart Ledger Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        
        {/* Menu selections left side */}
        <div className="lg:col-span-7 space-y-3">
          <div className="bg-white p-2 rounded border border-slate-205 flex items-center justify-between gap-3">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder={selectedDept === 'Accommodation' ? "Search check-in guest stays..." : `Search ${selectedDept} offerings...`}
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full text-[10px] p-1.5 pl-8 border border-slate-205 rounded focus:outline-none focus:border-slate-400 bg-slate-50/50 font-mono"
              />
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            </div>
            <span className="text-[10px] font-mono text-slate-500 whitespace-nowrap bg-slate-50 border border-slate-205 px-2 py-0.5 rounded">
              {selectedDept === 'Accommodation' 
                ? `${bookings.filter(b => b.status === 'Confirmed' && b.paidStatus !== 'Paid').length} Active Unpaid Stays`
                : `${displayedItems.length} Offerings`
              }
            </span>
          </div>

          {selectedDept === 'Accommodation' ? (
            (() => {
              const unpaidActiveBookings = bookings.filter(b => 
                (b.status === 'Confirmed' || b.status === 'Pending') && 
                b.paidStatus !== 'Paid' && 
                b.guestName.toLowerCase().includes(searchTerm.toLowerCase())
              );

              if (unpaidActiveBookings.length === 0) {
                return (
                  <div className="bg-white py-12 text-center border rounded border-dashed border-slate-205 text-slate-400">
                    <AlertCircle className="h-6 w-6 text-slate-300 mx-auto mb-1.5" />
                    <p className="text-xs font-mono uppercase tracking-wider font-bold">No Outstanding Accommodation Stays</p>
                    <p className="text-[10.5px] mt-0.5 font-sans">All active checked-in residents have fully paid their suites checkouts.</p>
                  </div>
                );
              }

              return (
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
                        className={`p-3 bg-white rounded border transition-all cursor-pointer shadow-xs group flex flex-col justify-between gap-2.5 relative ${
                          isBInCart 
                            ? 'border-emerald-350 bg-emerald-50/10 cursor-not-allowed' 
                            : 'border-emerald-250 hover:border-emerald-500 hover:bg-emerald-50/5'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex justify-between items-start gap-2">
                            <span className="text-[8px] font-mono font-bold text-emerald-700 uppercase bg-emerald-50 border border-emerald-100 px-1.5 py-0.2 rounded">
                              Suite Room {b.details}
                            </span>
                            <span className="text-[8px] font-mono text-slate-400">ID: {b.id}</span>
                          </div>
                          <h4 className="text-xs font-bold text-slate-850 line-clamp-1 group-hover:text-emerald-700 transition-colors leading-tight">{b.guestName}</h4>
                          <p className="text-[9.5px] text-slate-500 font-mono">Stay: {b.startDate} to {b.endDate}</p>
                        </div>

                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                          <div className="space-y-0.5">
                            <span className="text-[8px] font-mono text-slate-400 block leading-none">REMAINING RATE SYSTEM DUE</span>
                            <span className="text-xs font-bold text-slate-900 font-mono">${balance.toFixed(2)}</span>
                          </div>
                          <button 
                            disabled={isBInCart}
                            className={`text-[8px] font-mono font-bold flex items-center gap-0.5 cursor-pointer ${
                              isBInCart ? 'text-slate-400' : 'text-emerald-700 hover:text-emerald-850'
                            }`}
                          >
                            <Plus className="h-2.5 w-2.5" /> {isBInCart ? 'ADDED TICKET' : 'ADD TICKET'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()
          ) : displayedItems.length === 0 ? (
            <div className="bg-white py-12 text-center border rounded border-dashed border-slate-205 text-slate-400">
              <AlertCircle className="h-6 w-6 text-slate-300 mx-auto mb-1.5" />
              <p className="text-xs font-mono uppercase tracking-wider font-bold">No Items Match Query</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {displayedItems.map(item => {
                const inCartCount = cart.find(c => c.posItem.id === item.id)?.quantity || 0;
                return (
                  <div 
                    key={item.id}
                    onClick={() => addToCart(item)}
                    className="p-3 bg-white rounded border border-slate-205 hover:border-teal-600/30 transition-all cursor-pointer shadow-xs group flex flex-col justify-between gap-2.5 relative"
                  >
                    <div className="space-y-1">
                      <div className="flex justify-between items-start gap-2">
                        <span className="text-[8px] font-mono font-bold text-slate-455 uppercase bg-slate-50 border border-slate-150 px-1.5 py-0.2 rounded">
                          {item.category}
                        </span>
                        {inCartCount > 0 && (
                          <span className="text-[9px] font-mono bg-teal-600 border border-teal-700 text-white font-bold h-4 w-4 rounded-full flex items-center justify-center">
                            {inCartCount}
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs font-bold text-slate-800 line-clamp-1 group-hover:text-teal-700 transition-colors leading-tight">{item.name}</h4>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                      <span className="text-xs font-bold text-slate-900 font-mono">${item.priceUSD.toFixed(2)}</span>
                      <button className="text-[8px] font-mono font-bold text-slate-555 hover:text-teal-700 flex items-center gap-0.5 cursor-pointer">
                        <Plus className="h-2.5 w-2.5" /> ADDCART
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right side checkout drawer */}
        <div className="lg:col-span-5 bg-white rounded border border-slate-205 p-3 space-y-4 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-205 pb-2">
            <div className="flex items-center gap-1.5">
              <ShoppingBag className="h-4 w-4 text-slate-900" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Current Ticket Cart</h3>
            </div>
            {cart.length > 0 && (
              <button 
                onClick={clearCart}
                className="text-[10px] text-red-650 hover:text-red-700 font-mono font-bold flex items-center gap-0.5 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" /> Clear Cart
              </button>
            )}
          </div>

          {/* Cart item elements */}
          {cart.length === 0 ? (
            <div className="py-12 text-center text-slate-400 border border-dashed border-slate-205 rounded">
              <ShoppingBag className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-semibold uppercase font-mono text-slate-600">Terminal Ticket is Empty</p>
              <p className="text-[10px] text-slate-450 mt-0.5 font-mono">Select items from the left catalogue menu.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                {cart.map((item) => (
                  <div key={item.posItem.id} className="p-2 bg-slate-50 border border-slate-205 rounded space-y-1.5 animate-fade-in">
                    <div className="flex justify-between items-start gap-4">
                      <div>
                        <h4 className="text-[11px] font-bold text-slate-800 leading-tight">{item.posItem.name}</h4>
                        <span className="text-[9px] text-slate-450 font-mono">${item.posItem.priceUSD.toFixed(2)} each</span>
                      </div>
                      
                      {/* Quantity tools */}
                      <div className="flex items-center gap-1.5 bg-white border border-slate-205 p-0.5 rounded">
                        <button onClick={() => updateQuantity(item.posItem.id, -1)} className="p-0.5 rounded text-slate-505 hover:bg-slate-105 cursor-pointer">
                          <Minus className="h-2.5 w-2.5" />
                        </button>
                        <span className="text-[10px] font-mono font-bold px-1 min-w-[12px] text-center">{item.quantity}</span>
                        <button onClick={() => addToCart(item.posItem.id as any || item.posItem)} className="p-0.5 rounded text-slate-505 hover:bg-slate-105 cursor-pointer">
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
                        className="w-full text-[9px] p-1 border border-slate-205 focus:outline-none focus:border-slate-500 rounded bg-white font-mono"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Waiter Assign Profile */}
              <div className="pt-3 border-t border-slate-205 grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] font-mono font-bold text-slate-505 uppercase block">Clerk Waiter ID</label>
                  <select 
                    value={selectedWaiter}
                    onChange={e => setSelectedWaiter(e.target.value)}
                    className="w-full text-xs p-1.5 rounded border border-slate-205 bg-slate-50/50 font-mono"
                  >
                    {availableWaiters.map(st => (
                      <option key={st.id} value={st.id}>{st.staffName}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-mono font-bold text-slate-505 uppercase block">Ticket Route</label>
                  <div className="flex items-center gap-1.5 pt-2">
                    <input 
                      type="checkbox" 
                      id="roomCharge" 
                      checked={chargeToRoom}
                      onChange={e => setChargeToRoom(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600"
                    />
                    <label htmlFor="roomCharge" className="text-[10px] text-slate-705 font-bold font-mono cursor-pointer uppercase">To Room?</label>
                  </div>
                </div>
              </div>

              {/* Conditional Destination detail forms */}
              {chargeToRoom ? (
                <div className="p-2.5 bg-teal-50 border border-teal-600/35 rounded space-y-1 animate-fade-in">
                  <label className="text-[9px] font-mono font-bold text-teal-700 flex items-center gap-1 uppercase">
                    <Bookmark className="h-2.5 w-2.5" /> Room suite ledger
                  </label>
                  <select
                    value={selectedBookingId}
                    onChange={e => setSelectedBookingId(e.target.value)}
                    className="w-full text-[11px] p-1 rounded border border-slate-205 bg-white font-mono"
                  >
                    <option value="">-- Active Check-Ins --</option>
                    {bookings.filter(b => b.status === 'Confirmed').map(b => (
                      <option key={b.id} value={b.id}>{b.guestName} ({b.details})</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="p-2.5 bg-slate-50 border border-slate-150 rounded space-y-1 animate-fade-in">
                  <label className="text-[9px] font-mono font-bold text-slate-650 uppercase">TABLE OR LOCATION</label>
                  <input
                    type="text"
                    value={tableOrRoom}
                    onChange={e => setTableOrRoom(e.target.value)}
                    className="w-full text-[11px] p-1.5 rounded border border-slate-205 bg-white focus:outline-none font-mono"
                    placeholder="e.g. Table 18, Sunset Garden Lawn"
                  />
                </div>
              )}

              {/* Ticket Pricing calculations */}
              <div className="pt-3 border-t border-slate-205 space-y-1 font-mono text-[10px]">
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
                  <span className="text-teal-705 font-bold">${cartSubtotalUSD.toFixed(2)}</span>
                </div>
              </div>

              {/* Submit Buttons */}
              <button
                onClick={handleCheckout}
                disabled={chargeToRoom && !selectedBookingId}
                className={`w-full py-2.5 rounded text-[10px] font-mono font-bold text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  chargeToRoom && !selectedBookingId 
                    ? 'bg-slate-350 cursor-not-allowed text-slate-500' 
                    : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                {chargeToRoom ? 'Validate Room Charge' : 'Transmit Ticket Order'}
                <ArrowRight className="h-3.5 w-3.5 text-teal-400" />
              </button>

              {/* Quick retrieval of last fiscal ticket if available */}
              {lastOrderPrinted && (
                <div className="pt-2 bg-slate-50 border border-slate-205 rounded p-2 text-center text-[9px] font-mono uppercase space-y-1">
                  <span className="text-slate-500">Retrieval: {lastOrderPrinted.orderNumber}</span>
                  <div className="flex gap-1.5 justify-center">
                    <button 
                      onClick={() => { setShowPOSReceipt(true); setShowPOSInvoice(false); }} 
                      className="px-1.5 py-0.5 bg-slate-900 hover:bg-slate-850 rounded text-white flex items-center gap-0.5 text-[8.5px] cursor-pointer"
                    >
                      <QrCode className="h-2.5 w-2.5 text-emerald-400" /> Receipt
                    </button>
                    <button 
                      onClick={() => { setShowPOSInvoice(true); setShowPOSReceipt(false); }} 
                      className="px-1.5 py-0.5 bg-slate-200 hover:bg-slate-250 text-slate-800 rounded font-bold flex items-center gap-0.5 text-[8.5px] cursor-pointer"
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

      {/* 🧾 THERMAL POS FISCAL RECEIPT MODAL */}
      {showPOSReceipt && lastOrderPrinted && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-slate-900 text-white rounded-lg shadow-2xl border border-slate-750 p-5 w-full max-w-sm flex flex-col justify-between max-h-[90vh]">
            <div className="flex justify-between items-center pb-2 border-b border-slate-800">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-400 animate-pulse" />
                <span className="text-[10px] uppercase font-mono font-bold text-teal-400">POS FISCALIZED RECEIPT</span>
              </div>
              <button 
                onClick={() => setShowPOSReceipt(false)}
                className="text-slate-400 hover:text-white p-1 rounded-full cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Receipt Body */}
            <div className="flex-1 overflow-y-auto my-3 pr-1 bg-white text-slate-900 p-4 rounded font-mono text-[9px] shadow-inner space-y-4">
              
              {/* Header */}
              <div className="text-center space-y-1 pb-2 border-b border-dashed border-slate-300">
                <h3 className="font-bold text-sm tracking-widest text-slate-955">CRESCENT RESORT</h3>
                <p className="text-[8px] text-slate-500 leading-tight">Crescent Suite & Spa Luxury Atoll Drive<br />Tax PIN: P05118402T | VAT Reg: v-99042</p>
                <p className="text-[8px] font-bold text-slate-800 bg-slate-100 rounded py-0.5 mt-1">E.T.R. OFFICIAL CASH CASH RECEIPT</p>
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
                  <span>TERMINAL ID: T-05_ACCOM_POS</span>
                </div>
                <div className="flex justify-between">
                  <span>CASHIER ID: OPERATOR_{lastOrderPrinted.waiterId || 'SYSTEM'}</span>
                </div>
                <div className="flex justify-between">
                  <span>BILL ROUTE: <span className="font-bold text-slate-800 bg-slate-100 px-1 rounded">{lastOrderPrinted.tableOrRoom}</span></span>
                </div>
                {accommodationsPaidThisCheckout.length > 0 && (
                  <div className="bg-emerald-50 text-emerald-800 p-1 rounded border border-emerald-200 mt-1">
                    <span className="font-bold block">FOLIO RESIDENT ACCOMMODATION DETECTED:</span>
                    {accommodationsPaidThisCheckout.map(x => (
                      <span key={x.bookingId} className="block text-[8px]">• {x.guestName} (Room {x.room}) paid ${x.amount.toFixed(2)}</span>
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
                <div className="bg-slate-100 p-1.5 rounded flex items-center justify-center border border-slate-250">
                  {/* Visual QR simulation */}
                  <div className="grid grid-cols-5 gap-0.5">
                    {[...Array(25)].map((_, i) => (
                      <div 
                        key={i} 
                        className={`h-1.5 w-1.5 ${(i % 3 === 0 || i % 7 === 1 || i === 0 || i === 4 || i === 20 || i === 24) ? 'bg-slate-900' : 'bg-transparent'}`} 
                      />
                    ))}
                  </div>
                </div>
                <div className="text-[7.5px] uppercase text-center space-y-0.5 font-mono text-slate-500">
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
                className="w-full py-1.5 bg-slate-800 hover:bg-slate-750 font-mono text-[9px] uppercase font-bold text-sky-400 border border-sky-900 rounded flex items-center justify-center gap-1 cursor-pointer"
              >
                <FileText className="h-3 w-3" /> Upgrade to Full A4 Fiscal Invoice
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button 
                  onClick={() => window.print()}
                  className="py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[9px] uppercase font-mono font-bold cursor-pointer"
                >
                  PRINT COLD TICKET
                </button>
                <button 
                  onClick={() => setShowPOSReceipt(false)}
                  className="py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[9px] uppercase font-mono font-bold cursor-pointer"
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
                <FileText className="h-4 w-4 text-sky-600 animate-pulse" />
                <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-slate-500">KRA FISCAL APPROVED BUSINESS INVOICE</span>
              </div>
              <button 
                onClick={() => setShowPOSInvoice(false)}
                className="text-slate-400 hover:text-slate-800 p-1 rounded-full cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Full-width elegant layout resembling standard tax invoice */}
            <div className="flex-1 overflow-y-auto my-3 pr-2 space-y-4 text-slate-800 p-4 rounded border border-slate-200">
              <div className="flex justify-between items-start">
                <div className="space-y-1">
                  <span className="text-[10px] font-mono font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded uppercase">
                    Tax Invoice Document
                  </span>
                  <h2 className="text-[17px] font-serif font-bold text-slate-900">Crescent Luxury Resort</h2>
                  <p className="text-[9px] leading-relaxed text-slate-500">
                    Plot 448 Luxury Coastal Atoll Drive<br />
                    Phone: (+254) 711 002 021 | Billing: accounts@crescentresort.com<br />
                    KRA PIN: P05118402T | VAT Reg: 052441-X
                  </p>
                </div>
                
                {/* Visual Official Stamp */}
                <div className="border-2 border-emerald-650 text-emerald-800 p-1.5 rounded text-[8px] font-mono tracking-tighter text-center uppercase rotate-3 shrink-0 font-bold bg-emerald-50">
                  <span className="block border-b border-dashed border-emerald-300 pb-0.5">APPROVED FISCAL DEVICE</span>
                  <span className="block text-[7px] text-slate-600 mt-0.5 font-bold">DEVICE ID: ETR-V5000-8840</span>
                </div>
              </div>

              {/* Invoice Specific Metadata Grid */}
              <div className="grid grid-cols-2 gap-4 border-t border-b border-slate-205 py-3 text-[10px] bg-slate-50 p-2.5 rounded">
                <div className="space-y-0.5">
                  <span className="text-[8px] font-mono text-slate-400 uppercase block">BILL TO CUSTOMER</span>
                  <span className="font-bold block text-slate-900">
                    {accommodationsPaidThisCheckout.length > 0 
                      ? accommodationsPaidThisCheckout.map(x => x.guestName).join(', ')
                      : `Walk-In Resident Customer (${lastOrderPrinted.tableOrRoom})`
                    }
                  </span>
                  <span className="block text-slate-505">Room Route Assigned: {lastOrderPrinted.tableOrRoom}</span>
                </div>

                <div className="space-y-0.5 text-right flex flex-col items-end">
                  <span className="text-[8px] font-mono text-slate-400 uppercase block">DOCUMENT METADATA</span>
                  <span className="font-bold text-slate-900">INVOICE NO: {lastOrderPrinted.orderNumber.replace('ORD-', 'INV-')}</span>
                  <span>Date Declared: {new Date(lastOrderPrinted.timestamp).toLocaleString()}</span>
                  <span className="text-[8.5px] font-mono bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded font-bold uppercase mt-1">
                    STATUS: PAID IN FULL
                  </span>
                </div>
              </div>

              {/* Invoice Itemized table lines */}
              <table className="w-full text-left text-[10px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-350 text-slate-500 uppercase font-mono text-[8px]">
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
                      <td className="py-2.5 font-bold">{itm.posItem.name} {itm.notes && <span className="block text-[8px] font-mono text-slate-400 italic">[{itm.notes}]</span>}</td>
                      <td className="py-2.5 text-center font-mono">${itm.posItem.priceUSD.toFixed(2)}</td>
                      <td className="py-2.5 text-center font-mono">{itm.quantity}</td>
                      <td className="py-2.5 text-right font-mono">${(itm.posItem.priceUSD * itm.quantity * 0.13793).toFixed(2)}</td>
                      <td className="py-2.5 text-right font-bold font-mono">${(itm.posItem.priceUSD * itm.quantity).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Tax Breakouts & Totals summary block */}
              <div className="flex justify-end pt-2">
                <div className="w-64 space-y-1 text-[10px] font-mono text-slate-650">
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
              <div className="pt-2 border-t border-slate-205 grid grid-cols-2 gap-4 text-[7px] text-slate-450 font-mono uppercase bg-slate-50/50 p-2 rounded">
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
                className="w-full py-1.5 bg-slate-100 hover:bg-slate-200 font-mono text-[9px] uppercase font-bold text-slate-700 border border-slate-300 rounded flex items-center justify-center gap-1 cursor-pointer"
              >
                <X className="h-3 w-3" /> Convert Back to ETR Thermal Receipt view
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button 
                  onClick={() => window.print()}
                  className="py-2 bg-sky-600 hover:bg-sky-700 text-white rounded text-[9px] uppercase font-mono font-bold cursor-pointer"
                >
                  DOWNLOAD AS PDF
                </button>
                <button 
                  onClick={() => setShowPOSInvoice(false)}
                  className="py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[9px] uppercase font-mono font-bold cursor-pointer"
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
