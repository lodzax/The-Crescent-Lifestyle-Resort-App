import React, { useState } from 'react';
import { 
  Plus, 
  Search, 
  AlertTriangle, 
  Check, 
  TrendingDown, 
  Activity, 
  Truck, 
  BarChart, 
  Package, 
  X,
  RefreshCw,
  FolderOpen
} from 'lucide-react';
import { InventoryItem, InventoryDepartment, OperationalRole, POSOrder } from '../types';

interface InventoryProps {
  inventory: InventoryItem[];
  orders?: POSOrder[];
  role: OperationalRole;
  onUpdateStock: (id: string, amount: number) => void;
  onAddInventoryItem: (item: InventoryItem) => void;
  onAddMessage: (msg: string) => void;
}

export default function Inventory({ 
  inventory, 
  orders = [],
  role, 
  onUpdateStock, 
  onAddInventoryItem, 
  onAddMessage 
}: InventoryProps) {
  // Analytics & Reorder Suggestion Engine
  const usageStats = React.useMemo(() => {
    const stats: { [key: string]: { totalQty: number; orderCount: number; lastUsed: string | null } } = {};
    
    // Initialize stats for each inventory item
    inventory.forEach(item => {
      stats[item.id] = { totalQty: 0, orderCount: 0, lastUsed: null };
    });

    // Traverse all POS orders to extract consumption
    orders.forEach(order => {
      if (order.items && Array.isArray(order.items)) {
        order.items.forEach(orderItem => {
          if (orderItem.posItem && orderItem.posItem.stockId) {
            const stockId = orderItem.posItem.stockId;
            if (stats[stockId]) {
              stats[stockId].totalQty += (orderItem.quantity || 0);
              stats[stockId].orderCount += 1;
              
              const orderTime = order.timestamp;
              const currentLastUsed = stats[stockId].lastUsed;
              if (!currentLastUsed || (orderTime > currentLastUsed)) {
                stats[stockId].lastUsed = orderTime;
              }
            }
          }
        });
      }
    });

    return stats;
  }, [inventory, orders]);

  // Generate Reorder Suggestions
  const reorderSuggestions = React.useMemo(() => {
    return inventory.map(item => {
      const stats = usageStats[item.id] || { totalQty: 0, orderCount: 0, lastUsed: null };
      const posUsage = stats.totalQty;
      
      let suggestedQty = 0;
      let reason = "";
      let urgency: 'CRITICAL' | 'WARNING' | 'STABLE' = 'STABLE';

      const isBelowMin = item.stock <= item.minStockLevel;
      
      if (item.stock <= 0) {
        suggestedQty = Math.ceil(item.minStockLevel * 2 + posUsage);
        reason = "Out of stock. Urgent restock suggested to restore division workflow.";
        urgency = 'CRITICAL';
      } else if (isBelowMin) {
        suggestedQty = Math.ceil((item.minStockLevel * 2) - item.stock + posUsage);
        reason = `Stock falls below ${item.minStockLevel} ${item.unit} safety floor. POS orders show steady depletion.`;
        urgency = 'CRITICAL';
      } else if (item.stock <= item.minStockLevel * 1.5 && posUsage > 0) {
        suggestedQty = Math.ceil((item.minStockLevel * 1.5) - item.stock + posUsage);
        reason = `Sufficient but degrading stock. Usage indicators denote active POS movement.`;
        urgency = 'WARNING';
      } else if (posUsage > 0 && posUsage > item.stock * 0.3) {
        suggestedQty = Math.ceil(item.minStockLevel + posUsage - item.stock);
        reason = `High proportional consumption detected via POS (${posUsage} ${item.unit} sold).`;
        urgency = 'WARNING';
      }

      if (suggestedQty < 0) suggestedQty = 0;
      
      return {
        item,
        posUsage,
        orderCount: stats.orderCount,
        lastUsed: stats.lastUsed,
        suggestedQty,
        reason,
        urgency
      };
    }).filter(s => s.suggestedQty > 0 || s.posUsage > 0);
  }, [inventory, usageStats]);

  const [customReorderAmts, setCustomReorderAmts] = useState<{[key: string]: number}>({});
  const [showInsights, setShowInsights] = useState(true);
  const [orderedItemIds, setOrderedItemIds] = useState<string[]>([]);

  // Purchase Order State
  const [showPurchaseOrder, setShowPurchaseOrder] = useState(false);
  const [poItems, setPoItems] = useState<{ [key: string]: number }>({});
  const [poSupplier, setPoSupplier] = useState('Crescent Luxury Foodstuffs & Linens Ltd.');
  const [poNotes, setPoNotes] = useState('Standard immediate delivery to clubhouse warehouse entrance B.');
  const [poSuccess, setPoSuccess] = useState(false);
  const [poId, setPoId] = useState('');

  const lowStockItems = React.useMemo(() => {
    return inventory.filter(item => item.stock <= item.minStockLevel);
  }, [inventory]);

  const handleOpenPurchaseOrder = () => {
    const initialQuantities: { [key: string]: number } = {};
    lowStockItems.forEach(item => {
      const stats = (usageStats[item.id] || { totalQty: 0 }) as { totalQty: number };
      const totalQty = stats.totalQty || 0;
      const suggested = Math.ceil((item.minStockLevel * 2) - item.stock + totalQty);
      initialQuantities[item.id] = suggested > 0 ? suggested : Math.max(item.minStockLevel, 5);
    });
    setPoItems(initialQuantities);
    setPoId(`PO-2026-${Math.floor(1000 + Math.random() * 9000)}`);
    setPoSuccess(false);
    setShowPurchaseOrder(true);
  };

  const handleDispatchPurchaseOrder = () => {
    let count = 0;
    Object.entries(poItems).forEach(([itemId, qtyObj]) => {
      const qty = qtyObj as number;
      if (qty > 0) {
        onUpdateStock(itemId, qty);
        count++;
      }
    });

    onAddMessage(`Procurement Dispatched: Issued formal Purchase Order ${poId} to "${poSupplier}". Augmented ${count} critical inventory positions.`);
    setPoSuccess(true);
    setTimeout(() => {
      setShowPurchaseOrder(false);
      setPoSuccess(false);
    }, 2000);
  };

  // Filters
  const [activeTab, setActiveTab] = useState<InventoryDepartment | 'ALL'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Form Fields State
  const [itemName, setItemName] = useState('');
  const [sku, setSku] = useState('');
  const [dept, setDept] = useState<InventoryDepartment>('Restaurant');
  const [initialStock, setInitialStock] = useState('');
  const [minStock, setMinStock] = useState('');
  const [unit, setUnit] = useState('kgs');
  const [cost, setCost] = useState('');
  const [supplier, setSupplier] = useState('');

  // Handle addition
  const handleAddNewItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName || !sku || !initialStock || !minStock || !cost) {
      alert("Please complete all required fields.");
      return;
    }

    const newItem: InventoryItem = {
      id: `INV-${Math.floor(1000 + Math.random() * 9000)}`,
      name: itemName,
      sku: sku.toUpperCase(),
      department: dept,
      stock: parseFloat(initialStock),
      minStockLevel: parseFloat(minStock),
      unit,
      unitCostUSD: parseFloat(cost),
      supplier: supplier || 'General Approved Wholesaler',
      lastUpdated: new Date().toISOString()
    };

    onAddInventoryItem(newItem);
    onAddMessage(`Added new SKU ${newItem.sku} under ${newItem.department} division.`);

    // Reset Form
    setItemName('');
    setSku('');
    setInitialStock('');
    setMinStock('');
    setUnit('kgs');
    setCost('');
    setSupplier('');
    setShowAddForm(false);
  };

  // Filter items
  const filteredItems = inventory.filter(item => {
    const matchesDept = activeTab === 'ALL' || item.department === activeTab;
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          item.sku.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesLow = !onlyLowStock || (item.stock <= item.minStockLevel);
    return matchesDept && matchesSearch && matchesLow;
  });

  return (
    <div className="space-y-4">
      
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1.5 border-b border-slate-205">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900">Supply Chain & Inventory Registry</h2>
          <p className="text-[10px] text-slate-500 font-mono">Real-time stock management & strategic division depletion trackers</p>
        </div>

        {role !== 'Receptionist' && role !== 'Butler/Events' && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              onClick={handleOpenPurchaseOrder}
              className="flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-mono px-3 py-1.5 rounded transition-all font-bold whitespace-nowrap cursor-pointer shadow-xs border border-sky-550 active:scale-95"
            >
              <span>🧾</span> Generate Purchase Order ({lowStockItems.length})
            </button>
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-mono px-2.5 py-1.5 rounded transition-all font-bold whitespace-nowrap cursor-pointer"
            >
              {showAddForm ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
              {showAddForm ? 'Cancel Creation' : 'Add Strategic SKU'}
            </button>
          </div>
        )}
      </div>

      {/* Add New SKU Form */}
      {showAddForm && (
        <form onSubmit={handleAddNewItem} className="bg-white p-3.5 rounded border border-teal-600/30 shadow-xs space-y-4 animate-fade-in">
          <div className="flex items-center gap-1.5 pb-2 border-b border-slate-100">
            <Package className="h-4 w-4 text-teal-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Add New Inventory Asset</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Item Name */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Asset Desc. Name <span className="text-red-500">*</span></label>
              <input 
                type="text" 
                value={itemName} 
                onChange={e => setItemName(e.target.value)}
                placeholder="e.g. Kobe Beef Ribeye Select" 
                className="w-full text-xs px-2.5 py-1.5 rounded border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50 font-mono"
                required
              />
            </div>

            {/* SKU ID */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">SKU Identifier <span className="text-red-500">*</span></label>
              <input 
                type="text" 
                value={sku} 
                onChange={e => setSku(e.target.value)}
                placeholder="REST-KOBE-STEAK" 
                className="w-full text-xs px-2.5 py-1.5 rounded border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50 uppercase font-mono"
                required
              />
            </div>

            {/* Department */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Corporate Division</label>
              <select 
                value={dept}
                onChange={e => setDept(e.target.value as InventoryDepartment)}
                className="w-full text-xs px-2 py-1.5 rounded border border-slate-205 bg-slate-50/50 focus:outline-none focus:border-slate-400 font-mono"
              >
                <option value="Restaurant">Restaurant (Main Kitchen)</option>
                <option value="Cafe">Cafe (Barista Bar)</option>
                <option value="Butchery">The Butchery Retail</option>
                <option value="Conferencing">Conferencing Accessories</option>
                <option value="General Housekeeping">General Housekeeping Supplies</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {/* Initial Stock */}
            <div className="space-y-1 font-mono">
              <label className="text-[10px] font-bold text-slate-500 uppercase block">Opening Stock Qty <span className="text-red-500">*</span></label>
              <input 
                type="number" 
                step="0.1"
                value={initialStock} 
                onChange={e => setInitialStock(e.target.value)}
                placeholder="e.g. 50.0" 
                className="w-full text-xs px-2.5 py-1.5 rounded border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                required
              />
            </div>

            {/* Minimum Stock Limit */}
            <div className="space-y-1 font-mono">
              <label className="text-[10px] font-bold text-slate-500 uppercase block">Alert Floor Trigger <span className="text-red-500">*</span></label>
              <input 
                type="number" 
                step="0.1"
                value={minStock} 
                onChange={e => setMinStock(e.target.value)}
                placeholder="e.g. 10.0" 
                className="w-full text-xs px-2.5 py-1.5 rounded border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50 animate-pulse"
                required
              />
            </div>

            {/* Unit Measure */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono">Unit Measure</label>
              <select 
                value={unit}
                onChange={e => setUnit(e.target.value)}
                className="w-full text-xs px-2 py-1.5 rounded border border-slate-205 bg-slate-50/50 focus:outline-none font-mono"
              >
                <option value="kgs">kgs (Kilograms)</option>
                <option value="liters">liters (Volume)</option>
                <option value="bottles">bottles (Beverages)</option>
                <option value="boxes">boxes (Stationery)</option>
                <option value="cases">cases (Wholesale packages)</option>
              </select>
            </div>

            {/* Unit cost USD */}
            <div className="space-y-1 font-mono">
              <label className="text-[10px] font-bold text-slate-500 uppercase block">Cost Base (USD) <span className="text-red-500">*</span></label>
              <input 
                type="number" 
                step="0.01"
                value={cost} 
                onChange={e => setCost(e.target.value)}
                placeholder="22.50" 
                className="w-full text-xs px-2.5 py-1.5 rounded border border-slate-205 focus:outline-none bg-slate-50/50"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500 uppercase block font-mono font-bold">Supply Source Partner Vendor</label>
            <input 
              type="text" 
              value={supplier} 
              onChange={e => setSupplier(e.target.value)}
              placeholder="e.g. Kobe Selections Ltd" 
              className="w-full text-xs px-2.5 py-1.5 rounded border border-slate-205 focus:outline-none bg-slate-50/50 font-mono"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-[10px] font-mono font-bold px-3 py-1.5 rounded border border-slate-205 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="text-[10px] font-mono font-bold tracking-tight bg-slate-900 border border-slate-950 hover:bg-slate-800 text-white px-4 py-1.5 rounded cursor-pointer"
            >
              Commit SKU & Register Alert
            </button>
          </div>
        </form>
      )}

      {/* 🔮 INTERACTIVE DEMAND FORECAST & RESTOCK RECOMMENDATIONS */}
      <div className="bg-slate-900 border border-slate-850 rounded-lg p-4 space-y-4 shadow-sm text-slate-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-1.5 animate-pulse">
              <span className="bg-sky-500/15 text-sky-450 border border-sky-500/20 text-[9px] uppercase font-bold px-1.5 py-0.5 rounded-sm font-mono text-sky-400">
                Predictive Analytics
              </span>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white font-mono flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-sky-400" /> POS Demand & Reorder Recommender
              </h3>
            </div>
            <p className="text-[10px] text-slate-400 font-mono mt-1">
              Dynamic depletion analysis mapping current stock ceilings to historical Point-of-Sale consumption
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowInsights(!showInsights)}
            className="flex items-center justify-center gap-1 px-2.5 py-1 text-[9.5px] font-mono border border-slate-700 hover:bg-slate-800 rounded cursor-pointer text-slate-300 transition-all font-bold"
          >
            {showInsights ? "Collapse Forecasting" : "Expand Intelligent Matrix"}
          </button>
        </div>

        {showInsights && (
          <div className="space-y-4 animate-in fade-in duration-300">
            {/* High level analytics strips */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
              <div className="bg-slate-950 p-2.5 rounded border border-slate-850 space-y-1 font-mono">
                <span className="text-[8.5px] uppercase font-bold text-slate-400 block">Scanned POS Orders</span>
                <span className="text-lg font-bold text-sky-400 tracking-tight">{orders.length} Orders</span>
                <span className="text-[8.5px] text-slate-500 block">Across 100% active terminals</span>
              </div>
              <div className="bg-slate-950 p-2.5 rounded border border-slate-850 space-y-1 font-mono">
                <span className="text-[8.5px] uppercase font-bold text-slate-400 block">Total Quantity Consumed</span>
                <span className="text-lg font-bold text-amber-400 tracking-tight">
                  {(Object.values(usageStats) as { totalQty: number }[]).reduce((acc, s) => acc + s.totalQty, 0)} Units
                </span>
                <span className="text-[8.5px] text-slate-500 block">Deducted from culinary stocks</span>
              </div>
              <div className="bg-slate-950 p-2.5 rounded border border-slate-850 space-y-1 font-mono">
                <span className="text-[8.5px] uppercase font-bold text-slate-400 block">Current High-Risk Stock Floor</span>
                <span className="text-lg font-bold text-red-400 tracking-tight">
                  {inventory.filter(item => item.stock <= item.minStockLevel).length} SKUs Alert
                </span>
                <span className="text-[8.5px] text-slate-500 block">Running underneath floor thresholds</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-left">
              {/* Left col: POS Consumption Trends */}
              <div className="lg:col-span-5 bg-slate-950/60 p-3 rounded-lg border border-slate-850 space-y-3">
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-300 border-b border-slate-850 pb-1.5 font-mono flex items-center gap-1.5">
                  <BarChart className="h-3.5 w-3.5 text-sky-400" /> POS Sales Depletion Analysis
                </h4>

                <div className="space-y-3 max-h-[220px] overflow-y-auto pr-1">
                  {inventory.filter(item => (usageStats[item.id]?.totalQty || 0) > 0).length === 0 ? (
                    <div className="text-center py-8 text-slate-500 text-[10px] font-mono">
                      No customer orders have drawn from tracked stock yet in current shift.
                    </div>
                  ) : (
                    inventory
                      .filter(item => (usageStats[item.id]?.totalQty || 0) > 0)
                      .map(item => {
                        const stats = usageStats[item.id];
                        const count = stats.totalQty;
                        // Max ratio for bar calculation
                        const maxUsage = Math.max(...inventory.map(i => usageStats[i.id]?.totalQty || 1));
                        const pct = Math.min(((count / maxUsage) * 100) || 5, 100);

                        return (
                          <div key={item.id} className="space-y-1 text-[10.5px] font-mono">
                            <div className="flex justify-between items-start text-[9.5px]">
                              <span className="text-slate-200 truncate max-w-[150px]" title={item.name}>
                                {item.name}
                              </span>
                              <span className="text-sky-300 font-bold whitespace-nowrap">
                                -{count} {item.unit} / {stats.orderCount} ords
                              </span>
                            </div>
                            <div className="h-1.5 bg-slate-900 rounded-full overflow-hidden flex">
                              <div
                                className="h-full bg-sky-500 rounded-full"
                                style={{ width: `${pct}%` }}
                              ></div>
                            </div>
                            {stats.lastUsed && (
                              <div className="text-[8.5px] text-slate-500 text-right">
                                Last dispatch: {new Date(stats.lastUsed).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </div>
                            )}
                          </div>
                        );
                      })
                  )}
                </div>
                <div className="text-[8.5px] text-slate-500 font-mono italic leading-normal">
                  * Live linkage mapping POS transactions automatically to back-of-house raw inventory.
                </div>
              </div>

              {/* Right col: Smart Suggestion Actions */}
              <div className="lg:col-span-7 bg-slate-950/60 p-3 rounded-lg border border-slate-850 space-y-3 flex flex-col justify-between">
                <div>
                  <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-300 border-b border-slate-850 pb-1.5 font-mono flex items-center gap-1.5">
                    <Truck className="h-3.5 w-3.5 text-amber-400" /> Recommended Strategic Restock Orders
                  </h4>

                  <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                    {reorderSuggestions.filter(s => s.suggestedQty > 0).length === 0 ? (
                      <div className="text-center py-8 text-emerald-400 text-[10px] font-mono space-y-1.5">
                        <Check className="h-6 w-6 text-emerald-500 mx-auto" />
                        <div>Perfect Inventory Equilibrium</div>
                        <p className="text-[9px] text-slate-500 leading-relaxed max-w-[280px] mx-auto">
                          Global stock levels remain fully consistent with safety thresholds. No additional supply-orders required.
                        </p>
                      </div>
                    ) : (
                      reorderSuggestions
                        .filter(s => s.suggestedQty > 0)
                        .map(s => {
                          const isOrdered = orderedItemIds.includes(s.item.id);
                          const displayQty = customReorderAmts[s.item.id] !== undefined 
                            ? customReorderAmts[s.item.id] 
                            : s.suggestedQty;

                          return (
                            <div 
                              key={s.item.id} 
                              className={`p-2.5 rounded border transition-all ${
                                isOrdered 
                                  ? 'bg-emerald-950/30 border-emerald-850 opacity-70' 
                                  : s.urgency === 'CRITICAL' 
                                    ? 'bg-red-950/20 border-red-900/30' 
                                    : 'bg-amber-950/20 border-amber-900/30'
                              }`}
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                {/* Left detail */}
                                <div className="space-y-1 flex-1">
                                  <div className="flex items-center gap-1.5 text-[9.5px]">
                                    <span className={`h-1.5 w-1.5 rounded-full ${s.urgency === 'CRITICAL' ? 'bg-red-500 animate-ping' : 'bg-amber-500'}`}></span>
                                    <span className="font-bold text-slate-100">{s.item.name}</span>
                                    <span className="text-[8.5px] bg-slate-800 px-1 text-slate-400 font-mono rounded">
                                      {s.item.sku}
                                    </span>
                                  </div>
                                  <p className="text-[9px] text-slate-400 leading-normal font-sans">
                                    {s.reason}
                                  </p>
                                  <div className="text-[8.5px] font-mono text-slate-500">
                                    Current Stock: <span className="text-slate-300 font-bold">{s.item.stock}</span> | Safety threshold: <span className="text-slate-300">{s.item.minStockLevel}</span> {s.item.unit}
                                  </div>
                                </div>

                                {/* Interactive Form Actions */}
                                <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0 font-mono text-[10px]">
                                  <div className="flex flex-col items-end gap-1">
                                    <span className="text-[8px] uppercase tracking-wider text-slate-400">Order Amt:</span>
                                    <div className="flex items-center bg-slate-900 border border-slate-800 rounded p-0.5">
                                      <input
                                        type="number"
                                        disabled={isOrdered}
                                        value={displayQty}
                                        onChange={e => {
                                          const val = Math.max(0, parseFloat(e.target.value) || 0);
                                          setCustomReorderAmts({
                                            ...customReorderAmts,
                                            [s.item.id]: val
                                          });
                                        }}
                                        className="w-10 text-center text-white bg-transparent outline-none border-none text-xs py-0.5"
                                      />
                                      <span className="text-[9px] text-slate-450 pr-1">{s.item.unit}</span>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={isOrdered || displayQty <= 0}
                                    onClick={() => {
                                      onUpdateStock(s.item.id, displayQty);
                                      onAddMessage(`Intelligent Replenishment: Reordered and checked in ${displayQty} ${s.item.unit} for ${s.item.name}. Supplier notified.`);
                                      setOrderedItemIds([...orderedItemIds, s.item.id]);
                                    }}
                                    className={`px-3 py-1.5 rounded font-bold h-9 flex items-center justify-center transition-all cursor-pointer ${
                                      isOrdered 
                                        ? 'bg-emerald-600 text-white cursor-not-allowed border border-emerald-650' 
                                        : 'bg-white text-slate-950 hover:bg-slate-200 active:scale-95'
                                    }`}
                                  >
                                    {isOrdered ? (
                                      <span className="flex items-center gap-1 text-[9.5px]">
                                        <Check className="h-3 w-3 stroke-[3]" /> Ordered
                                      </span>
                                    ) : (
                                      <span className="flex items-center gap-1 text-[9.5px] uppercase tracking-wide">
                                        <Truck className="h-3.5 w-3.5 text-sky-600" /> Restock
                                      </span>
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })
                    )}
                  </div>
                </div>

                {orderedItemIds.length > 0 && (
                  <div className="mt-2.5 p-2 bg-emerald-950/20 border border-emerald-900/30 text-[9px] text-emerald-400 font-mono flex items-center justify-between rounded animate-fade-in text-left">
                    <span className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-emerald-500" /> Restocked {orderedItemIds.length} requested line items successfully.
                    </span>
                    <button
                      onClick={() => setOrderedItemIds([])}
                      className="text-[8px] uppercase tracking-wider underline opacity-80 hover:opacity-100 cursor-pointer text-white"
                    >
                      Clear flags
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Search and Quick Filters */}
      <div className="bg-white p-2 rounded border border-slate-205 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        
        {/* Dept tags */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          <button
            onClick={() => setActiveTab('ALL')}
            className={`px-2 py-1 rounded text-[10px] font-mono font-bold cursor-pointer transition-all ${
              activeTab === 'ALL' 
                ? 'bg-slate-900 text-white shadow-xs' 
                : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            All Areas
          </button>
          {(['Restaurant', 'Cafe', 'Butchery', 'Conferencing', 'General Housekeeping'] as InventoryDepartment[]).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-2 py-1 rounded text-[10px] font-mono font-bold whitespace-nowrap cursor-pointer transition-all ${
                activeTab === tab 
                  ? 'bg-slate-900 text-white shadow-xs' 
                  : 'text-slate-500 hover:bg-slate-50'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Filter checkbox and Search bar */}
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-[10px] text-red-650 font-mono font-bold cursor-pointer select-none">
            <input 
              type="checkbox" 
              checked={onlyLowStock}
              onChange={e => setOnlyLowStock(e.target.checked)}
              className="rounded text-red-655 border-red-301 focus:ring-red-500"
            />
            <AlertTriangle className="h-3.5 w-3.5 animate-pulse" />
            Critical Stock Focus
          </label>

          <div className="relative">
            <input
              type="text"
              placeholder="Search SKUs/Goods..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="text-[10px] p-1.5 pl-2.5 pr-6 border border-slate-205 rounded w-[150px] sm:w-[180px] focus:outline-none font-mono"
            />
            <Search className="absolute right-2 top-2 h-3.5 w-3.5 text-slate-400" />
          </div>
        </div>

      </div>

      {/* Grid of stock items */}
      {filteredItems.length === 0 ? (
        <div className="bg-white py-12 text-center border rounded border-dashed border-slate-205 text-slate-400 animate-fade-in">
          <FolderOpen className="h-8 w-8 text-slate-300 mx-auto mb-2" />
          <h4 className="font-bold text-slate-800 text-xs font-mono uppercase tracking-wider">No Inventory SKUs Located</h4>
          <p className="text-[10px] text-slate-400 mt-0.5 font-mono">Check search parameters or add a new items to stock above</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredItems.map(item => {
            const isCritical = item.stock <= item.minStockLevel;
            const percentage = Math.min((item.stock / (item.minStockLevel * 2.5)) * 100, 100);

            return (
              <div 
                key={item.id} 
                className={`bg-white p-3 rounded border transition-all duration-300 flex flex-col justify-between gap-3 ${
                  isCritical 
                    ? 'border-red-200 shadow-xs ring-4 ring-red-500/5 hover:border-red-305' 
                    : 'border-slate-205 shadow-xs hover:border-slate-350'
                }`}
              >
                
                {/* Upper particulars */}
                <div className="space-y-2">
                  <div className="flex justify-between items-start gap-3">
                    <div className="space-y-0.5">
                      <span className={`inline-flex text-[8px] uppercase font-mono font-bold px-1.5 py-0.2 rounded ${
                        item.department === 'Restaurant' ? 'bg-amber-50 text-amber-800 border border-amber-100/60' :
                        item.department === 'Cafe' ? 'bg-orange-50 text-orange-900 border border-orange-100/60' :
                        item.department === 'Butchery' ? 'bg-rose-50 text-rose-800 border border-rose-100/60' :
                        'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}>
                        {item.department}
                      </span>
                      <h3 className="text-xs font-bold text-slate-900 mt-1 lines-clamp-1 leading-tight">{item.name}</h3>
                      <p className="text-[9px] text-slate-455 font-mono select-all font-mono">SKU ID: {item.sku}</p>
                    </div>

                    {isCritical && (
                      <span className="text-[8px] font-mono font-bold text-red-655 bg-red-50 border border-red-100 px-1.5 py-0.5 rounded flex items-center gap-0.5 animate-pulse">
                        <AlertTriangle className="h-2.5 w-2.5" /> Reorder ASAP
                      </span>
                    )}
                  </div>

                  {/* Supplier section */}
                  <div className="grid grid-cols-2 p-2 bg-slate-50/70 rounded border border-slate-150/40 text-[10px] gap-2 font-mono">
                    <div>
                      <span className="text-slate-405 block text-[8px] uppercase font-bold text-slate-455">Supply Partner:</span>
                      <span className="text-slate-705 font-bold truncate block select-all">{item.supplier}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-405 block text-[8px] uppercase font-bold text-slate-455">Cost Base:</span>
                      <span className="text-slate-705 font-bold block">${item.unitCostUSD.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {/* Progress stock meter */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-mono">
                    <span className="text-slate-455">Stock Level:</span>
                    <span className={`font-bold ${isCritical ? 'text-red-655' : 'text-slate-800'}`}>
                      {item.stock} / {item.minStockLevel} {item.unit}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-120 rounded overflow-hidden">
                    <div 
                      className={`h-full rounded transition-all duration-500 ${
                        isCritical ? 'bg-red-500' : 'bg-slate-900'
                      }`} 
                      style={{ width: `${percentage}%` }}
                    ></div>
                  </div>
                </div>

                {/* Stock Adjustment controller */}
                {role !== 'Receptionist' && (
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-150/60 justify-between">
                    <span className="text-[9px] text-slate-405 font-mono font-bold uppercase">Quick Auditing:</span>
                    <div className="flex items-center gap-1">
                      <button 
                        onClick={() => {
                          if (item.stock > 0) {
                            onUpdateStock(item.id, -1);
                            onAddMessage(`Manually audited ${item.name} stock level decreased.`);
                          }
                        }}
                        className="text-[9px] font-mono border border-slate-205 font-bold px-1.5 py-1 rounded hover:bg-slate-50 text-slate-655 cursor-pointer"
                      >
                        -1 {item.unit}
                      </button>
                      <button 
                        onClick={() => {
                          onUpdateStock(item.id, 5);
                          onAddMessage(`Intake order registered! Stock for ${item.name} increased by 5.`);
                        }}
                        className="text-[9px] font-mono tracking-tight font-bold bg-slate-900 text-white px-2 py-1 rounded hover:bg-slate-800 flex items-center gap-0.5 cursor-pointer"
                      >
                        <RefreshCw className="h-2.5 w-2.5 text-teal-400" /> Delivery +5
                      </button>
                    </div>
                  </div>
                )}

              </div>
            );
          })}
        </div>
      )}

      {/* 🧾 PURCHASE ORDER MODAL */}
      {showPurchaseOrder && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-lg max-w-3xl w-full shadow-2xl flex flex-col max-h-[90vh] overflow-hidden text-slate-800 font-mono text-[11px] animate-in fade-in zoom-in-95 duration-250">
            {/* PO Header */}
            <div className="bg-slate-900 text-white p-4 flex justify-between items-center shrink-0">
              <div className="space-y-1">
                <span className="bg-sky-500/20 text-sky-300 text-[8px] font-bold px-1.5 py-0.5 rounded border border-sky-500/20 uppercase tracking-widest leading-none block w-max">
                  Draft Purchase Order
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  Corporate Procurement Portal
                </h3>
              </div>
              <button 
                onClick={() => setShowPurchaseOrder(false)}
                className="p-1 rounded text-slate-400 hover:bg-slate-800 hover:text-white transition-all cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Success State Overlay */}
            {poSuccess ? (
              <div className="flex-1 flex flex-col items-center justify-center py-16 px-4 text-center space-y-3">
                <div className="h-12 w-12 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 animate-bounce">
                  <Check className="h-6 w-6 stroke-[3]" />
                </div>
                <h4 className="text-sm font-bold text-slate-900 uppercase">Purchase Order Dispatched</h4>
                <p className="text-slate-500 text-[10px] max-w-[340px] leading-relaxed font-sans">
                  PO {poId} has been successfully registered with {poSupplier}. All low-stock inventory entries have been updated and refloored.
                </p>
                <div className="bg-slate-50 border border-slate-150 p-2.5 rounded text-[9.5px] text-slate-450 uppercase tracking-wider max-w-[280px]">
                  Dispatch Synced with Core Ledger
                </div>
              </div>
            ) : (
              /* Core Form and View */
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                
                {/* Visual PO Document Sheet */}
                <div className="p-5 border border-slate-150 bg-slate-50/50 rounded-md shadow-inner space-y-4 text-left">
                  {/* Document Header Branding */}
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-4 border-b border-slate-200">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 tracking-wider">THE CRESCENT RESORT & VILLAS</h4>
                      <p className="text-[9px] text-slate-500">Supply Chain & Operations Division</p>
                      <p className="text-[9px] text-slate-500 font-sans">100 Luxury Crescent Drive, Lagoon Coastal Bay</p>
                    </div>
                    <div className="text-right font-bold space-y-0.5 sm:text-right">
                      <div className="text-xs text-sky-700">PURCHASE ORDER</div>
                      <div className="text-slate-450 font-mono text-[9px] uppercase">PO NUMBER: <span className="text-slate-800">{poId}</span></div>
                      <div className="text-slate-450 font-mono text-[9px] uppercase">DATE: <span className="text-slate-800">JUNE 20, 2026</span></div>
                    </div>
                  </div>

                  {/* Shipment & Vendor Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono text-[9.5px] leading-normal pb-3 border-b border-slate-200">
                    <div className="space-y-1.5">
                      <span className="text-slate-400 font-bold uppercase text-[8.5px] block">1. TARGET SUPPLIER / VENDOR:</span>
                      <select 
                        value={poSupplier}
                        onChange={e => setPoSupplier(e.target.value)}
                        className="w-full bg-white border border-slate-205 rounded p-1 text-[10px] focus:outline-none focus:border-slate-400 font-mono font-bold text-slate-800"
                      >
                        <option value="Crescent Luxury Foodstuffs & Linens Ltd.">Crescent Luxury Foodstuffs & Linens Ltd.</option>
                        <option value="Global Oceanic Wholesalers Inc.">Global Oceanic Wholesalers Inc.</option>
                        <option value="Sovereign Beverage & Pantry Co.">Sovereign Beverage & Pantry Co.</option>
                        <option value="Elite Spa and Housekeeping Products v2.0">Elite Spa and Housekeeping Products v2.0</option>
                      </select>
                      <p className="text-slate-500 font-sans">Specialized corporate partner for premium hospitality assets.</p>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-slate-400 font-bold uppercase text-[8.5px] block">2. PROCUREMENT PARAMS:</span>
                      <div><strong>SHIPPING VIA:</strong> Priority Coastal Cold Freight</div>
                      <div><strong>PAYMENT TERMS:</strong> NET 30 (Corporate accounts)</div>
                      <div><strong>AUTHORIZED BY:</strong> Head of Operations ({role})</div>
                    </div>
                  </div>

                  {/* Line Items Table */}
                  <div className="space-y-2">
                    <span className="text-slate-400 font-bold uppercase text-[8.5px] block">3. DRAFT LINE ITEMS:</span>
                    
                    {lowStockItems.length === 0 ? (
                      <div className="py-6 text-center text-slate-450 border border-slate-200 border-dashed rounded bg-white font-sans text-[10px]">
                        No low-stock items registered. Add manual entries or adjust counts below.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-300 text-[9px] text-slate-400 uppercase font-mono bg-slate-100">
                              <th className="p-1 px-2 font-bold select-none">SKU ID</th>
                              <th className="p-1 font-bold select-none">ITEM DESCRIPTION</th>
                              <th className="p-1 text-center font-bold select-none">STK / MIN</th>
                              <th className="p-1 text-center font-bold select-none w-20">ORDER QTY</th>
                              <th className="p-1 text-right font-bold select-none">UNIT COST</th>
                              <th className="p-1 text-right font-bold select-none">TOTAL</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-150">
                            {lowStockItems.map(item => {
                              const qty = poItems[item.id] !== undefined ? poItems[item.id] : 5;
                              const cost = item.costPerUnit || 12.50;
                              const total = qty * cost;

                              return (
                                <tr key={item.id} className="hover:bg-slate-100/60 font-mono text-[10px]">
                                  <td className="p-1 px-2 text-slate-500 font-bold">{item.sku}</td>
                                  <td className="p-1 text-slate-800">
                                    <div className="font-bold text-slate-900">{item.name}</div>
                                    <div className="text-[8.5px] text-slate-400 uppercase font-bold">{item.department}</div>
                                  </td>
                                  <td className="p-1 text-center text-slate-500">
                                    <span className="text-red-500 font-bold">{item.stock}</span> / {item.minStockLevel} {item.unit}
                                  </td>
                                  <td className="p-1 text-center">
                                    <input
                                      type="number"
                                      min="0"
                                      value={qty}
                                      onChange={e => {
                                        const val = Math.max(0, parseInt(e.target.value) || 0);
                                        setPoItems({
                                          ...poItems,
                                          [item.id]: val
                                        });
                                      }}
                                      className="w-14 text-center bg-white border border-slate-205 rounded p-0.5 font-bold text-slate-800 focus:ring-1 focus:ring-sky-500 focus:outline-none"
                                    />
                                  </td>
                                  <td className="p-1 text-right text-slate-500">${cost.toFixed(2)}</td>
                                  <td className="p-1 text-right font-bold text-slate-900">${total.toFixed(2)}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Calculations summary row */}
                  <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-start justify-between gap-3 font-mono">
                    <div className="space-y-1 sm:max-w-xs text-[9px] leading-normal flex-1">
                      <span className="text-slate-400 font-bold uppercase text-[8.5px] block">Procurement instructions:</span>
                      <textarea
                        value={poNotes}
                        onChange={e => setPoNotes(e.target.value)}
                        className="w-full bg-white border border-slate-205 rounded p-1.5 font-sans h-12 focus:outline-none focus:border-slate-400 text-[9.5px]"
                        placeholder="Add custom supplier guidelines..."
                      />
                    </div>

                    <div className="bg-slate-100/80 p-3 rounded border border-slate-200 flex flex-col justify-between font-mono space-y-1.5 w-full sm:w-56 text-right self-end sm:self-start shrink-0">
                      <div className="flex justify-between items-center text-[9px] text-slate-450 uppercase font-bold">
                        <span>Items Count:</span>
                        <span className="text-slate-700">{lowStockItems.length} SKUs</span>
                      </div>
                      <div className="flex justify-between items-center text-[9px] text-slate-450 uppercase font-bold">
                        <span>Units Total:</span>
                        <span className="text-slate-700">
                          {(Object.values(poItems) as number[]).reduce((acc: number, v: number) => acc + v, 0)} Units
                        </span>
                      </div>
                      <div className="border-t border-dashed border-slate-300 my-1"></div>
                      <div className="flex justify-between items-center text-xs font-bold text-slate-900">
                        <span>EST. PO TOTAL:</span>
                        <span className="text-sky-700">
                          ${lowStockItems.reduce((acc, item) => {
                            const qty = poItems[item.id] !== undefined ? (poItems[item.id] as number) : 5;
                            const cost = item.costPerUnit || 12.50;
                            return acc + (qty * cost);
                          }, 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>

                </div>

                {/* Tactical Action Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-150">
                  <span className="text-[9px] text-slate-450 font-mono italic max-w-sm text-left">
                    * Submitting is an authoritative transaction that updates Crescent inventories and logs a persistent digital receipt.
                  </span>

                  <div className="flex items-center gap-2 self-end sm:self-auto uppercase tracking-wider text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setShowPurchaseOrder(false)}
                      className="px-4 py-2 hover:bg-slate-50 border border-slate-205 text-slate-600 rounded transition-all cursor-pointer"
                    >
                      Close Draft
                    </button>
                    <button
                      type="button"
                      onClick={handleDispatchPurchaseOrder}
                      disabled={(Object.values(poItems) as number[]).reduce((acc: number, v: number) => acc + v, 0) <= 0}
                      className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded transition-all cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Dispatch & Update Stock
                    </button>
                  </div>
                </div>

              </div>
            )}

          </div>
        </div>
      )}

    </div>
  );
}
