import { CustomCurrency, customRates } from './currencies';
import { 
  GuestBooking, 
  InventoryItem, 
  POSItem, 
  POSOrder, 
  StaffSchedule, 
  BillingInvoice, 
  CurrencyRate,
  CurrencyType,
  AuditLog
} from './types';

// Currencies
// Older saved data stored payoutAmount as the booking total converted into the charged currency,
// instead of the USD amount actually paid. Detect that and rebuild the paid amount from paidStatus.
export function normalizeBookingPayout<T extends { totalPriceUSD: number; currencyCharged: any; payoutAmount: number; paidStatus?: string }>(b: T): T {
  const rate = CURRIC_RATES.find(r => r.code === b.currencyCharged)?.rate ?? 1;
  const convertedTotal = parseFloat((b.totalPriceUSD * rate).toFixed(2));
  const looksConverted = rate !== 1 && Math.abs((b.payoutAmount || 0) - convertedTotal) < 0.01;
  if (!looksConverted) return b;
  const paid = b.paidStatus === 'Paid' ? b.totalPriceUSD : b.paidStatus === 'Partial' ? parseFloat((b.totalPriceUSD / 2).toFixed(2)) : 0;
  return { ...b, payoutAmount: paid };
}

export const CURRIC_RATES: CurrencyRate[] = [
  { code: 'USD', symbol: '$', rate: 1.0, name: 'US Dollar' },
  { code: 'EUR', symbol: '€', rate: 0.92, name: 'Euro' },
  { code: 'GBP', symbol: '£', rate: 0.78, name: 'British Pound' },
  { code: 'KES', symbol: 'KSh', rate: 129.5, name: 'Kenyan Shilling' },
  { code: 'ZAR', symbol: 'R', rate: 18.2, name: 'South African Rand' }
];

// Rand and Pula rates come from Admin > Settings. A currency without a rate is not offered.
export function currencyRates(settings: { zarRate: number; bwpRate: number; currencies?: CustomCurrency[] }): CurrencyRate[] {
  const { add, hide } = customRates(settings);
  const added = new Set(add.map(r => r.code));
  return [
    ...CURRIC_RATES.filter(r => r.code !== 'ZAR' && !added.has(r.code) && !hide.includes(r.code)),
    { code: 'ZAR', symbol: 'R', rate: settings.zarRate, name: 'South African Rand' },
    { code: 'BWP', symbol: 'P', rate: settings.bwpRate, name: 'Botswana Pula' },
    ...add,
  ].filter(r => r.rate > 0);
}

// null when no rate is set for the currency, so nothing is shown rather than a wrong figure
export function convertCurrency(amountUSD: number, target: CurrencyType, rates: CurrencyRate[]): { amount: number, symbol: string } | null {
  const rateObj = rates.find(r => r.code === target);
  return rateObj ? { amount: parseFloat((amountUSD * rateObj.rate).toFixed(2)), symbol: rateObj.symbol } : null;
}

