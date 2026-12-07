import { CurrencyType, POSOrder } from './types';

// The till takes payment in these; a currency without a rate in Settings is not offered
export const TILL_CURRENCIES: CurrencyType[] = ['USD', 'ZAR', 'BWP'];
const SYMBOLS: Partial<Record<CurrencyType, string>> = { USD: '$', ZAR: 'R', BWP: 'P' };

export const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const formatMoney = (amount: number, currency: CurrencyType) => `${SYMBOLS[currency] || '$'}${amount.toFixed(2)}`;

// Unit prices are converted first, so the lines on a ticket always add up to its total
export const lineAmount = (priceUSD: number, quantity: number, rate: number) => cents(cents(priceUSD * rate) * quantity);

export const ticketTotal = (items: { posItem: { priceUSD: number }; quantity: number }[], rate: number) =>
  cents(items.reduce((sum, i) => sum + lineAmount(i.posItem.priceUSD, i.quantity, rate), 0));

// The currency and rate a saved sale was made in (older sales were all in US dollars)
export const saleOf = (order: POSOrder | null) => ({ currency: order?.currency || 'USD' as CurrencyType, rate: order?.exchangeRate || 1 });
