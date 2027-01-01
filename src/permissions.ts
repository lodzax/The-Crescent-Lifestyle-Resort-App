import { OperationalRole } from './types';

// Single source of truth for which roles may open each sidebar page.
// The sidebar, navigation guard and page renderer in App all read from here.
export const ALL_ROLES: OperationalRole[] = ['Admin', 'General Manager', 'Director', 'Receptionist', 'Cashier', 'Chef/Kitchen', 'Butler/Events', 'Butcher/Cafe', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'];

export interface PageAccess {
  id: string;
  label: string;
  group: string | null;
  roles: OperationalRole[];
}

export const PAGES: PageAccess[] = [
  { id: 'dashboard', label: 'Dashboard', group: null, roles: ALL_ROLES },
  { id: 'bookings', label: 'Bookings', group: 'Front Office', roles: ['Admin', 'General Manager', 'Director', 'Receptionist', 'Butler/Events'] },
  { id: 'guestledger', label: 'Guest Ledger', group: 'Front Office', roles: ['Admin', 'General Manager', 'Director', 'Receptionist', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'pos', label: 'Point of Sale', group: 'Operations', roles: ['Admin', 'Chef/Kitchen', 'Butler/Events', 'Butcher/Cafe', 'General Manager', 'Director', 'Receptionist', 'Cashier', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'sales', label: 'Sales', group: 'Operations', roles: ['Admin', 'General Manager', 'Director'] },
  { id: 'transactions', label: 'Transactions', group: 'Operations', roles: ['Admin', 'General Manager', 'Director'] },
  { id: 'zreports', label: 'Z-Reports', group: 'Operations', roles: ['Admin', 'General Manager', 'Director', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'kitchen', label: 'Kitchen', group: 'Operations', roles: ['Admin', 'General Manager', 'Director', 'Chef/Kitchen'] },
  { id: 'inventory', label: 'Inventory', group: 'Operations', roles: ['Admin', 'General Manager', 'Director', 'Chef/Kitchen', 'Butcher/Cafe', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'receiving', label: 'Goods Receiving', group: 'Operations', roles: ['Admin', 'General Manager', 'Director', 'Chef/Kitchen', 'Butcher/Cafe', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'issuing', label: 'Stock Issuing', group: 'Operations', roles: ['Admin', 'General Manager', 'Director', 'Chef/Kitchen', 'Butcher/Cafe', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'suppliers', label: 'Suppliers', group: 'Operations', roles: ['Admin', 'General Manager', 'Director', 'Chef/Kitchen', 'Butcher/Cafe', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'requisitions', label: 'Requisitions', group: 'Operations', roles: ALL_ROLES },
  { id: 'scheduling', label: 'Staff Roster', group: 'Operations', roles: ['Admin', 'General Manager', 'Director', 'Receptionist', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'billing', label: 'Billing', group: 'Finance', roles: ['Admin', 'General Manager', 'Director', 'Receptionist', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'accounts', label: 'Customer Accounts', group: 'Finance', roles: ['Admin', 'General Manager', 'Director', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'quotations', label: 'Quotations', group: 'Finance', roles: ['Admin', 'General Manager', 'Director', 'Receptionist', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'analytics', label: 'Analytics', group: 'Finance', roles: ['Admin', 'General Manager', 'Director', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'reports', label: 'Reports', group: 'Finance', roles: ['Admin', 'General Manager', 'Director', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'expenses', label: 'Expenses', group: 'Admin', roles: ['Admin', 'General Manager', 'Director', 'Finance', 'Accountant', 'Treasurer', 'Finance Manager'] },
  { id: 'auditlogs', label: 'Audit Logs', group: 'Admin', roles: ['Admin', 'General Manager', 'Director'] },
  { id: 'training', label: 'Training Guide', group: 'Admin', roles: ALL_ROLES },
  { id: 'users', label: 'User Management', group: 'Admin', roles: ['Admin'] },
  { id: 'settings', label: 'Settings', group: 'Admin', roles: ['Admin'] },
];

export const canAccess = (role: OperationalRole, tab: string): boolean =>
  PAGES.some(p => p.id === tab && p.roles.includes(role));

// These roles work only on the POS terminals an administrator assigns to them
export const needsTerminal = (role: OperationalRole): boolean => role === 'Cashier' || role === 'Receptionist';

export const canUseTerminal = (user: { role: OperationalRole; posTerminals?: string[] }, terminal: string): boolean =>
  !needsTerminal(user.role) || !!user.posTerminals?.includes(terminal);

// Cashiers sell; they do not change the menu or the guests' stays
// Removing a stock item is permanent, so it is left to the people who can also void a sale
export const canDeleteInventory = (role: OperationalRole): boolean => role === 'Admin' || role === 'General Manager' || role === 'Director';

export const canEditMenu = (role: OperationalRole): boolean => role !== 'Cashier';

export const pageLabel = (tab: string): string => PAGES.find(p => p.id === tab)?.label || tab;

// Management and Finance capture and correct expenses; deleting one is left to the people who can also void a sale
export const canDeleteExpense = (role: OperationalRole): boolean => role === 'Admin' || role === 'General Manager' || role === 'Director';

// Management and Finance keep the customer accounts and take payments; removing a payment that was recorded by mistake is left to management
export const canDeleteAccountRecords = (role: OperationalRole): boolean => role === 'Admin' || role === 'General Manager' || role === 'Director';

// Management and Finance keep the supplier register; the kitchen and store staff can look suppliers up. Deleting is left to management.
export const canManageSuppliers = (role: OperationalRole): boolean => role === 'Admin' || role === 'General Manager' || role === 'Director' || role === 'Finance' || role === 'Accountant' || role === 'Treasurer' || role === 'Finance Manager';
export const canDeleteSupplier = (role: OperationalRole): boolean => role === 'Admin' || role === 'General Manager' || role === 'Director';

// Finance can see what was issued; the people who run the store and the kitchen issue and close it
export const canIssueStock = (role: OperationalRole): boolean => role !== 'Finance' && role !== 'Accountant' && role !== 'Treasurer' && role !== 'Finance Manager' && canAccess(role, 'issuing');

// A staff discount at a till is approved by a manager
export const canApproveDiscount = (role: string): boolean => role === 'Admin' || role === 'General Manager' || role === 'Director';

// Changing what an item is sold for
export const canEditInventory = (role: OperationalRole): boolean => role !== 'Receptionist' && role !== 'Butler/Events' && role !== 'Cashier';
