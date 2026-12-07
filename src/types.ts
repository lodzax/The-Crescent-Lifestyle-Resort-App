export type OperationalRole = 'Admin' | 'General Manager' | 'Receptionist' | 'Chef/Kitchen' | 'Butler/Events' | 'Butcher/Cafe' | 'Finance';

export interface UserRoleProfile {
  id: string;
  name: string;
  role: OperationalRole;
  email: string;
  departments: string[];
}

export type CurrencyType = 'USD' | 'EUR' | 'GBP' | 'KES' | 'ZAR';

export interface CurrencyRate {
  code: CurrencyType;
  symbol: string;
  rate: number; // Rate relative to USD (1 USD = rate units)
  name: string;
}

export type BookingType = 'Accommodation' | 'Conferencing' | 'Meals' | 'Weddings' | 'Parties' | 'Photo Shoot' | 'Pool' | 'Boma' | 'Mini Island' | 'Cafe' | 'Restaurant';

export interface GuestBooking {
  id: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  bookingType: BookingType;
  details: string; // e.g. Room No, Hall Name, Picnic Area, Garden
  startDate: string;
  endDate: string;
  status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled';
  totalPriceUSD: number;
  currencyCharged: CurrencyType;
  payoutAmount: number;
  paidStatus: 'Unpaid' | 'Partial' | 'Paid';
  assignedStaffId?: string;
  timestamp: string;
}

export type InventoryDepartment = 'Restaurant' | 'Cafe' | 'Butchery' | 'Conferencing' | 'Pool' | 'Boma' | 'Mini Island' | 'General Housekeeping';

export interface InventoryItem {
  id: string;
  name: string;
  sku: string;
  department: InventoryDepartment;
  stock: number;
  minStockLevel: number; // Alerts triggered below this
  unit: string; // e.g., kgs, liters, bottles, boxes
  unitCostUSD: number;
  supplier: string;
  lastUpdated: string;
}

export interface POSItem {
  id: string;
  name: string;
  category: 'Appetizer' | 'Main Course' | 'Beverage' | 'Butchery Meat' | 'Conferencing Pack' | 'Pastry' | 'Entrance Fee' | 'Service Package';
  priceUSD: number;
  department: 'Restaurant' | 'Cafe' | 'Butchery' | 'Conferencing' | 'Entrance' | 'Pool' | 'Boma' | 'Mini Island';
  stockId?: string; // links to inventory to reduce stock upon order
  available: boolean;
  custom?: boolean; // added by staff at a terminal
}

export interface POSOrderItem {
  posItem: POSItem;
  quantity: number;
  notes?: string;
}

// Kitchen workflow: Pending -> Processing -> Ready for Collection -> Completed (collected), with Paused as a hold.
// 'Served' is kept for older records.
export type OrderStatus = 'Pending' | 'Processing' | 'Ready for Collection' | 'Paused' | 'Served' | 'Completed';

export interface POSOrder {
  id: string;
  orderNumber: string;
  department: 'Restaurant' | 'Cafe' | 'Butchery' | 'Conferencing' | 'Entrance' | 'Pool' | 'Boma' | 'Mini Island';
  items: POSOrderItem[];
  status: OrderStatus;
  statusUpdatedAt?: string; // ISO time of the last kitchen status change
  statusUpdatedBy?: string; // kitchen user who made it
  tableOrRoom?: string;
  totalPriceUSD: number;
  guestBookingId?: string; // If charged to room
  waiterId: string;
  timestamp: string;
}

export interface StaffSchedule {
  id: string;
  staffName: string;
  role: string;
  department: string;
  shiftDate: string;
  shiftType: 'Morning (06:00 - 14:00)' | 'Afternoon (14:00 - 22:00)' | 'Night (22:00 - 06:00)' | 'Double-Shift' | 'Off';
  phoneNumber: string;
  hourlyRateUSD: number;
  hoursLogged: number;
  syncStatus: 'Synced' | 'PendingOffline';
}

export interface BillingInvoice {
  id: string;
  invoiceNumber: string;
  guestBookingId?: string; // If multi-service room checkout
  guestName: string;
  guestEmail: string;
  items: {
    description: string;
    amountUSD: number;
    source: 'Booking' | 'POS Restaurant' | 'POS Cafe' | 'POS Butchery' | 'POS Conferencing' | 'POS Entrance' | 'POS Pool' | 'POS Boma' | 'POS Mini Island' | 'Extra Service';
  }[];
  subtotalUSD: number;
  taxUSD: number;
  discountUSD: number;
  totalUSD: number;
  currencySelected: CurrencyType;
  convertedTotal: number;
  paymentMethod: 'Cash' | 'Card' | 'Bank Transfer' | 'Mobile Pay';
  paymentStatus: 'Draft' | 'Sent' | 'Fully Paid';
  notifiedStatus: 'Not Sent' | 'Sent Automatically' | 'Failed';
  timestamp: string;
}

export interface RevenueTrendPoint {
  date: string;
  accommodationRevUSD: number;
  posRevUSD: number; // combined restaurant, cafe, butchery
  eventsRevUSD: number; // weddings, parties, conferencing, photoshoots
  totalRevUSD: number;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: OperationalRole;
  action: string;
  department: string;
  details: string;
}

export interface PasswordResetRequest {
  userId: string;
  email: string;
  requestedAt: string; // ISO timestamp
}

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: OperationalRole;
  status: 'Active' | 'Suspended';
  lastLogin: string;
  passwordUpdated?: string; // ISO timestamp of the last password set/reset
}
