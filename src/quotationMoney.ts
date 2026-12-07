import { Quotation } from './types';
import { cents } from './saleMoney';
import { vatIncluded } from './vat';

// Quotations are priced in US dollars and shown in the currency chosen for each one.
// Lines are converted first and added up, so the total always matches what is printed.
export function quotationAmounts(quote: Pick<Quotation, 'items' | 'exchangeRate' | 'vatRate'>) {
  const lines = quote.items.map(i => {
    const unit = cents(i.unitPriceUSD * quote.exchangeRate);
    return { unit, amount: cents(unit * i.quantity) };
  });
  const total = cents(lines.reduce((s, l) => s + l.amount, 0));
  const tax = cents(vatIncluded(total, quote.vatRate));
  return { lines, subtotal: cents(total - tax), tax, total };
}

export const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const isExpired = (quote: Quotation) => (quote.status === 'Draft' || quote.status === 'Sent') && quote.validUntil < today();
