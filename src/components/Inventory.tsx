import React, { useState } from 'react';
import Pagination, { usePagination } from './Pagination';
import ViewToggle, { useViewMode } from './ViewToggle';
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
  FolderOpen,
  Trash2
} from 'lucide-react';
import { InventoryItem, InventoryDepartment, OperationalRole, POSOrder } from '../types';
import { uid } from '../utils';
import { canDeleteInventory } from '../permissions';
import InventoryImport from './InventoryImport';

interface InventoryProps {
  inventory: InventoryItem[];
  orders?: POSOrder[];
  role: OperationalRole;
  onUpdateStock: (id: string, amount: number) => void;
  onAddInventoryItem: (item: InventoryItem) => void;
  onDeleteInventoryItem: (id: string) => void;
  onAddMessage: (msg: string) => void;
  posLinkedIds: Set<string>;
  sellingPrices: Record<string, number[]>; // USD menu prices of the items sold from each stock item
  onImportInventory: (added: InventoryItem[], updated: InventoryItem[], fileName: string) => void;
}

const DEPT_COLORS: Record<string, string> = {
  Restaurant: 'border-t-orange-500 from-orange-50',
  Cafe: 'border-t-amber-500 from-amber-50',
  Butchery: 'border-t-rose-500 from-rose-50',
  Conferencing: 'border-t-violet-500 from-violet-50',
  Pool: 'border-t-sky-500 from-sky-50',
  Boma: 'border-t-red-500 from-red-50',
  'Mini Island': 'border-t-emerald-500 from-emerald-50',
};

// One price, a range when several menu items sell from the same stock item, or a dash when none does
const sellingPriceText = (prices?: number[]) => {
  if (!prices?.length) return <span className="text-slate-400" title="Not on the menu">—</span>;
  const lo = Math.min(...prices), hi = Math.max(...prices);
  return lo === hi ? `$${lo.toFixed(2)}` : `$${lo.toFixed(2)} – $${hi.toFixed(2)}`;
};