// Initial Mock Bookings
export const INITIAL_BOOKINGS: GuestBooking[] = [
  {
    id: 'B001',
    guestName: 'Archibald Sterling',
    guestEmail: 'archibald.s@sterlinggroup.com',
    guestPhone: '+1 (555) 019-2834',
    bookingType: 'Accommodation',
    details: 'Royal Crescent Suite 101 (Ocean View)',
    startDate: '2026-06-18',
    endDate: '2026-06-25',
    status: 'Confirmed',
    totalPriceUSD: 2450.00,
    currencyCharged: 'USD',
    payoutAmount: 2450.00,
    paidStatus: 'Paid',
    assignedStaffId: 'S003',
    timestamp: '2026-06-15T14:32:00Z'
  },
  {
    id: 'B002',
    guestName: 'Victoria & Montgomery Wedding',
    guestEmail: 'victoria.giles@outlook.com',
    guestPhone: '+44 7911 123456',
    bookingType: 'Weddings',
    details: 'Main Lakeside Pavilion & Grand Ballroom',
    startDate: '2026-06-20',
    endDate: '2026-06-21',
    status: 'Confirmed',
    totalPriceUSD: 14800.00,
    currencyCharged: 'GBP',
    payoutAmount: 7400.00,
    paidStatus: 'Partial',
    assignedStaffId: 'S001',
    timestamp: '2025-11-12T09:15:00Z'
  },
  {
    id: 'B003',
    guestName: 'Quantum Tech Executive Retreat',
    guestEmail: 'events@quantumtech.io',
    guestPhone: '+1 (415) 880-9912',
    bookingType: 'Conferencing',
    details: 'Executive Conference Room 3 & Catering Pack',
    startDate: '2026-06-22',
    endDate: '2026-06-24',
    status: 'Confirmed',
    totalPriceUSD: 5200.00,
    currencyCharged: 'USD',
    payoutAmount: 5200.00,
    paidStatus: 'Paid',
    assignedStaffId: 'S002',
    timestamp: '2026-06-01T10:45:00Z'
  },
  {
    id: 'B004',
    guestName: 'Clarissa Montgomery',
    guestEmail: 'clarissa.m@fashionmag.fr',
    guestPhone: '+33 6 5554 3210',
    bookingType: 'Photo Shoot',
    details: 'Infinity Pool & Sunset Crescent Gardens',
    startDate: '2026-06-19',
    endDate: '2026-06-19',
    status: 'Confirmed',
    totalPriceUSD: 1200.00,
    currencyCharged: 'EUR',
    payoutAmount: 1200.00,
    paidStatus: 'Paid',
    assignedStaffId: 'S004',
    timestamp: '2026-06-10T16:00:00Z'
  },
  {
    id: 'B005',
    guestName: 'Eleanor Vance Birthday bash',
    guestEmail: 'evance99@gmail.com',
    guestPhone: '+27 82 123 4567',
    bookingType: 'Parties',
    details: 'Sunset Pier BBQ Deck & Deck Jacuzzi',
    startDate: '2026-06-26',
    endDate: '2026-06-27',
    status: 'Pending',
    totalPriceUSD: 3800.00,
    currencyCharged: 'ZAR',
    payoutAmount: 0,
    paidStatus: 'Unpaid',
    assignedStaffId: 'S001',
    timestamp: '2026-06-17T11:22:00Z'
  },
  {
    id: 'B006',
    guestName: 'Liam Henderson Dinner Party',
    guestEmail: 'liam.h@hendersonbuilders.co.ke',
    guestPhone: '+254 712 345678',
    bookingType: 'Meals',
    details: 'Private Chef Table - Cliffside Restaurant',
    startDate: '2026-06-19',
    endDate: '2026-06-19',
    status: 'Confirmed',
    totalPriceUSD: 850.00,
    currencyCharged: 'KES',
    payoutAmount: 850.00,
    paidStatus: 'Paid',
    assignedStaffId: 'S003',
    timestamp: '2026-06-16T18:40:00Z'
  },
  {
    id: 'B007',
    guestName: 'Lady Genevieve Vane',
    guestEmail: 'genevieve.vane@parliament.uk',
    guestPhone: '+44 7911 889911',
    bookingType: 'Accommodation',
    details: 'Forest Ridge Escapes Chalet 302 (Scenic View)',
    startDate: '2026-06-20',
    endDate: '2026-06-25',
    status: 'Pending',
    totalPriceUSD: 1950.00,
    currencyCharged: 'GBP',
    payoutAmount: 0,
    paidStatus: 'Unpaid',
    assignedStaffId: 'S001',
    timestamp: '2026-06-17T14:32:00Z'
  },
  {
    id: 'B008',
    guestName: 'Sir Roderick Penrose',
    guestEmail: 'roderick@penroseholdings.co.za',
    guestPhone: '+27 82 999 0011',
    bookingType: 'Accommodation',
    details: 'Lakeside Lagoon Villa 202',
    startDate: '2026-06-21',
    endDate: '2026-06-28',
    status: 'Pending',
    totalPriceUSD: 3100.00,
    currencyCharged: 'ZAR',
    payoutAmount: 1550.00,
    paidStatus: 'Partial',
    assignedStaffId: 'S004',
    timestamp: '2026-06-18T09:15:00Z'
  },
  {
    id: 'B009',
    guestName: 'Dr. Evelyn Thorne',
    guestEmail: 'e.thorne@johnhopkins.edu',
    guestPhone: '+1 (555) 754-0012',
    bookingType: 'Accommodation',
    details: 'Palms Oceanside Suite 102',
    startDate: '2026-06-19',
    endDate: '2026-06-24',
    status: 'Pending',
    totalPriceUSD: 2150.00,
    currencyCharged: 'USD',
    payoutAmount: 2150.00,
    paidStatus: 'Paid',
    assignedStaffId: 'S002',
    timestamp: '2026-06-18T10:45:00Z'
  }
];

