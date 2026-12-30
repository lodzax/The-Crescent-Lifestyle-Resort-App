import test from 'node:test';
import assert from 'node:assert/strict';
import { CustomCurrency, closingCurrencies, currenciesProblem, currencyProblem, expenseCurrencies, knownCurrencies, registerCurrencies, symbolOf, tillCurrencies } from './currencies';
import { currencyRates } from './data';
import { formatAmount } from './invoiceMoney';
import { formatMoney } from './saleMoney';

const zmw = (o: Partial<CustomCurrency> = {}): CustomCurrency => ({ code: 'ZMW', name: 'Zambian Kwacha', symbol: 'K', rate: 27.5, cash: true, active: true, ...o });
const base = { zarRate: 18.2, bwpRate: 13.5 };

test('currency validation', () => {
  assert.equal(currencyProblem(zmw()), null);
  assert.match(currencyProblem(zmw({ code: 'zm' }))!, /three capital letters/);
  assert.match(currencyProblem(zmw({ code: 'zmw' }))!, /three capital letters/);
  assert.match(currencyProblem(zmw({ code: 'USD' }))!, /already set up/);
  assert.match(currencyProblem(zmw({ code: 'BWP' }))!, /already set up/);
  assert.match(currencyProblem(zmw({ name: '  ' }))!, /name/);
  assert.match(currencyProblem(zmw({ symbol: '' }))!, /symbol/);
  assert.match(currencyProblem(zmw({ symbol: 'TOOLONG' }))!, /symbol/);
  assert.match(currencyProblem(zmw({ rate: 0 }))!, /rate/);
  assert.match(currencyProblem(zmw({ rate: -1 }))!, /rate/);
  assert.match(currencyProblem(zmw({ rate: NaN }))!, /rate/);
  assert.match(currencyProblem(zmw({ cash: 'yes' as any }))!, /Check/);
});

test('the list: older screens leave it out, codes are unique, and there is a limit', () => {
  assert.equal(currenciesProblem(undefined), null);
  assert.equal(currenciesProblem([]), null);
  assert.equal(currenciesProblem([zmw(), zmw({ code: 'EUR' })]), null);
  assert.match(currenciesProblem([zmw(), zmw()])!, /only be added once/);
  assert.match(currenciesProblem('x')!, /Check/);
  assert.match(currenciesProblem(Array.from({ length: 21 }, (_, i) => zmw({ code: 'AA' + String.fromCharCode(65 + (i % 26)) })))!, /At most/);
});

test('which currencies the tills and expenses use', () => {
  const s = { currencies: [zmw(), zmw({ code: 'MWK', cash: false }), zmw({ code: 'NAD', active: false })] };
  assert.deepEqual(tillCurrencies(s), ['USD', 'ZAR', 'BWP', 'ZMW']);
  assert.deepEqual(expenseCurrencies(s), ['USD', 'ZAR', 'BWP', 'ZMW', 'MWK']);
  assert.deepEqual(knownCurrencies(s), ['USD', 'ZAR', 'BWP', 'ZMW', 'MWK', 'NAD']);
  assert.deepEqual(tillCurrencies({}), ['USD', 'ZAR', 'BWP']);
});

test('added currencies join the rates; an added EUR replaces the built-in one, and a switched-off one is hidden', () => {
  const codes = (s: any) => currencyRates({ ...base, ...s }).map(r => r.code);
  assert.ok(!codes({}).includes('ZMW'));
  assert.ok(codes({ currencies: [zmw()] }).includes('ZMW'));
  assert.ok(!codes({ currencies: [zmw({ active: false })] }).includes('ZMW'));
  const eur = currencyRates({ ...base, currencies: [zmw({ code: 'EUR', name: 'Euro', symbol: '€', rate: 0.95 })] }).filter(r => r.code === 'EUR');
  assert.deepEqual(eur.map(r => r.rate), [0.95]);
  assert.ok(!codes({ currencies: [zmw({ code: 'GBP', active: false })] }).includes('GBP'), 'a built-in can be hidden');
});

test('amounts in an added currency use its symbol', () => {
  registerCurrencies({ currencies: [zmw(), zmw({ code: 'MWK', symbol: 'MK' }), zmw({ code: 'EUR', symbol: '€' })] });
  assert.equal(formatMoney(12.5, 'ZMW'), 'K12.50');
  assert.equal(formatAmount(1234.5, 'MWK'), 'MK 1,234.50');
  assert.equal(formatAmount(-3, 'ZMW'), '-K3.00');
  assert.equal(symbolOf('USD'), '$');
  assert.equal(symbolOf('QQQ'), 'QQQ ', 'an unknown code shows as its code');
  registerCurrencies({});
  assert.equal(formatMoney(1, 'ZMW'), 'ZMW 1.00', 'forgotten when the settings no longer list it');
});

test('a session still counts a currency it holds, even after that currency is switched off', () => {
  const off = { currencies: [zmw({ active: false })] };
  const session = (openingFloat: Record<string, number>) => ({ id: 'S1', openingFloat }) as any;
  const order = (o: object) => ({ sessionId: 'S1', paymentMethod: 'Cash', currency: 'ZMW', ...o }) as any;
  assert.deepEqual(closingCurrencies(off, session({}), []), ['USD', 'ZAR', 'BWP']);
  assert.ok(closingCurrencies(off, session({ ZMW: 10 }), []).includes('ZMW'), 'opened with it');
  assert.ok(closingCurrencies(off, session({}), [order({})]).includes('ZMW'), 'sold for cash in it');
  assert.ok(closingCurrencies(off, session({}), [order({ sessionId: 'S0', voided: { refundSessionId: 'S1' } })]).includes('ZMW'), 'refunded from this drawer');
  assert.ok(!closingCurrencies(off, session({}), [order({ paymentMethod: 'Card' }), order({ sessionId: 'S2' })]).includes('ZMW'));
});
