import React from 'react';
import { CurrencyType } from '../types';
import { cents } from '../saleMoney';
import { formatAmount } from '../invoiceMoney';

interface Props {
  total: number; // already in the selected currency
  currency: CurrencyType;
  value: string;
  onChange: (value: string) => void;
}

// Amount handed over by the customer, and the change to give back
export default function TenderPanel({ total, currency, value, onChange }: Props) {
  const tendered = value === '' ? null : Number(value);
  const difference = tendered === null ? 0 : cents(tendered - total);
  return (
    <div className="space-y-1 text-xs">
      <label className="flex items-center justify-between gap-3 text-slate-700 font-bold">
        Amount Tendered ({currency})
        <input
          type="number" inputMode="decimal" min="0" step="0.01" value={value} onChange={e => onChange(e.target.value)} placeholder="0.00"
          className="w-32 text-right text-sm p-1.5 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-orange-300"
        />
      </label>
      {tendered !== null && (
        <div role="status" className={`flex justify-between font-bold ${difference < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
          <span>{difference < 0 ? 'Still to pay' : 'Change'}</span>
          <span className="text-sm">{formatAmount(Math.abs(difference), currency)}</span>
        </div>
      )}
    </div>
  );
}