// Initial Core Inventory Items
const BASE_INVENTORY: InventoryItem[] = [
  // Restaurant Items
  {
    id: 'INV001',
    name: 'Wagyu Ribeye Steak A5 (Direct Import)',
    sku: 'REST-WAGYU-A5',
    department: 'Restaurant',
    stock: 45.5,
    minStockLevel: 10.0,
    unit: 'kgs',
    unitCostUSD: 165.00,
    supplier: 'Kobe Reserve Selections Ltd',
    lastUpdated: '2026-06-18T08:00:00Z'
  },
  {
    id: 'INV002',
    name: 'Dom Pérignon Vintage Champagne Case (6x)',
    sku: 'REST-DOMPER-750',
    department: 'Restaurant',
    stock: 8,
    minStockLevel: 3,
    unit: 'boxes',
    unitCostUSD: 1400.00,
    supplier: 'Moët Hennessy Premium Distributors',
    lastUpdated: '2026-06-17T14:30:00Z'
  },
  {
    id: 'INV003',
    name: 'Truffle Oil Extra Virgin (White)',
    sku: 'REST-TRUF-OIL',
    department: 'Restaurant',
    stock: 12,
    minStockLevel: 4,
    unit: 'liters',
    unitCostUSD: 85.00,
    supplier: 'Tuscany Culinary Importers',
    lastUpdated: '2026-06-15T09:00:00Z'
  },
  // Cafe Items
  {
    id: 'INV004',
    name: 'Geisha Single-Origin Specialty Coffee Beans',
    sku: 'CAFE-GEISHA-BEANS',
    department: 'Cafe',
    stock: 35.0,
    minStockLevel: 8.0,
    unit: 'kgs',
    unitCostUSD: 90.00,
    supplier: 'Panama Estate Growers Co.',
    lastUpdated: '2026-06-19T06:15:00Z'
  },
  {
    id: 'INV005',
    name: 'Fresh Organic Oat Milk (Barista Edition)',
    sku: 'CAFE-OATLY-BAR',
    department: 'Cafe',
    stock: 180,
    minStockLevel: 60,
    unit: 'liters',
    unitCostUSD: 2.10,
    supplier: 'Oatly Global Wholesalers',
    lastUpdated: '2026-06-19T06:15:00Z'
  },
  // Butchery
  {
    id: 'INV006',
    name: 'Organic Grass-Fed Angus Tomahawk Steaks',
    sku: 'BUTCH-ANGUS-TOM',
    department: 'Butchery',
    stock: 112.0,
    minStockLevel: 25.0,
    unit: 'kgs',
    unitCostUSD: 28.50,
    supplier: 'Highland Prime Pastures',
    lastUpdated: '2026-06-18T11:00:00Z'
  },
  {
    id: 'INV007',
    name: 'House Hickory Smoked Premium Bacon Slabs',
    sku: 'BUTCH-HICK-BAC',
    department: 'Butchery',
    stock: 85.0,
    minStockLevel: 20.0,
    unit: 'kgs',
    unitCostUSD: 14.20,
    supplier: 'Highland Prime Pastures',
    lastUpdated: '2026-06-18T11:00:00Z'
  },
  // Conferencing
  {
    id: 'INV008',
    name: 'Conferencing Notebooks, Pens & Lanyards Pack',
    sku: 'CONF-STA-PACK',
    department: 'Conferencing',
    stock: 420,
    minStockLevel: 100,
    unit: 'boxes',
    unitCostUSD: 4.50,
    supplier: 'Apex Corporate Stationers',
    lastUpdated: '2026-06-14T08:00:00Z'
  }
];

