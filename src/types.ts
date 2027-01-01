export type OperationalRole = 'Admin' | 'General Manager' | 'Receptionist' | 'Cashier' | 'Chef/Kitchen' | 'Butler/Events' | 'Butcher/Cafe' | 'Finance' | 'Director' | 'Accountant' | 'Treasurer' | 'Finance Manager';

export interface UserRoleProfile {
  id: string;
  name: string;
  role: OperationalRole;
  email: string;
  departments: string[];
}

// A three-letter code: USD, ZAR, BWP, EUR, GBP, KES, or one an administrator added under Settings
export type CurrencyType = string;

export interface CurrencyRate {
  code: CurrencyType;
  symbol: string;
  rate: number; // Rate relative to USD (1 USD = rate units)
  name: string;
}

export type BookingType = 'Accommodation' | 'Conferencing' | 'Meals' | 'Weddings' | 'Parties' | 'Photo Shoot' | 'Pool' | 'Boma' | 'Mini Island' | 'Cafe' | 'Restaurant';

export interface GuestBooking {
  vatRate?: number; // VAT percent in force when recorded
  payments?: { at: string; amount: number; method: string }[]; // folio payments taken outside the till
  chargesPaid?: number; // USD paid toward POS sales charged to the room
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
  sellingPriceUSD?: number; // list price; when a menu item sells from this stock item, the menu price is the one used
  supplier: string;
  lastUpdated: string;
}

export type IssueDestination = 'Kitchen' | 'Cafe Bar';
export type IssuePurpose = 'Meal production' | 'Beverage production' | 'Other';

// Stock taken from the store to the Kitchen or Cafe Bar to make meals and drinks. The server moves the stock.
// Closing an issue records what came back and what was wasted; the rest counts as used.
export interface StockIssue {
  id: string;
  issueNumber: string; // assigned by the server
  date: string; // yyyy-mm-dd
  destination: IssueDestination;
  purpose: IssuePurpose;
  collectedBy: string; // who took the stock
  notes: string;
  items: { inventoryId: string; name: string; sku: string; unit: string; quantity: number; unitCostUSD: number; returned: number; wasted: number }[];
  totalCostUSD: number;
  status: 'Open' | 'Closed';
  issuedBy: string; // set by the server
  timestamp: string;
  closedAt?: string;
  closedBy?: string;
  closeNotes?: string;
}

// A physical count of one place's stock at the start or end of the day. The server compares it with the stock on record
// and, when asked, sets the stock to what was counted. Kept as history: it is never edited.
export type StockCountLocation = 'Kitchen' | 'Cafe Bar' | 'Butchery';
export interface StockCount {
  id: string;
  countNumber: string; // assigned by the server
  location: StockCountLocation;
  date: string; // yyyy-mm-dd
  items: { inventoryId: string; name: string; sku: string; unit: string; system: number; counted: number; variance: number; unitCostUSD: number }[];
  adjusted: boolean; // stock was set to the counted quantities
  notes: string;
  countedBy: string; // set by the server
  timestamp: string;
}

// A delivery taken into stock. Kept as history: it is never edited.
export interface GoodsReceipt {
  id: string;
  grnNumber: string;
  supplier: string;
  reference: string; // supplier's delivery note or invoice number
  receivedDate: string; // yyyy-mm-dd
  notes: string;
  items: { inventoryId: string; name: string; sku: string; unit: string; quantity: number; unitCostUSD: number; totalCostUSD?: number }[]; // a line's total is quantity x unit cost to the cent; older deliveries have none
  totalCostUSD: number;
  receivedBy: string; // filled in by the server
  timestamp: string;
}

// A company that supplies stock or services. Stock items and deliveries name their supplier as text; the register holds
// the contact details and terms. The server numbers nothing here but keeps names unique and tracks renames.
export interface Supplier {
  id: string;
  name: string;
  category: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  taxNumber: string;
  paymentTerms: string;
  notes: string;
  status: 'Active' | 'Inactive';
  formerNames?: string[]; // filled in by the server when the supplier is renamed
  createdBy: string; // filled in by the server
  timestamp: string;
  updatedBy?: string;
  updatedAt?: string;
}

export type ExpenseStatus = 'Pending' | 'Approved' | 'Paid';

// One item of company spending, captured by management. Expenses are recorded in US dollars as the book value
// and also in the currency they were paid in; the rate is fixed when the expense is captured.
export interface Expense {
  id: string;
  expenseNumber: string; // assigned by the server
  date: string; // yyyy-mm-dd, when the cost was incurred
  category: string;
  department: string; // cost centre
  payee: string; // supplier or person paid
  description: string;
  amount: number; // in `currency`
  currency: CurrencyType; // USD, ZAR or BWP
  exchangeRate: number; // units of `currency` per USD when captured
  amountUSD: number; // book value
  paymentMethod: string;
  reference: string; // supplier's invoice or receipt number
  status: ExpenseStatus;
  notes: string;
  capturedBy: string; // set by the server
  timestamp: string; // set by the server
  updatedBy?: string; // set by the server on edits
  updatedAt?: string;
}

export type AccountStatus = 'Active' | 'On hold' | 'Closed';
export type AccountKind = 'Individual' | 'Company';

// A customer who runs a tab: meals and drinks are charged to the account at a till and settled later, usually at month end.
// The balance is never stored; it is worked out from the charges (POS sales) and the payments received.
export interface CustomerAccount {
  id: string;
  accountNumber: string; // assigned by the server
  name: string; // person or company, unique
  kind: AccountKind;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  taxNumber: string;
  creditLimitUSD: number; // 0 means no limit
  paymentTerms: string; // for example "Month end" or "30 days"
  status: AccountStatus; // only Active accounts can be charged
  notes: string;
  createdBy: string; // set by the server
  timestamp: string;
  updatedBy?: string;
  updatedAt?: string;
}

