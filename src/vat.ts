import { BillingInvoice } from './types';

// VAT is never added on top of a price. While prices exclude VAT, none is charged or shown.
// Once an administrator marks prices as VAT inclusive, documents show the tax contained in them.

// Invoices raised before the VAT rate became configurable were all calculated at this rate
const LEGACY_INVOICE_VAT_RATE = 16;

const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// The rate to record against a new sale, booking or invoice
export const effectiveVatRate = (settings: { pricesIncludeVat: boolean; vatRate: number }) =>
  settings.pricesIncludeVat ? settings.vatRate : 0;

// The tax portion of an amount that includes VAT
export const vatIncluded = (gross: number, rate: number) => gross - gross / (1 + rate / 100);

// The total is always the sum of the line prices
export function invoiceTotals(gross: number, rate: number) {
  const tax = cents(vatIncluded(gross, rate));
  return { subtotalUSD: cents(gross - tax), taxUSD: tax, totalUSD: cents(gross), vatRate: rate };
}

export const invoiceVatRate = (invoice: { vatRate?: number }) => invoice.vatRate ?? LEGACY_INVOICE_VAT_RATE;

// Unpaid invoices saved by an earlier version still carry VAT on top: drop it before they are settled
export function withoutAddedVat(invoice: BillingInvoice): BillingInvoice {
  if (invoice.vatRate !== undefined || invoice.paymentStatus === 'Fully Paid' || !(invoice.taxUSD > 0)) return invoice;
  const total = cents(invoice.subtotalUSD - invoice.discountUSD);
  return { ...invoice, taxUSD: 0, totalUSD: total, convertedTotal: total, vatRate: 0 };
}