// Initial POS Items
const BASE_POS_ITEMS: POSItem[] = [
  // Restaurant
  { id: 'POS001', name: 'Filet Mignon with Truffle Butter', category: 'Main Course', priceUSD: 65.00, department: 'Restaurant', stockId: 'INV001', available: true },
  { id: 'POS002', name: 'Alaskan King Crab Legs', category: 'Main Course', priceUSD: 85.00, department: 'Restaurant', available: true },
  { id: 'POS003', name: 'Crescent Caesar Salad', category: 'Appetizer', priceUSD: 18.00, department: 'Restaurant', available: true },
  { id: 'POS004', name: 'Vintage Bordeaux Glass', category: 'Beverage', priceUSD: 24.00, department: 'Restaurant', available: true },
  { id: 'POS005', name: 'Dom Pérignon Glass', category: 'Beverage', priceUSD: 55.00, department: 'Restaurant', stockId: 'INV002', available: true },
  
  // Cafe
  { id: 'POS006', name: 'Pour-Over Panama Geisha Coffee', category: 'Beverage', priceUSD: 12.00, department: 'Cafe', stockId: 'INV004', available: true },
  { id: 'POS007', name: 'Pistachio Butter Croissant', category: 'Pastry', priceUSD: 8.50, department: 'Cafe', available: true },
  { id: 'POS008', name: 'Iced Matcha Espress Latte', category: 'Beverage', priceUSD: 9.00, department: 'Cafe', stockId: 'INV005', available: true },
  { id: 'POS009', name: 'Smoked Salmon Avocado Sourdough', category: 'Main Course', priceUSD: 22.00, department: 'Cafe', available: true },
  
  // Butchery (Custom cut sales)
  { id: 'POS010', name: 'Dry-Age T-Bone Steaks Premium (Per kg)', category: 'Butchery Meat', priceUSD: 45.00, department: 'Butchery', stockId: 'INV006', available: true },
  { id: 'POS011', name: 'Artisanal Italian Chorizo (Per kg)', category: 'Butchery Meat', priceUSD: 26.00, department: 'Butchery', available: true },
  { id: 'POS012', name: 'Marinated Lamb chops (Per kg)', category: 'Butchery Meat', priceUSD: 38.00, department: 'Butchery', available: true },
  
  // Conferencing Extra add-ons
  { id: 'POS013', name: 'Corporate Hot Lunch Buffet (Per PAX)', category: 'Conferencing Pack', priceUSD: 35.00, department: 'Conferencing', available: true },
  { id: 'POS014', name: 'AV Tech Equipment Hire Daypack', category: 'Conferencing Pack', priceUSD: 250.00, department: 'Conferencing', available: true },

  // Pool
  { id: 'POOL001', name: 'Pool Day Pass - Adult', category: 'Service Package', priceUSD: 10.00, department: 'Pool', available: true },
  { id: 'POOL002', name: 'Pool Day Pass - Child', category: 'Service Package', priceUSD: 6.00, department: 'Pool', available: true },
  { id: 'POOL003', name: 'Poolside Cabana Hire (Per Day)', category: 'Service Package', priceUSD: 25.00, department: 'Pool', available: true },
  { id: 'POOL004', name: 'Poolside Cocktail', category: 'Beverage', priceUSD: 12.00, department: 'Pool', available: true },

  // Boma
  { id: 'BOMA001', name: 'Boma Dinner Buffet (Per PAX)', category: 'Main Course', priceUSD: 40.00, department: 'Boma', available: true },
  { id: 'BOMA002', name: 'Nyama Choma Platter', category: 'Main Course', priceUSD: 55.00, department: 'Boma', available: true },
  { id: 'BOMA003', name: 'Fireside Private Table (Up to 6)', category: 'Service Package', priceUSD: 80.00, department: 'Boma', available: true },
  { id: 'BOMA004', name: 'Traditional Brew Round', category: 'Beverage', priceUSD: 8.00, department: 'Boma', available: true },

  // Mini Island
  { id: 'ISL001', name: 'Island Boat Transfer (Per PAX)', category: 'Service Package', priceUSD: 30.00, department: 'Mini Island', available: true },
  { id: 'ISL002', name: 'Sunset Picnic Package for Two', category: 'Service Package', priceUSD: 120.00, department: 'Mini Island', available: true },
  { id: 'ISL003', name: 'Private Island Day Hire', category: 'Service Package', priceUSD: 500.00, department: 'Mini Island', available: true },
  { id: 'ISL004', name: 'Champagne Picnic Add-on', category: 'Beverage', priceUSD: 75.00, department: 'Mini Island', available: true },

  // Entrance Gate tickets
  { id: 'ENT-ADULT', name: 'Entrance - Adult', category: 'Entrance Fee', priceUSD: 5.00, department: 'Entrance', available: true },
  { id: 'ENT-CHILD', name: 'Entrance - Child (9-17 yrs)', category: 'Entrance Fee', priceUSD: 3.00, department: 'Entrance', available: true },
  { id: 'ENT-UNDER9', name: 'Entrance - Child (under 9)', category: 'Entrance Fee', priceUSD: 0.00, department: 'Entrance', available: true }
];

