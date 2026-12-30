import { InventoryItem, POSItem } from './types';

// A stock item in the Restaurant, Cafe or Butchery department is sold at that department's POS terminal, so it needs a
// menu entry (a POS item) linked to it. The menu is what a terminal lists; the stock item alone is not on any terminal.
export const SOLD_DEPARTMENTS: Record<string, POSItem['category']> = { Restaurant: 'Main Course', Cafe: 'Beverage', Butchery: 'Butchery Meat' };

export const isSoldDepartment = (department: string) => department in SOLD_DEPARTMENTS;
export const hasSellingPrice = (item: Pick<InventoryItem, 'sellingPriceUSD'>) => Number(item.sellingPriceUSD) > 0;

// The menu item that sells from a stock item (the same rule the server uses to protect a stock item from deletion)
export const isLinked = (menuItem: Pick<POSItem, 'id' | 'stockId'>, stockId: string) => (menuItem.stockId || `INV-${menuItem.id}`) === stockId;

// The menu entry a stock item needs, or null when it is not sold at a terminal, has no selling price yet, or already has one
export function menuItemFor(item: InventoryItem, menu: Pick<POSItem, 'id' | 'stockId'>[]): POSItem | null {
  if (!isSoldDepartment(item.department) || !hasSellingPrice(item)) return null;
  if (menu.some(m => isLinked(m, item.id))) return null;
  return {
    id: `POS-${item.id}`, name: item.name, category: SOLD_DEPARTMENTS[item.department], priceUSD: item.sellingPriceUSD as number,
    department: item.department as POSItem['department'], stockId: item.id, available: true, custom: true,
  };
}
