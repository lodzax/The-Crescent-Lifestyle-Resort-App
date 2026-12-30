// Step 15: adding a currency under Settings. The Administrator adds one; it is offered at the tills, in expenses and on
// session counts; the server rules refuse bad currencies; and switching it off stops new use while history stays readable.
const assert = require('assert/strict');
const { BASE, login, logout, tab, shot, step } = require('./lib.cjs');

const MANAGER = 'neo.dube@crescent.example';

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const tokenFor = async (email, pw) => (await api('POST', '/login', { email, password: pw })).json.token;
const stateOf = async token => (await api('GET', '/state?since=', null, token)).json;
const saveSettings = async (token, patch, drop = []) => {
  const st = await stateOf(token);
  const company = { ...st.collections.settings[0], ...patch };
  for (const k of drop) delete company[k];
  return api('POST', '/changes', { batchId: 'BT-' + Math.random().toString(36).slice(2), ops: [{ type: 'update', collection: 'settings', id: 'company', version: st.versions['settings/company'], before: st.collections.settings[0], data: company }] }, token);
};
const ZMW = { code: 'ZMW', name: 'Zambian Kwacha', symbol: 'K', rate: 27.5, cash: true, active: true };
const selectWithOption = (page, text) => page.locator('select').filter({ has: page.locator('option', { hasText: text }) }).first();

