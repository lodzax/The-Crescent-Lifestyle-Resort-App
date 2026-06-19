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
import { InventoryItem, InventoryDepartment, OperationalRole } from '../types';

interface InventoryProps {
  inventory: InventoryItem[];
  role: OperationalRole;
  onUpdateStock: (id: string, amount: number) => void;
  onAddInventoryItem: (item: InventoryItem) => void;
  onAddMessage: (msg: string) => void;
}

export default function Inventory({ 
  inventory, 
  role, 
  onUpdateStock, 
  onAddInventoryItem, 
  onAddMessage 
}: InventoryProps) {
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
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-mono px-2.5 py-1.5 rounded transition-all font-bold whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            {showAddForm ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            {showAddForm ? 'Cancel Creation' : 'Add Strategic SKU'}
          </button>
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

    </div>
  );
}