export default function Inventory({ 
  inventory, 
  orders = [],
  role, 
  onUpdateStock, 
  onAddInventoryItem, 
  onDeleteInventoryItem,
  onAddMessage,
  posLinkedIds,
  sellingPrices,
  onImportInventory
}: InventoryProps) {
  // Deleting is permanent, so it asks first, and an item that a menu item sells from cannot be deleted
  const canDelete = canDeleteInventory(role);
  const deleteButton = (item: InventoryItem) => {
    const onMenu = posLinkedIds.has(item.id);
    return (
      <button
        type="button"
        disabled={onMenu}
        title={onMenu ? 'A menu item sells from this stock item. Remove it from the menu first.' : `Delete ${item.name}`}
        aria-label={`Delete ${item.name}`}
        onClick={() => {
          const left = item.stock > 0 ? ` It still has ${item.stock} ${item.unit} in stock, which will no longer be counted.` : '';
          if (!window.confirm(`Delete "${item.name}" (${item.sku}) from inventory?${left} Past deliveries and sales keep their records. This cannot be undone.`)) return;
          onDeleteInventoryItem(item.id);
          onAddMessage(`Deleted ${item.name} from inventory.`);
        }}
        className="text-[11px] font-bold inline-flex items-center gap-1 px-1.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
      >
        <Trash2 className="h-3 w-3" /> Delete
      </button>
    );
  };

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
  const [viewMode, setViewMode] = useViewMode('crescent_view_inventory');
  const [activeTab, setActiveTab] = useState<InventoryDepartment | 'ALL'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [supplierFilter, setSupplierFilter] = useState('All');
  const [stockStatusFilter, setStockStatusFilter] = useState('All');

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
      id: uid('INV'),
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
  // Live search & filters (same pattern as the Dashboard roster):
  // Department, Supplier (stands in for Facility/Suite) and stock Status
  const DEPARTMENTS: InventoryDepartment[] = ['Restaurant', 'Cafe', 'Butchery', 'Conferencing', 'Boma', 'Mini Island', 'General Housekeeping'];
  const supplierOptions = Array.from(new Set(
    inventory.filter(i => activeTab === 'ALL' || i.department === activeTab).map(i => i.supplier)
  )).sort();
  const stockStatus = (i: InventoryItem) => i.stock <= 0 ? 'Out of stock' : i.stock <= i.minStockLevel ? 'Critical' : 'Healthy';
  const isFiltering = searchTerm.trim() !== '' || activeTab !== 'ALL' || supplierFilter !== 'All' || stockStatusFilter !== 'All';
  const clearFilters = () => { setSearchTerm(''); setActiveTab('ALL'); setSupplierFilter('All'); setStockStatusFilter('All'); };
  const selectCls = (active: boolean) =>
    `text-sm py-2 px-2.5 rounded-lg border cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-300 ${active ? 'border-emerald-400 bg-emerald-50 text-emerald-700 font-medium' : 'border-slate-200 bg-white text-slate-700'}`;

  const filteredItems = inventory.filter(item => {
    const q = searchTerm.trim().toLowerCase();
    const status = stockStatus(item);
    const matchesDept = activeTab === 'ALL' || item.department === activeTab;
    const matchesSupplier = supplierFilter === 'All' || item.supplier === supplierFilter;
    const matchesStatus = stockStatusFilter === 'All'
      || (stockStatusFilter === 'Critical' ? status !== 'Healthy' : status === stockStatusFilter);
    const matchesSearch = !q || [item.name, item.sku, item.supplier, item.department, item.unit, status]
      .some(v => (v || '').toLowerCase().includes(q));
    return matchesDept && matchesSupplier && matchesStatus && matchesSearch;
  });

  const pg = usePagination(filteredItems, [activeTab, supplierFilter, stockStatusFilter, searchTerm].join('|'), 'crescent_pagesize_inventory');

  return (
    <div className="space-y-4">
      
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 border-b-4 border-gold-300 text-white shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white">Supply Chain & Inventory Registry</h2>
          <p className="text-sm text-white/85">Real-time stock management & strategic division depletion trackers</p>
        </div>

        {role !== 'Receptionist' && role !== 'Butler/Events' && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              onClick={handleOpenPurchaseOrder}
              className="flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs px-3 py-1.5 rounded-lg transition-all font-bold whitespace-nowrap cursor-pointer shadow-xs border border-sky-550 active:scale-95"
            >
              <span>🧾</span> Generate Purchase Order ({lowStockItems.length})
            </button>
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-2.5 py-1.5 rounded-lg transition-all font-bold whitespace-nowrap cursor-pointer"
            >
              {showAddForm ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
              {showAddForm ? 'Cancel Creation' : 'Add Strategic SKU'}
            </button>
            <InventoryImport inventory={inventory} posLinkedIds={posLinkedIds} onImport={onImportInventory} />
          </div>
        )}
      </div>

      {/* Add New SKU Form */}
      {showAddForm && (
        <form onSubmit={handleAddNewItem} className="bg-white p-3.5 rounded-lg border border-emerald-600/30 shadow-xs space-y-4 animate-fade-in">
          <div className="flex items-center gap-1.5 pb-2 border-b border-slate-100">
            <Package className="h-4 w-4 text-emerald-600" />
            <h3 className="text-xs font-bold text-slate-900">Add New Inventory Asset</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Item Name */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Asset Desc. Name <span className="text-red-500">*</span></label>
              <input 
                type="text" 
                value={itemName} 
                onChange={e => setItemName(e.target.value)}
                placeholder="e.g. Kobe Beef Ribeye Select" 
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                required
              />
            </div>

            {/* SKU ID */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">SKU Identifier <span className="text-red-500">*</span></label>
              <input 
                type="text" 
                value={sku} 
                onChange={e => setSku(e.target.value)}
                placeholder="REST-KOBE-STEAK" 
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                required
              />
            </div>

            {/* Department */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Corporate Division</label>
              <select 
                value={dept}
                onChange={e => setDept(e.target.value as InventoryDepartment)}
                className="w-full text-xs px-2 py-1.5 rounded-lg border border-slate-205 bg-slate-50/50 focus:outline-none focus:border-slate-400"
              >
                <option value="Restaurant">Restaurant (Main Kitchen)</option>
                <option value="Cafe">Cafe (Barista Bar)</option>
                <option value="Butchery">The Butchery Retail</option>
                <option value="Conferencing">Conferencing Accessories</option>
                <option value="Boma">Boma</option>
                <option value="Mini Island">Mini Island</option>
                <option value="General Housekeeping">General Housekeeping Supplies</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {/* Initial Stock */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Opening Stock Qty <span className="text-red-500">*</span></label>
              <input 
                type="number" 
                step="0.1"
                value={initialStock} 
                onChange={e => setInitialStock(e.target.value)}
                placeholder="e.g. 50.0" 
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                required
              />
            </div>

            {/* Minimum Stock Limit */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Alert Floor Trigger <span className="text-red-500">*</span></label>
              <input 
                type="number" 
                step="0.1"
                value={minStock} 
                onChange={e => setMinStock(e.target.value)}
                placeholder="e.g. 10.0" 
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-205 focus:outline-none focus:border-slate-400 bg-slate-50/50"
                required
              />
            </div>

            {/* Unit Measure */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Unit Measure</label>
              <select 
                value={unit}
                onChange={e => setUnit(e.target.value)}
                className="w-full text-xs px-2 py-1.5 rounded-lg border border-slate-205 bg-slate-50/50 focus:outline-none"
              >
                <option value="kgs">kgs (Kilograms)</option>
                <option value="liters">liters (Volume)</option>
                <option value="bottles">bottles (Beverages)</option>
                <option value="boxes">boxes (Stationery)</option>
                <option value="cases">cases (Wholesale packages)</option>
              </select>
            </div>

            {/* Unit cost USD */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 block">Cost Base (USD) <span className="text-red-500">*</span></label>
              <input 
                type="number" 
                step="0.01"
                value={cost} 
                onChange={e => setCost(e.target.value)}
                placeholder="22.50" 
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-205 focus:outline-none bg-slate-50/50"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-500 block font-bold">Supply Source Partner Vendor</label>
            <input 
              type="text" 
              value={supplier} 
              onChange={e => setSupplier(e.target.value)}
              placeholder="e.g. Kobe Selections Ltd" 
              className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-205 focus:outline-none bg-slate-50/50"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-205 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="text-xs font-bold tracking-tight bg-emerald-600 border border-slate-950 hover:bg-slate-800 text-white px-4 py-1.5 rounded-lg cursor-pointer"
            >
              Commit SKU & Register Alert
            </button>
          </div>
        </form>
      )}

      {/* Live search & filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-sm space-y-2">
        <div className="space-y-2">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-emerald-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search item, SKU, supplier..."
              className="w-full text-sm pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-gradient-to-r from-emerald-50/60 to-white focus:outline-none focus:ring-2 focus:ring-emerald-300"
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} className="absolute right-2 top-2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer" title="Clear search">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={activeTab}
            onChange={e => { setActiveTab(e.target.value as InventoryDepartment | 'ALL'); setSupplierFilter('All'); }}
            className={`${selectCls(activeTab !== 'ALL')} min-w-0`}
            title="Department"
          >
            <option value="ALL">All departments</option>
            {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={supplierFilter} onChange={e => setSupplierFilter(e.target.value)} className={`${selectCls(supplierFilter !== 'All')} min-w-0`} title="Supplier">
            <option value="All">All suppliers</option>
            {supplierOptions.map(sup => <option key={sup} value={sup}>{sup}</option>)}
          </select>
          <select value={stockStatusFilter} onChange={e => setStockStatusFilter(e.target.value)} className={`${selectCls(stockStatusFilter !== 'All')} min-w-0`} title="Stock status">
            <option value="All">All stock levels</option>
            <option value="Healthy">Healthy</option>
            <option value="Critical">Critical (at/below minimum)</option>
            <option value="Out of stock">Out of stock</option>
          </select>
          </div>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Showing <strong className="text-slate-800">{filteredItems.length}</strong> of {inventory.length} items</span>
          <div className="flex items-center gap-3">
            {isFiltering && (
              <button onClick={clearFilters} className="text-emerald-600 hover:text-emerald-800 font-semibold cursor-pointer">Clear filters</button>
            )}
            <ViewToggle mode={viewMode} onChange={setViewMode} />
          </div>
        </div>
      </div>

      {/* Grid of stock items */}
      {filteredItems.length === 0 ? (
        <div className="bg-white py-12 text-center border rounded-lg border-dashed border-slate-205 text-slate-400 animate-fade-in">
          <FolderOpen className="h-8 w-8 text-slate-300 mx-auto mb-2" />
          <h4 className="font-bold text-slate-800 text-xs">No Inventory SKUs Located</h4>
          <p className="text-xs text-slate-400 mt-0.5">Check search parameters or add a new items to stock above</p>
        </div>
      ) : viewMode === 'list' ? (
        <div className="bg-white rounded-xl border border-slate-200/70 shadow-sm overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Item</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">SKU</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Department</th>
                <th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Supplier</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap text-right">Cost</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap text-right">Selling price</th>
                <th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap text-right">Stock / Min</th><th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">Status</th>
                {role !== 'Receptionist' && <th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap text-right">Quick audit</th>}
                {canDelete && <th className="px-3 py-2 text-[11px] font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap text-right">Delete</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pg.pageItems.map(item => {
                const status = stockStatus(item);
                return (
                  <tr key={item.id} className={status === 'Healthy' ? 'hover:bg-slate-50' : 'bg-rose-50/50 hover:bg-rose-50'}>
                    <td className="px-3 py-2 font-bold text-slate-900">{item.name}</td>
                    <td className="px-3 py-2 text-slate-500 select-all whitespace-nowrap">{item.sku}</td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{item.department}</td>
                    <td className="px-3 py-2 text-slate-600">{item.supplier}</td>
                    <td className="px-3 py-2 text-right text-slate-700">${item.unitCostUSD.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right text-slate-700 whitespace-nowrap">{sellingPriceText(sellingPrices[item.id])}</td>
                    <td className={`px-3 py-2 text-right font-bold whitespace-nowrap ${status === 'Healthy' ? 'text-slate-800' : 'text-red-600'}`}>{item.stock} / {item.minStockLevel} {item.unit}</td>
                    <td className="px-3 py-2">
                      <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-lg border whitespace-nowrap ${status === 'Healthy' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : status === 'Critical' ? 'bg-amber-50 text-amber-700 border-amber-100' : 'bg-red-50 text-red-700 border-red-100'}`}>{status}</span>
                    </td>
                    {role !== 'Receptionist' && (
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <button
                          onClick={() => { if (item.stock > 0) { onUpdateStock(item.id, -1); onAddMessage(`Manually audited ${item.name} stock level decreased.`); } }}
                          className="text-[11px] border border-slate-200 font-bold px-1.5 py-1 rounded-lg hover:bg-slate-50 text-slate-600 cursor-pointer mr-1"
                        >-1</button>
                        <button
                          onClick={() => { onUpdateStock(item.id, 5); onAddMessage(`Intake order registered! Stock for ${item.name} increased by 5.`); }}
                          className="text-[11px] font-bold bg-emerald-600 text-white px-2 py-1 rounded-lg hover:bg-emerald-700 cursor-pointer"
                        >+5</button>
                      </td>
                    )}
                    {canDelete && <td className="px-3 py-2 text-right">{deleteButton(item)}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {pg.pageItems.map(item => {
            const isCritical = item.stock <= item.minStockLevel;
            const percentage = Math.min((item.stock / (item.minStockLevel * 2.5)) * 100, 100);

            return (
              <div 
                key={item.id} 
                className={`p-4 rounded-xl border border-t-4 transition-all duration-300 flex flex-col justify-between gap-3 shadow-sm hover:shadow-md bg-gradient-to-br to-white ${isCritical ? 'border-t-rose-500 border-rose-200 from-rose-50' : (DEPT_COLORS[item.department] || 'border-t-slate-300 from-slate-50') + ' border-slate-200/70'}`}
              >
                
                {/* Upper particulars */}
                <div className="space-y-2">
                  <div className="flex justify-between items-start gap-3">
                    <div className="space-y-0.5">
                      <span className={`inline-flex text-[11px] font-bold px-1.5 py-0.2 rounded-lg ${
                        item.department === 'Restaurant' ? 'bg-amber-50 text-amber-800 border border-amber-100/60' :
                        item.department === 'Cafe' ? 'bg-orange-50 text-orange-900 border border-orange-100/60' :
                        item.department === 'Butchery' ? 'bg-rose-50 text-rose-800 border border-rose-100/60' :
                        'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}>
                        {item.department}
                      </span>
                      <h3 className="text-xs font-bold text-slate-900 mt-1 lines-clamp-1 leading-tight">{item.name}</h3>
                      <p className="text-[11px] text-slate-455 select-all">SKU ID: {item.sku}</p>
                    </div>

                    {isCritical && (
                      <span className="text-[11px] font-bold text-red-655 bg-red-50 border border-red-100 px-1.5 py-0.5 rounded-lg flex items-center gap-0.5">
                        <AlertTriangle className="h-2.5 w-2.5" /> Reorder ASAP
                      </span>
                    )}
                  </div>

                  {/* Supplier section */}
                  <div className="grid grid-cols-2 p-2 bg-slate-50/70 rounded-lg border border-slate-150/40 text-xs gap-2">
                    <div>
                      <span className="text-slate-405 block text-[11px] font-bold text-slate-455">Supply Partner:</span>
                      <span className="text-slate-705 font-bold truncate block select-all">{item.supplier}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-405 block text-[11px] font-bold text-slate-455">Cost Base:</span>
                      <span className="text-slate-705 font-bold block">${item.unitCostUSD.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {/* Progress stock meter */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-455">Stock Level:</span>
                    <span className={`font-bold ${isCritical ? 'text-red-655' : 'text-slate-800'}`}>
                      {item.stock} / {item.minStockLevel} {item.unit}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-120 rounded-lg overflow-hidden">
                    <div 
                      className={`h-full rounded-lg transition-all duration-500 ${
                        isCritical ? 'bg-red-500' : 'bg-emerald-600'
                      }`} 
                      style={{ width: `${percentage}%` }}
                    ></div>
                  </div>
                </div>

                {/* Stock Adjustment controller */}
                {role !== 'Receptionist' && (
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-150/60 justify-between">
                    <span className="text-[11px] text-slate-405 font-bold">Quick Auditing:</span>
                    <div className="flex items-center gap-1">
                      <button 
                        onClick={() => {
                          if (item.stock > 0) {
                            onUpdateStock(item.id, -1);
                            onAddMessage(`Manually audited ${item.name} stock level decreased.`);
                          }
                        }}
                        className="text-[11px] border border-slate-205 font-bold px-1.5 py-1 rounded-lg hover:bg-slate-50 text-slate-655 cursor-pointer"
                      >
                        -1 {item.unit}
                      </button>
                      <button 
                        onClick={() => {
                          onUpdateStock(item.id, 5);
                          onAddMessage(`Intake order registered! Stock for ${item.name} increased by 5.`);
                        }}
                        className="text-[11px] tracking-tight font-bold bg-emerald-600 text-white px-2 py-1 rounded-lg hover:bg-slate-800 flex items-center gap-0.5 cursor-pointer"
                      >
                        <RefreshCw className="h-2.5 w-2.5 text-emerald-400" /> Delivery +5
                      </button>
                    </div>
                  </div>
                )}

                {canDelete && <div className="flex justify-end">{deleteButton(item)}</div>}

              </div>
            );
          })}
        </div>
      )}

      <Pagination page={pg.page} totalPages={pg.totalPages} pageSize={pg.pageSize} total={pg.total}
        onPageChange={pg.setPage} onPageSizeChange={pg.setPageSize} label="SKUs" />

      {/* 🧾 PURCHASE ORDER MODAL */}
      {showPurchaseOrder && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-lg max-w-3xl w-full shadow-2xl flex flex-col max-h-[90vh] overflow-hidden text-slate-800 text-[11px] animate-in fade-in zoom-in-95 duration-250">
            {/* PO Header */}
            <div className="bg-emerald-600 text-white p-4 flex justify-between items-center shrink-0">
              <div className="space-y-1">
                <span className="bg-sky-500/20 text-sky-300 text-[11px] font-bold px-1.5 py-0.5 rounded-lg border border-sky-500/20 leading-none block w-max">
                  Draft Purchase Order
                </span>
                <h3 className="text-xs font-bold text-white">
                  Corporate Procurement Portal
                </h3>
              </div>
              <button 
                onClick={() => setShowPurchaseOrder(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-all cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Success State Overlay */}
            {poSuccess ? (
              <div className="flex-1 flex flex-col items-center justify-center py-16 px-4 text-center space-y-3">
                <div className="h-12 w-12 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600">
                  <Check className="h-6 w-6 stroke-[3]" />
                </div>
                <h4 className="text-sm font-bold text-slate-900">Purchase Order Dispatched</h4>
                <p className="text-slate-500 text-xs max-w-[340px] leading-relaxed font-sans">
                  PO {poId} has been successfully registered with {poSupplier}. All low-stock inventory entries have been updated and refloored.
                </p>
                <div className="bg-slate-50 border border-slate-150 p-2.5 rounded-lg text-[11px] text-slate-450 max-w-[280px]">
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
                      <h4 className="text-xs font-bold text-slate-900">THE CRESCENT RESORT & VILLAS</h4>
                      <p className="text-[11px] text-slate-500">Supply Chain & Operations Division</p>
                      <p className="text-[11px] text-slate-500 font-sans">100 Luxury Crescent Drive, Lagoon Coastal Bay</p>
                    </div>
                    <div className="text-right font-bold space-y-0.5 sm:text-right">
                      <div className="text-xs text-sky-700">PURCHASE ORDER</div>
                      <div className="text-slate-450 text-[11px]">PO NUMBER: <span className="text-slate-800">{poId}</span></div>
                      <div className="text-slate-450 text-[11px]">DATE: <span className="text-slate-800">JUNE 20, 2026</span></div>
                    </div>
                  </div>

                  {/* Shipment & Vendor Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[11px] leading-normal pb-3 border-b border-slate-200">
                    <div className="space-y-1.5">
                      <span className="text-slate-400 font-bold text-[11px] block">1. TARGET SUPPLIER / VENDOR:</span>
                      <select 
                        value={poSupplier}
                        onChange={e => setPoSupplier(e.target.value)}
                        className="w-full bg-white border border-slate-205 rounded-lg p-1 text-xs focus:outline-none focus:border-slate-400 font-bold text-slate-800"
                      >
                        <option value="Crescent Luxury Foodstuffs & Linens Ltd.">Crescent Luxury Foodstuffs & Linens Ltd.</option>
                        <option value="Global Oceanic Wholesalers Inc.">Global Oceanic Wholesalers Inc.</option>
                        <option value="Sovereign Beverage & Pantry Co.">Sovereign Beverage & Pantry Co.</option>
                        <option value="Elite Spa and Housekeeping Products v2.0">Elite Spa and Housekeeping Products v2.0</option>
                      </select>
                      <p className="text-slate-500 font-sans">Specialized corporate partner for premium hospitality assets.</p>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-slate-400 font-bold text-[11px] block">2. PROCUREMENT PARAMS:</span>
                      <div><strong>SHIPPING VIA:</strong> Priority Coastal Cold Freight</div>
                      <div><strong>PAYMENT TERMS:</strong> NET 30 (Corporate accounts)</div>
                      <div><strong>AUTHORIZED BY:</strong> Head of Operations ({role})</div>
                    </div>
                  </div>

                  {/* Line Items Table */}
                  <div className="space-y-2">
                    <span className="text-slate-400 font-bold text-[11px] block">3. DRAFT LINE ITEMS:</span>
                    
                    {lowStockItems.length === 0 ? (
                      <div className="py-6 text-center text-slate-450 border border-slate-200 border-dashed rounded-lg bg-white font-sans text-xs">
                        No low-stock items registered. Add manual entries or adjust counts below.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-300 text-[11px] text-slate-400 bg-slate-100">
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
                                <tr key={item.id} className="hover:bg-slate-100/60 text-xs">
                                  <td className="p-1 px-2 text-slate-500 font-bold">{item.sku}</td>
                                  <td className="p-1 text-slate-800">
                                    <div className="font-bold text-slate-900">{item.name}</div>
                                    <div className="text-[11px] text-slate-400 font-bold">{item.department}</div>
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
                                      className="w-14 text-center bg-white border border-slate-205 rounded-lg p-0.5 font-bold text-slate-800 focus:ring-1 focus:ring-sky-500 focus:outline-none"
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
                  <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 sm:max-w-xs text-[11px] leading-normal flex-1">
                      <span className="text-slate-400 font-bold text-[11px] block">Procurement instructions:</span>
                      <textarea
                        value={poNotes}
                        onChange={e => setPoNotes(e.target.value)}
                        className="w-full bg-white border border-slate-205 rounded-lg p-1.5 font-sans h-12 focus:outline-none focus:border-slate-400 text-[11px]"
                        placeholder="Add custom supplier guidelines..."
                      />
                    </div>

                    <div className="bg-slate-100/80 p-3 rounded-xl border border-slate-200/70 shadow-sm flex flex-col justify-between space-y-1.5 w-full sm:w-56 text-right self-end sm:self-start shrink-0">
                      <div className="flex justify-between items-center text-[11px] text-slate-450 font-bold">
                        <span>Items Count:</span>
                        <span className="text-slate-700">{lowStockItems.length} SKUs</span>
                      </div>
                      <div className="flex justify-between items-center text-[11px] text-slate-450 font-bold">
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
                  <span className="text-[11px] text-slate-450 italic max-w-sm text-left">
                    * Submitting is an authoritative transaction that updates Crescent inventories and logs a persistent digital receipt.
                  </span>

                  <div className="flex items-center gap-2 self-end sm:self-auto text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setShowPurchaseOrder(false)}
                      className="px-4 py-2 hover:bg-slate-50 border border-slate-205 text-slate-600 rounded-lg transition-all cursor-pointer"
                    >
                      Close Draft
                    </button>
                    <button
                      type="button"
                      onClick={handleDispatchPurchaseOrder}
                      disabled={(Object.values(poItems) as number[]).reduce((acc: number, v: number) => acc + v, 0) <= 0}
                      className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-all cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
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
