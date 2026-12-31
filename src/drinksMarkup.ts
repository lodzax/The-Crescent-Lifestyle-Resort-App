import { POSItem } from './types';
import { cents } from './saleMoney';

// Drinks sold on the Cafe Bar terminal are charged 25% above the price kept on the menu item. The menu keeps the base
// price, so changing the percentage never compounds, and other terminals are unaffected.
export const DRINKS_MARKUP_PERCENT = 25;

export const hasDrinksMarkup = (item: Pick<POSItem, 'department' | 'category'>) => item.department === 'Cafe' && item.category === 'Drinks';

export const terminalPrice = (priceUSD: number, item: Pick<POSItem, 'department' | 'category'>) =>
  hasDrinksMarkup(item) ? cents(priceUSD * (1 + DRINKS_MARKUP_PERCENT / 100)) : priceUSD;

// The item as the till sells it
export const atTerminalPrice = <T extends POSItem>(item: T): T => hasDrinksMarkup(item) ? { ...item, priceUSD: terminalPrice(item.priceUSD, item) } : item;