// Entrance tickets and suite-rate payments are admissions/bookings, not stocked goods.
// Services have nothing to count: everything at the entrance and pool, and any "Service Package" elsewhere
const SERVICE_DEPARTMENTS: string[] = ['Entrance', 'Pool'];
export const isStockTracked = (item: Pick<POSItem, 'id' | 'department' | 'category'>) =>
  !SERVICE_DEPARTMENTS.includes(item.department) && item.category !== 'Service Package' && !item.id.startsWith('ACC-');

// Databases set up earlier still hold stock records for services; they are not part of inventory
export function withoutServiceStock(inventory: InventoryItem[], menu: POSItem[]): InventoryItem[] {
  const stockIds = (items: POSItem[]) => new Set(items.map(i => i.stockId || `INV-${i.id}`));
  const counted = stockIds(menu.filter(isStockTracked));
  const services = stockIds([...INITIAL_POS_ITEMS, ...menu].filter(i => !isStockTracked(i)));
  return inventory.filter(i => i.department !== 'Pool' && (counted.has(i.id) || !services.has(i.id)));
}

// Inventory record that backs a POS item (one stock unit is consumed per unit sold)
export const buildInventoryForPosItem = (item: POSItem, openingStock = 25): InventoryItem => ({
  id: `INV-${item.id}`,
  name: item.name,
  sku: `POS-${item.id}`.toUpperCase(),
  department: item.department as InventoryItem['department'],
  stock: openingStock,
  minStockLevel: Math.max(1, Math.round(openingStock * 0.2)),
  unit: 'units',
  unitCostUSD: Math.round(item.priceUSD * 0.4 * 100) / 100,
  supplier: 'POS Menu (auto-registered)',
  lastUpdated: new Date().toISOString()
});

// Every sellable default POS item links to inventory; missing records are generated.
export const INITIAL_POS_ITEMS: POSItem[] = BASE_POS_ITEMS.map(i =>
  isStockTracked(i) && !i.stockId ? { ...i, stockId: `INV-${i.id}` } : i
);
export const INITIAL_INVENTORY: InventoryItem[] = [
  ...BASE_INVENTORY,
  ...INITIAL_POS_ITEMS.filter(i => i.stockId === `INV-${i.id}`).map(i => buildInventoryForPosItem(i))
];

