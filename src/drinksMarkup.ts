import { POSItem, POSOrder } from './types';
import { cents } from './saleMoney';

// Drinks sold on the Cafe Bar terminal are charged 25% above the price kept on the menu item, on Saturdays and Sundays
// only. The menu keeps the base price, so the markup never compounds, and other terminals and weekdays are unaffected.
export const DRINKS_MARKUP_PERCENT = 25;

type Sold = Pick<POSItem, 'department' | 'category'>;

// A day is yyyy-mm-dd, the day on the till's clock
export const isWeekendDay = (day: string): boolean => {
  const d = new Date(`${day}T00:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
};

export const hasDrinksMarkup = (item: Sold) => item.department === 'Cafe' && item.category === 'Drinks';

export const terminalPrice = (priceUSD: number, item: Sold, weekend: boolean) =>
  weekend && hasDrinksMarkup(item) ? cents(priceUSD * (1 + DRINKS_MARKUP_PERCENT / 100)) : priceUSD;

// The item as the till sells it on that day
export const atTerminalPrice = <T extends POSItem>(item: T, weekend: boolean): T =>
  weekend && hasDrinksMarkup(item) ? { ...item, priceUSD: terminalPrice(item.priceUSD, item, true) } : item;

// What the server checks on a sale: every Drinks line is at the menu price, plus the markup only when the sale day is a
// weekend. `menu` is the menu as the server holds it, so a till cannot declare its own category or price.
export function drinksPriceProblem(order: Pick<POSOrder, 'items' | 'saleDay'>, menu: (id: string) => POSItem | undefined): string | null {
  const drinks = order.items.filter(i => { const m = menu(i.posItem.id); return m && hasDrinksMarkup(m); });
  if (drinks.length === 0) return null;
  if (typeof order.saleDay !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(order.saleDay) || Number.isNaN(Date.parse(order.saleDay))) return 'The sale day is missing, so the Drinks prices cannot be checked.';
  const weekend = isWeekendDay(order.saleDay);
  for (const line of drinks) {
    const m = menu(line.posItem.id)!;
    const expected = terminalPrice(m.priceUSD, m, weekend);
    if (Math.abs(line.posItem.priceUSD - expected) > 0.005) {
      return `${m.name} is $${expected.toFixed(2)} ${weekend ? `on weekends (${DRINKS_MARKUP_PERCENT}% above the menu price)` : 'on weekdays (the menu price)'}, not $${line.posItem.priceUSD.toFixed(2)}. Refresh and ring it up again.`;
    }
  }
  return null;
}
