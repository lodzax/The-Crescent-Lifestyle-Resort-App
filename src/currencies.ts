import { CurrencyRate, POSOrder, PosSession } from './types';

// Currencies an administrator adds under Settings, on top of US dollars, Rand and Pula (whose rates have their own
// fields). `rate` is units of the currency per 1 USD. A currency is never deleted once saved, because sales, invoices and
// expenses refer to it by code: it is switched off instead, which stops new use and keeps the history readable.
export interface CustomCurrency {
  code: string;
  name: string;
  symbol: string;
  rate: number;
  cash: boolean; // accepted as cash at the tills, so each session counts it
  active: boolean;
}

export const BASE_CURRENCIES = ['USD', 'ZAR', 'BWP']; // always there: US dollars is the book currency
export const MAX_CUSTOM_CURRENCIES = 20;
export const CURRENCY_RATE_MAX = 1e7;
export const CURRENCY_RATE_MIN = 0.00001;

export const normalCode = (text: string) => text.trim().toUpperCase();

export function currencyProblem(c: any): string | null {
  if (!c || typeof c !== 'object') return 'Check the currency details.';
  if (typeof c.code !== 'string' || !/^[A-Z]{3}$/.test(c.code)) return 'The currency code is three capital letters, such as EUR.';
  if (BASE_CURRENCIES.includes(c.code)) return `${c.code} is already set up above, under its own rate.`;
  if (typeof c.name !== 'string' || !c.name.trim() || c.name.length > 60) return `Enter the name of ${c.code} (up to 60 characters).`;
  if (typeof c.symbol !== 'string' || !c.symbol.trim() || c.symbol.length > 5 || /\s/.test(c.symbol.trim())) return `Enter a symbol for ${c.code} of up to 5 characters, such as €.`;
  if (typeof c.rate !== 'number' || !Number.isFinite(c.rate) || c.rate < CURRENCY_RATE_MIN || c.rate > CURRENCY_RATE_MAX) return `Enter a rate for ${c.code}: how many ${c.code} make 1 USD.`;
  if (typeof c.cash !== 'boolean' || typeof c.active !== 'boolean') return 'Check the currency details.';
  return null;
}

// The first thing wrong with the list of added currencies, or null
export function currenciesProblem(list: unknown): string | null {
  if (list === undefined) return null; // an older screen that does not know about currencies leaves them as they are
  if (!Array.isArray(list)) return 'Check the currencies.';
  if (list.length > MAX_CUSTOM_CURRENCIES) return `At most ${MAX_CUSTOM_CURRENCIES} extra currencies can be added.`;
  for (const c of list) { const p = currencyProblem(c); if (p) return p; }
  if (new Set(list.map((c: CustomCurrency) => c.code)).size !== list.length) return 'Each currency can only be added once.';
  return null;
}

export const customOf = (settings: { currencies?: CustomCurrency[] }): CustomCurrency[] => settings.currencies || [];

// Currencies that take cash at the tills: US dollars, Rand and Pula, and added currencies marked as cash and active
export const tillCurrencies = (settings: { currencies?: CustomCurrency[] }): string[] =>
  [...BASE_CURRENCIES, ...customOf(settings).filter(c => c.active && c.cash).map(c => c.code)];

// What a session's closing count has to cover: the till currencies, plus any the drawer already holds because the session
// was opened with it, or took or refunded cash in it, even if it has been switched off since
export function closingCurrencies(settings: { currencies?: CustomCurrency[] }, session: PosSession, orders: POSOrder[]): string[] {
  const held = orders
    .filter(o => !o.guestBookingId && !o.customerAccountId && o.paymentMethod === 'Cash')
    .filter(o => o.sessionId === session.id || o.voided?.refundSessionId === session.id || (o.returns || []).some(r => r.refundSessionId === session.id))
    .map(o => o.currency || 'USD');
  return [...new Set([...tillCurrencies(settings), ...Object.keys(session.openingFloat), ...held])];
}

// Currencies an expense can be captured in: the above, and active added currencies that are not cash
export const expenseCurrencies = (settings: { currencies?: CustomCurrency[] }): string[] =>
  [...BASE_CURRENCIES, ...customOf(settings).filter(c => c.active).map(c => c.code)];

// Every code an expense can already be in, switched off or not, so an old expense can still be corrected
export const knownCurrencies = (settings: { currencies?: CustomCurrency[] }): string[] =>
  [...BASE_CURRENCIES, ...customOf(settings).map(c => c.code)];

// Added currencies as rates: an active one replaces a built-in rate of the same code, and a switched-off one hides it
export function customRates(settings: { currencies?: CustomCurrency[] }): { add: CurrencyRate[]; hide: string[] } {
  const list = customOf(settings);
  return {
    add: list.filter(c => c.active && c.rate > 0).map(c => ({ code: c.code, symbol: c.symbol.trim(), rate: c.rate, name: c.name.trim() })),
    hide: list.filter(c => !c.active).map(c => c.code),
  };
}

// ---- Symbols for display ----
// Amounts are formatted in many places without the settings at hand, so the symbols of added currencies are kept here
// and refreshed whenever the settings load or change.
const symbols = new Map<string, string>();
export function registerCurrencies(settings: { currencies?: CustomCurrency[] }) {
  symbols.clear();
  for (const c of customOf(settings)) symbols.set(c.code, c.symbol.trim());
}
const BUILT_IN: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', KES: 'KSh', ZAR: 'R', BWP: 'P' };
// A symbol of several letters, such as KSh, is followed by a space
export function symbolOf(code: string): string {
  const s = symbols.get(code) ?? BUILT_IN[code] ?? code;
  return /^[A-Za-z]{2,}$/.test(s) ? `${s} ` : s;
}