// Initial POS Active Orders
export const INITIAL_ORDERS: POSOrder[] = [
  {
    id: 'O001',
    orderNumber: 'ORD-20260619-301',
    department: 'Restaurant',
    items: [
      { posItem: INITIAL_POS_ITEMS[0], quantity: 2, notes: 'Medium rare both' },
      { posItem: INITIAL_POS_ITEMS[4], quantity: 1, notes: 'Served pre-chilled' }
    ],
    status: 'Processing',
    tableOrRoom: 'Table 14 - Terrace',
    totalPriceUSD: 185.00,
    guestBookingId: 'B001', // Archibald room billing
    waiterId: 'W04',
    timestamp: '2026-06-19T03:10:00Z'
  },
  {
    id: 'O002',
    orderNumber: 'ORD-20260619-302',
    department: 'Cafe',
    items: [
      { posItem: INITIAL_POS_ITEMS[5], quantity: 3 },
      { posItem: INITIAL_POS_ITEMS[6], quantity: 4 }
    ],
    status: 'Served',
    tableOrRoom: 'Lounge Sofa A',
    totalPriceUSD: 70.00,
    waiterId: 'W08',
    timestamp: '2026-06-19T03:22:00Z'
  }
];

// Initial Roster Sheet
export const INITIAL_STAFF: StaffSchedule[] = [
  { id: 'S001', staffName: 'Clarabel Thornton', role: 'Head Event Planner & Butler', department: 'Events & Weddings', shiftDate: '2026-06-19', shiftType: 'Morning (06:00 - 14:00)', phoneNumber: '+1 (555) 771-4492', hourlyRateUSD: 32.00, hoursLogged: 8, syncStatus: 'Synced' },
  { id: 'S002', staffName: 'Marcus Vance', role: 'Senior Concierge', department: 'Reception', shiftDate: '2026-06-19', shiftType: 'Morning (06:00 - 14:00)', phoneNumber: '+1 (555) 902-1256', hourlyRateUSD: 22.00, hoursLogged: 8, syncStatus: 'Synced' },
  { id: 'S003', staffName: 'Chef Alejandro Ramos', role: 'Executive Head Chef', department: 'Kitchen & Restaurant', shiftDate: '2026-06-19', shiftType: 'Afternoon (14:00 - 22:00)', phoneNumber: '+1 (555) 303-9182', hourlyRateUSD: 45.00, hoursLogged: 6, syncStatus: 'Synced' },
  { id: 'S004', staffName: 'Penelope Chen', role: 'Fine Art Photographer / Liaison', department: 'Marketing & Media', shiftDate: '2026-06-19', shiftType: 'Morning (06:00 - 14:00)', phoneNumber: '+1 (555) 440-1092', hourlyRateUSD: 28.00, hoursLogged: 8, syncStatus: 'Synced' },
  { id: 'S005', staffName: 'David Kiptoo', role: 'Beverage Director & Lead Barista', department: 'Cafe Bar', shiftDate: '2026-06-19', shiftType: 'Afternoon (14:00 - 22:00)', phoneNumber: '+254 700 112233', hourlyRateUSD: 20.00, hoursLogged: 4, syncStatus: 'Synced' },
  { id: 'S006', staffName: 'Harlan Coben', role: 'Master Butcher', department: 'The Crescent Butchery', shiftDate: '2026-06-19', shiftType: 'Morning (06:00 - 14:00)', phoneNumber: '+1 (555) 606-2525', hourlyRateUSD: 26.00, hoursLogged: 8, syncStatus: 'Synced' }
];

