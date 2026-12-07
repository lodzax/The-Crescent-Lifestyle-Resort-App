import { BillingInvoice, CurrencyRate, CurrencyType } from './types';
import { cents } from './saleMoney';

// Invoices are booked in US dollars and billed in the currency chosen for each one.
// An unpaid invoice follows today's rate; a paid one keeps the rate it was settled at.
export function invoiceCurrency(invoice: BillingInvoice, rates: CurrencyRate[]): { currency: CurrencyType; rate: number } {
  const currency = invoice.currencySelected || 'USD';
  if (currency === 'USD') return { currency, rate: 1 };
  if (invoice.paymentStatus === 'Fully Paid') {
    // Invoices paid before the rate was recorded: work it back from the converted total
    const rate = invoice.exchangeRate || (invoice.totalUSD > 0 ? invoice.convertedTotal / invoice.totalUSD : 0);
    if (rate > 0) return { currency, rate };
  }
  const rate = rates.find(r => r.code === currency)?.rate;
  return rate ? { currency, rate } : { currency: 'USD', rate: 1 };
}

export function invoiceAmounts(invoice: BillingInvoice, rate: number) {
  const lines = invoice.items.map(i => cents(i.amountUSD * rate));
  // Normally the lines make up the total, so convert them first and add them up.
  // Older paid invoices had VAT on top of the lines, so their totals are converted directly.
  const linesAreTotal = Math.abs(invoice.items.reduce((s, i) => s + i.amountUSD, 0) - invoice.totalUSD) < 0.005;
  const total = linesAreTotal ? cents(lines.reduce((s, n) => s + n, 0)) : cents(invoice.totalUSD * rate);
  const tax = cents(invoice.taxUSD * rate);
  return {
    lines,
    subtotal: linesAreTotal ? cents(total - tax) : cents(invoice.subtotalUSD * rate),
    tax,
    discount: cents(invoice.discountUSD * rate),
    total,
  };
}

// The invoice billed in `currency` at today's rate
export function billedIn(invoice: BillingInvoice, currency: CurrencyType, rates: CurrencyRate[]): BillingInvoice {
  const found = rates.find(r => r.code === currency);
  const rate = found?.rate || 1;
  return { ...invoice, currencySelected: found ? currency : 'USD', exchangeRate: rate, convertedTotal: invoiceAmounts(invoice, rate).total };
}

const SYMBOLS: Record<CurrencyType, string> = { USD: '$', EUR: '€', GBP: '£', KES: 'KSh ', ZAR: 'R', BWP: 'P' };

export const formatAmount = (amount: number, currency: CurrencyType) =>
  `${amount < 0 ? '-' : ''}${SYMBOLS[currency]}${Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