step('15 currencies', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  // ---- The Administrator adds a currency ----
  await login(page, c.ADMIN_EMAIL, c.ADMIN_PASSWORD);
  await tab(page, 'Settings');
  const group = page.getByRole('group', { name: 'Add a currency' });
  await group.getByLabel('Currency code').fill('usd');
  await group.getByLabel('Currency name').fill('Dollars');
  await group.getByLabel('Symbol').fill('$');
  await group.getByLabel('Rate (per 1 USD)').fill('1');
  await group.getByRole('button', { name: 'Add currency' }).click();
  assert.match(await group.getByRole('alert').innerText(), /already set up/, 'USD is not an added currency');
  await group.getByLabel('Currency code').fill('zmw');
  assert.equal(await group.getByLabel('Currency code').inputValue(), 'ZMW', 'the code is made capital');
  await group.getByLabel('Currency name').fill('Zambian Kwacha');
  await group.getByLabel('Symbol').fill('K');
  await group.getByLabel('Rate (per 1 USD)').fill('27.5');
  await group.getByRole('button', { name: 'Add currency' }).click();
  await page.getByLabel('Rate for ZMW').waitFor();
  await group.getByLabel('Currency code').fill('ZMW');
  await group.getByLabel('Currency name').fill('Again');
  await group.getByLabel('Symbol').fill('K');
  await group.getByLabel('Rate (per 1 USD)').fill('2');
  await group.getByRole('button', { name: 'Add currency' }).click();
  assert.match(await group.getByRole('alert').innerText(), /already in the list/);
  for (const field of ['Currency code', 'Currency name', 'Symbol', 'Rate (per 1 USD)']) await group.getByLabel(field).fill('');
  await shot(page, 'settings-currencies', { full: true });
  await page.getByRole('button', { name: 'Save settings' }).click();
  await page.getByRole('status').filter({ hasText: 'Saved' }).waitFor();
  await page.waitForTimeout(1500);
  assert.equal(await page.getByRole('button', { name: 'Remove ZMW' }).count(), 0, 'a saved currency cannot be removed');
  const admin = await tokenFor(c.ADMIN_EMAIL, c.ADMIN_PASSWORD);
  let st = await stateOf(admin);
  assert.deepEqual(st.collections.settings[0].currencies, [ZMW]);
  assert.ok(st.collections.audits.some(a => a.action === 'Update Settings' && a.details.includes('ZMW 27.5 cash')), 'audited');

  // ---- The server's rules ----
  const bad = [
    { ...ZMW, code: 'zmw' }, { ...ZMW, code: 'BWP' }, { ...ZMW, rate: 0 }, { ...ZMW, rate: -2 }, { ...ZMW, name: '' }, { ...ZMW, symbol: 'TOOLONG' },
    { ...ZMW, cash: 'yes' },
  ];
  for (const b of bad) assert.equal((await saveSettings(admin, { currencies: [b] })).status, 400, JSON.stringify(b));
  assert.equal((await saveSettings(admin, { currencies: [ZMW, ZMW] })).status, 400, 'duplicate code');
  assert.equal((await saveSettings(await tokenFor(MANAGER, c.STAFF_PASSWORD), { currencies: [ZMW, { ...ZMW, code: 'MWK' }] })).status, 403, 'only an administrator');
  // A screen from before currencies existed saves the settings without them: they stay
  assert.equal((await saveSettings(admin, { vatRate: 15.5 }, ['currencies'])).status, 200);
  assert.deepEqual((await stateOf(admin)).collections.settings[0].currencies, [ZMW], 'kept when an old screen saves');
  await logout(page);

  // ---- The Restaurant terminal: sell in the new currency ----
  await login(page, MANAGER, c.STAFF_PASSWORD);
  await tab(page, 'Point of Sale');
  await page.getByRole('button', { name: /Restaurant/ }).first().click();
  await page.getByText('Terminal Test Burger Patty', { exact: true }).first().click();
  const currency = selectWithOption(page, 'BWP - ');
  await currency.waitFor();
  const tillOptions = await currency.locator('option').allInnerTexts();
  assert.ok(tillOptions.some(o => o.startsWith('ZMW')), `ZMW is offered at the till: ${tillOptions.join('|')}`);
  await currency.selectOption('ZMW');
  await selectWithOption(page, 'Mobile Pay').selectOption('Cash');
  await page.getByPlaceholder('0.00').last().fill('400');
  await page.getByText('K343.75').first().waitFor();
  await page.getByRole('button', { name: /Transmit Ticket Order/ }).click();
  await page.getByRole('dialog', { name: 'POS receipt' }).waitFor();
  await page.getByRole('dialog', { name: 'POS receipt' }).getByRole('button', { name: 'Close' }).last().click();
  await page.waitForTimeout(1500);
  st = await stateOf(admin);
  const sale = st.collections.orders.find(o => o.currency === 'ZMW');
  assert.ok(sale && sale.exchangeRate === 27.5 && sale.totalPriceUSD === 12.5, 'the sale is in ZMW at the rate');

  // ---- An expense in the new currency ----
  await tab(page, 'Expenses');
  const form = page.locator('form[aria-label="Expense"]');
  await form.getByLabel('Currency').selectOption('ZMW');
  assert.ok(await form.getByLabel('Date').isVisible());
  await form.getByLabel('Date').fill(new Date().toISOString().slice(0, 10));
  await form.getByLabel('Category').selectOption('Utilities');
  await form.getByLabel('Department / cost centre').selectOption('Administration');
  await form.getByLabel('Supplier / payee').fill('Test Power Co');
  await form.getByLabel('Description').fill('Generator fuel');
  await form.getByLabel('Amount', { exact: true }).fill('550');
  await page.getByRole('button', { name: 'Save expense' }).click();
  await page.getByRole('status').filter({ hasText: 'Test Power Co' }).waitFor();
  await page.waitForTimeout(1500);
  st = await stateOf(admin);
  const expense = st.collections.expenses.find(e => e.payee === 'Test Power Co');
  assert.deepEqual([expense.currency, expense.exchangeRate, expense.amountUSD], ['ZMW', 27.5, 20], 'USD value of the expense');
  const base = { ...expense, id: 'EXP-x' };
  const send = data => api('POST', '/changes', { batchId: 'BT-' + Math.random(), ops: [{ type: 'insert', collection: 'expenses', id: 'EXP-x', data }] }, admin);
  assert.equal((await send({ ...base, currency: 'XXX' })).status, 400, 'an unknown currency is refused');

  // ---- Closing a session counts the new currency too ----
  await tab(page, 'Point of Sale');
  await page.getByRole('button', { name: /Restaurant/ }).first().click();
  await page.getByRole('button', { name: 'Close session' }).click();
  await page.getByLabel('Cash counted (ZMW)').waitFor();
  await page.getByLabel('Cash counted (USD)').fill('0');
  await page.getByLabel('Cash counted (ZAR)').fill('0');
  await page.getByLabel('Cash counted (BWP)').fill('0');
  assert.ok(await page.getByRole('button', { name: 'Submit count and close' }).isDisabled(), 'the ZMW count is needed before closing');
  await page.getByLabel('Cash counted (ZMW)').fill('400');
  await page.getByRole('button', { name: 'Submit count and close' }).click();
  await page.getByRole('button', { name: 'Close report' }).waitFor();
  const z = await page.getByRole('dialog', { name: /^Z-Report/ }).innerText();
  assert.ok(z.includes('ZMW') && z.includes('343.75'), `the Z-report has a ZMW row: ${z}`);
  await shot(page, 'z-report-currency', { locator: page.getByRole('dialog', { name: /^Z-Report/ }).locator('> div') });
  await page.getByRole('button', { name: 'Close report' }).click();
  await logout(page);

  // ---- Switching it off stops new use; the history stays readable ----
  assert.equal((await saveSettings(admin, { currencies: [{ ...ZMW, active: false }] })).status, 200);
  await login(page, MANAGER, c.STAFF_PASSWORD);
  await tab(page, 'Point of Sale');
  await page.getByRole('button', { name: /Cafe Bar/ }).first().click();
  assert.ok(!(await selectWithOption(page, 'BWP - ').locator('option').allInnerTexts()).some(o => o.startsWith('ZMW')), 'ZMW is no longer offered at the till');
  await tab(page, 'Expenses');
  assert.ok(!(await page.locator('form[aria-label="Expense"]').getByLabel('Currency').locator('option').allInnerTexts()).includes('ZMW'), 'nor in expenses');
  await page.getByRole('button', { name: new RegExp('Test Power Co') }).first().waitFor().catch(() => {});
  assert.ok((await page.locator('body').innerText()).includes('K550.00') || (await page.locator('body').innerText()).includes('550.00'), 'the old expense still shows');
  await logout(page);

  assert.deepEqual(errors, [], 'no page errors');
  console.log('  currency checks passed');
});