// Initial Billing Drafts & Paid invoices
export const INITIAL_INVOICES: BillingInvoice[] = [
  {
    id: 'INV-202601',
    invoiceNumber: 'INV-CRES-2026-0001',
    guestBookingId: 'B001',
    guestName: 'Archibald Sterling',
    guestEmail: 'archibald.s@sterlinggroup.com',
    items: [
      { description: 'Accommodation: Royal Crescent Suite 101 Booking (Ocean View)', amountUSD: 2450.00, source: 'Booking' },
      { description: 'Terrace Restaurant Room Charge - Premium Filet Mignon', amountUSD: 185.00, source: 'POS Restaurant' },
      { description: 'Concierge Valet Airport Escort', amountUSD: 120.00, source: 'Extra Service' }
    ],
    subtotalUSD: 2755.00,
    taxUSD: 440.80, // 16% Tax
    discountUSD: 150.00, // Corporate loyal reward
    totalUSD: 3045.80,
    currencySelected: 'USD',
    convertedTotal: 3045.80,
    paymentMethod: 'Card',
    paymentStatus: 'Fully Paid',
    notifiedStatus: 'Sent Automatically',
    timestamp: '2026-06-19T02:45:00Z'
  },
  {
    id: 'INV-202602',
    invoiceNumber: 'INV-CRES-2026-0002',
    guestBookingId: 'B003',
    guestName: 'Quantum Tech Executive Retreat',
    guestEmail: 'events@quantumtech.io',
    items: [
      { description: 'Conferencing Hall Booking fee (3 Days)', amountUSD: 5200.00, source: 'Booking' },
      { description: 'POS Extra Audio-Visual Rig & Buffets', amountUSD: 1100.00, source: 'POS Conferencing' }
    ],
    subtotalUSD: 6300.00,
    taxUSD: 1008.00,
    discountUSD: 0.00,
    totalUSD: 7308.00,
    currencySelected: 'EUR',
    convertedTotal: 6723.36, // 7308 * 0.92
    paymentMethod: 'Bank Transfer',
    paymentStatus: 'Fully Paid',
    notifiedStatus: 'Sent Automatically',
    timestamp: '2026-06-18T16:20:00Z'
  },
  {
    id: 'INV-202603',
    invoiceNumber: 'INV-CRES-2026-0003',
    guestBookingId: 'B002',
    guestName: 'Victoria & Montgomery Wedding',
    guestEmail: 'victoria.giles@outlook.com',
    items: [
      { description: 'Weddings: Lakeside Pavilion, Catering, Ceremony (1 Night)', amountUSD: 14800.00, source: 'Booking' }
    ],
    subtotalUSD: 14800.00,
    taxUSD: 2368.00,
    discountUSD: 1000.00,
    totalUSD: 16168.00,
    currencySelected: 'GBP',
    convertedTotal: 12611.04, // 16168 * 0.78
    paymentMethod: 'Bank Transfer',
    paymentStatus: 'Draft',
    notifiedStatus: 'Not Sent',
    timestamp: '2026-06-19T01:10:00Z'
  }
];

// Initial Auditing Logs
export const INITIAL_AUDITS: AuditLog[] = [
  { id: 'AD-01', timestamp: '2026-06-19T01:20:00Z', userId: 'usr-manc', userName: 'Marcus Vance', userRole: 'Receptionist', action: 'Create Guest Booking', department: 'Reception', details: 'Added Archibald Sterling (B001) Accommodation.' },
  { id: 'AD-02', timestamp: '2026-06-19T02:00:00Z', userId: 'usr-ale', userName: 'Alejandro Ramos', userRole: 'Chef/Kitchen', action: 'Deduct Stock', department: 'Kitchen & Restaurant', details: 'Deducted Wagyu Ribeye Steak A5 (Direct Import) by 2.0kgs for table order ORD-20260619-301.' },
  { id: 'AD-03', timestamp: '2026-06-19T02:45:00Z', userId: 'usr-admin', userName: 'System Admin', userRole: 'Admin', action: 'Finalize Billing Invoice', department: 'Finance', details: 'Generated fully paid invoice INV-CRES-2026-0001 for Archibald Sterling.' },
  { id: 'AD-04', timestamp: '2026-06-19T03:00:00Z', userId: 'usr-roster', userName: 'Marcus Vance', userRole: 'Receptionist', action: 'Offline Clock-in Log', department: 'Reception', details: 'Marcus Vance shift logged while offline. Synced automatically upon reconnection.' }
];
