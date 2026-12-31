import React from 'react';
import { CompanySettings, DEFAULT_COMPANY, companyLines } from '../company';
import { LOGO_BW } from '../logo';
import { terminalOf } from '../sales';
import { POSOrder } from '../types';
import { vatIncluded } from '../vat';
import { cents, formatMoney, lineAmount, qtyText, saleOf, ticketTotal } from '../saleMoney';
import { RECEIPT_CSS } from '../printReceipt';

interface Props {
  company: CompanySettings;
  order: POSOrder;
  vatRate: number;
  servedBy?: string;
  staysPaid: { bookingId: string; guestName: string; room: string; amount: number }[];
}

// The receipt exactly as it prints, also used as the on-screen preview
const ThermalReceipt = React.forwardRef<HTMLDivElement, Props>(({ company, order, vatRate, servedBy, staysPaid }, ref) => {
  const sale = saleOf(order);
  const money = (n: number) => formatMoney(n, sale.currency);
  const total = ticketTotal(order.items, sale.rate);
  const vat = vatIncluded(total, vatRate);
  const terminal = staysPaid.length > 0 ? 'Suite Room Rate' : terminalOf(order);

  const row = (label: string, value: React.ReactNode, className = '') => (
    <div className={`row ${className}`}><span>{label}</span><span className="amount">{value}</span></div>
  );
  const detail = (label: string, value?: string) =>
    value ? <div className="row"><span>{label}</span><span>{value}</span></div> : null;

  return (
    <>
      <style>{RECEIPT_CSS}</style>
      <div className="rcpt" ref={ref}>
        <div className="center">
          <img className="logo" src={LOGO_BW} alt={DEFAULT_COMPANY.name} />
          {/* The logo already spells out the default name */}
          {company.name.trim().toLowerCase() !== DEFAULT_COMPANY.name.toLowerCase() && <p className="name">{company.name}</p>}
          {companyLines(company).flatMap(line => line.split(' | ')).map((line, i) => <p key={i} className="small">{line}</p>)}
        </div>
        <div className="rule" />
        <p className="center title">{order.guestBookingId ? 'ROOM CHARGE - NOT YET PAID' : order.customerAccountId ? 'CUSTOMER ACCOUNT - NOT YET PAID' : 'SALES RECEIPT'}</p>
        <div className="rule" />

        {detail('Receipt no', order.orderNumber)}
        {detail('Date', new Date(order.timestamp).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }))}
        {detail('Terminal', terminal)}
        {order.tableOrRoom !== terminal && detail('Table / room', order.tableOrRoom)}
        {detail('Served by', servedBy)}
        {detail('Customer', order.customerName)}
        {order.customerAccountId && detail('Account', order.customerAccountName)}
        {detail('Arrival', order.arrival)}
        {detail('Vehicle reg', order.vehicleReg)}
        <div className="rule" />

        {order.items.map((item, i) => {
          // A staff purchase lists each line at the menu price; the discount comes off below
          const shown = order.staffDiscount && item.listPriceUSD !== undefined ? item.listPriceUSD : item.posItem.priceUSD;
          return (
            <div key={i} className="item">
              <p className="bold">{item.posItem.name}</p>
              {row(`${qtyText(item)} x ${money(lineAmount(shown, 1, sale.rate))}`, money(lineAmount(shown, item.quantity, sale.rate)))}
            </div>
          );
        })}
        <div className="rule" />
        {order.staffDiscount && order.items.every(i => i.listPriceUSD !== undefined) && (() => {
          const gross = cents(order.items.reduce((s, i) => s + lineAmount(i.listPriceUSD!, i.quantity, sale.rate), 0));
          return (<>
            {row('Subtotal', money(gross))}
            {row(`Staff discount ${order.staffDiscount.percent}%`, `-${money(cents(gross - total))}`, 'bold')}
            <p className="small">Staff purchase for {order.staffDiscount.staffName}, approved by {order.staffDiscount.approvedBy}.</p>
          </>);
        })()}

        {vatRate > 0 && row('Excluding VAT', money(total - vat))}
        {vatRate > 0 && row(`VAT ${vatRate}%`, money(vat))}
        {row(`TOTAL ${sale.currency}`, money(total), 'total')}
        {order.amountTendered !== undefined && (<>
          {row('Amount tendered', money(order.amountTendered))}
          {row('CHANGE', money(order.changeDue || 0), 'bold')}
        </>)}
        {order.customerAccountId && (<>
          <p className="small">Charged to the customer's account, to be settled later.</p>
          <p className="small">Signature: ______________________</p>
        </>)}
        {sale.currency !== 'USD' && (
          <p className="small">Equivalent USD {order.totalPriceUSD.toFixed(2)} at {sale.rate} {sale.currency} per USD</p>
        )}

        {staysPaid.length > 0 && (<>
          <div className="rule" />
          <p className="bold">Accommodation paid</p>
          {staysPaid.map(s => <React.Fragment key={s.bookingId}>{row(`${s.guestName} (${s.room})`, money(lineAmount(s.amount, 1, sale.rate)))}</React.Fragment>)}
        </>)}

        <div className="rule" />
        <div className="center">
          <p className="bold">Thank you for your visit!</p>
          <p className="small">Please keep this receipt.</p>
        </div>
      </div>
    </>
  );
});

export default ThermalReceipt;