// Money received from a customer against their account
export interface AccountPayment {
  id: string;
  receiptNumber: string; // assigned by the server
  accountId: string;
  date: string; // yyyy-mm-dd
  amount: number; // in `currency`
  currency: CurrencyType;
  exchangeRate: number; // units of `currency` per USD when received
  amountUSD: number; // what it takes off the balance
  method: string;
  reference: string;
  notes: string;
  receivedBy: string; // set by the server
  timestamp: string;
}

export interface POSItem {
  id: string;
  name: string;
  category: 'Appetizer' | 'Main Course' | 'Beverage' | 'Drinks' | 'Butchery Meat' | 'Conferencing Pack' | 'Pastry' | 'Entrance Fee' | 'Service Package';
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
  listPriceUSD?: number; // a staff purchase: the full menu price the line was reduced from (posItem.priceUSD is the staff price)
}

// Kitchen workflow: Pending -> Processing -> Ready for Collection -> Completed (collected), with Paused as a hold.
// 'Served' is kept for older records.
export type OrderStatus = 'Pending' | 'Processing' | 'Ready for Collection' | 'Paused' | 'Served' | 'Completed';

export interface POSReturn {
  id: string;
  at: string;
  by: string;
  reason: string;
  items: { line: number; quantity: number }[]; // line is the position on the original sale
  amountUSD: number;
  amount: number; // refunded, in the currency of the sale
  restocked: boolean;
  refundSessionId?: string; // POS session whose drawer gave the money back
}

export type Arrival = 'Walk-in' | 'Drive-in';

export interface POSOrder {
  customerName?: string;
  currency?: CurrencyType; // currency the customer was served in; totalPriceUSD stays the book value
  exchangeRate?: number; // units of that currency per USD at the time of sale
  amountTendered?: number; // in `currency`
  changeDue?: number; // in `currency`
  vatRate?: number; // VAT percent in force when sold
  paymentMethod?: 'Cash' | 'Card' | 'Mobile Pay'; // when the till knows how it was paid
  soldBy?: string; // signed-in user who rang up the sale, set by the server
  terminal?: string; // POS terminal it was rung on
  sessionId?: string; // POS session it belongs to
  arrival?: Arrival; // Entrance Gate only: how the visitors came in
  vehicleReg?: string; // Entrance Gate drive-in only: the vehicle's registration number
  recordedOffline?: boolean; // rung up on a client computer that could not reach the server
  syncedAt?: string; // when the server received an offline sale
  deviceName?: string; // the client computer that recorded an offline sale
  offlineNotes?: string[]; // what did not match when an offline sale reached the server, for a manager to check
  voided?: { at: string; by: string; reason: string; refundSessionId?: string };
  returns?: POSReturn[];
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
  customerAccountId?: string; // charged to a customer account, settled later
  staffDiscount?: { percent: number; staffId: string; staffName: string; savedUSD: number; approvalId: string; approvedBy: string }; // a staff purchase at the Butchery: the lines are already at the staff price
  saleDay?: string; // yyyy-mm-dd on the till's clock when the sale was rung up (weekend pricing of Cafe Bar drinks)
  customerAccountName?: string; // the account's name when it was charged, set by the server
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

// One opening-to-closing period of a POS terminal. Closing it produces the Z-report.
export interface PosSession {
  id: string;
  terminal: string;
  status: 'Open' | 'Closed';
  openedAt: string;
  openedBy: string;
  openedById: string;
  openingFloat: Record<string, number>; // cash in the drawer at the start, per currency
  report?: ZReport;
}

export interface ZReport {
  zNumber: string;
  closedAt: string;
  closedBy: string;
  notes: string;
  cash: { currency: CurrencyType; rate: number; openingFloat: number; sales: number; refunds: number; expected: number; counted: number; difference: number }[];
  payments: { method: string; currency: CurrencyType; count: number; amount: number; amountUSD: number }[];
  items: { name: string; quantity: number; amountUSD: number }[];
  totals: { receipts: number; grossUSD: number; voidCount: number; voidsUSD: number; returnCount: number; returnsUSD: number; netUSD: number; vatUSD: number };
  transactions: { at: string; receipt: string; type: string; method: string; currency: CurrencyType; amount: number; by: string }[];
}

export type QuotationStatus = 'Draft' | 'Sent' | 'Accepted' | 'Declined';

export interface Quotation {
  id: string;
  quoteNumber: string; // assigned by the server
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  items: { description: string; quantity: number; unitPriceUSD: number }[];
  currencySelected: CurrencyType;
  exchangeRate: number; // fixed when the quotation is saved
  vatRate: number; // VAT contained in the prices; 0 while prices exclude VAT
  totalUSD: number;
  validUntil: string; // yyyy-mm-dd
  notes: string;
  status: QuotationStatus;
  createdBy: string; // set by the server
  timestamp: string;
}

export interface BillingInvoice {
  paidAt?: string; // when it was settled
  collectedUSD?: number; // received when settled in Billing, after anything paid earlier
  settledByBooking?: boolean; // closed by a booking payment, which carries the money
  amountTendered?: number; // cash handed over, in currencySelected
  changeDue?: number; // in currencySelected
  exchangeRate?: number; // units of currencySelected per USD, fixed once paid
  vatRate?: number; // VAT percent the tax was calculated at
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
  posTerminals?: string[]; // terminals a Cashier or Receptionist is assigned to
}
