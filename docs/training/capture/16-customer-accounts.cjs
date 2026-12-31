// Step 16: Customer Accounts. Finance opens accounts, a till charges meals to one, the server holds the credit limit,
// Finance records a payment and prints the month-end statement. This step checks the page and the server rules as it
// goes, and fails if anything is off.
const assert = require('assert/strict');
const { BASE, login, logout, tab, shot, mark, unmark, step } = require('./lib.cjs');

const FINANCE = 'lerato.banda@crescent.example';
const MANAGER = 'neo.dube@crescent.example';
const RECEPTION = 'thandi.moyo@crescent.example';
const GATE = 'kabelo.mokoena@crescent.example';

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const tokenFor = async (email, password) => (await api('POST', '/login', { email, password })).json.token;
const state = async token => (await api('GET', '/state?since=', null, token)).json;
const selectWithOption = (page, text) => page.locator('select').filter({ has: page.locator('option', { hasText: text }) }).first();
async function addItem(page, name, times = 1) {
  for (let i = 0; i < times; i++) { await page.getByText(name, { exact: true }).first().click(); await page.waitForTimeout(200); }
}
const closeReceipt = async page => { await page.getByRole('dialog', { name: 'POS receipt' }).getByRole('button', { name: 'Close' }).last().click(); await page.waitForTimeout(300); };
const accountForm = page => page.locator('form[aria-label="Customer account"]');
const paymentForm = page => page.locator('form[aria-label="Account payment"]');
const row = (page, name) => page.locator('tbody tr').filter({ has: page.getByRole('rowheader', { name: new RegExp(name) }) });

async function openAccount(page, a) {
  await page.getByRole('button', { name: 'New account' }).click();
  const f = accountForm(page);
  await f.getByLabel('Customer or company name').fill(a.name);
  await f.getByLabel('Type').selectOption(a.kind);
  await f.getByLabel('Contact person').fill(a.contact);
  await f.getByLabel('Email').fill(a.email);
  await f.getByLabel('Phone').fill(a.phone);
  if (a.limit) await f.getByLabel('Credit limit (USD, blank for none)').fill(String(a.limit));
  await f.getByLabel('Payment terms').selectOption(a.terms);
  await page.getByRole('button', { name: 'Open account' }).click();
  await page.getByRole('status').filter({ hasText: a.name }).waitFor();
}

step('16 customer accounts', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const admin = await tokenFor(process.env.ADMIN_EMAIL || c.ADMIN_EMAIL, c.ADMIN_PASSWORD);
  const salad = (await state(admin)).collections.posItems.find(i => i.name === 'Crescent Caesar Salad');
  assert.ok(salad, 'the seeded menu has the salad');
  const limit = Math.ceil(salad.priceUSD * 3);

  // ---- Finance opens two accounts ----
  await login(page, FINANCE, c.STAFF_PASSWORD);
  await tab(page, 'Customer Accounts');
  await page.getByText('No customer accounts yet.').waitFor();
  await openAccount(page, { name: 'Baobab Safaris (Pty) Ltd', kind: 'Company', contact: 'Thandi Example', email: 'accounts@baobab.example', phone: '+267 555 0100', limit, terms: 'Month end' });
  await openAccount(page, { name: 'Moyo Family Trust', kind: 'Individual', contact: 'Kgosi Moyo', email: 'moyo@trust.example', phone: '+267 555 0101', terms: '30 days' });
  await page.getByRole('cell', { name: 'CA-00002', exact: true }).waitFor();
  assert.equal(await row(page, 'Baobab').getByRole('cell', { name: 'CA-00001', exact: true }).count(), 1, 'numbered by the server');

  // A duplicate name is refused, with a message
  await page.getByRole('button', { name: 'New account' }).click();
  await accountForm(page).getByLabel('Customer or company name').fill('baobab safaris (pty) ltd');
  await page.getByRole('button', { name: 'Open account' }).click();
  await page.getByRole('alert').filter({ hasText: 'already an account named' }).waitFor();
  await page.getByRole('button', { name: 'Cancel' }).click();

  // The second account is put on hold: the tills no longer offer it
  await page.getByRole('button', { name: 'Edit Moyo Family Trust' }).click();
  await accountForm(page).getByLabel('Status').selectOption('On hold');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('status').filter({ hasText: 'Moyo Family Trust' }).waitFor();
  await logout(page);

  // ---- Receptionist charges dinner to the account at the Restaurant ----
  await login(page, RECEPTION, c.STAFF_PASSWORD);
  assert.equal(await page.locator('aside').getByRole('button', { name: 'Customer Accounts', exact: true }).count(), 0, 'no menu item for a receptionist');
  await tab(page, 'Point of Sale');
  await page.getByRole('button', { name: /Restaurant/ }).first().click();
  await page.waitForTimeout(400);
  if (await page.getByRole('button', { name: 'Open POS session' }).count()) {
    await page.getByLabel('Opening cash (USD)').fill('50');
    await page.getByRole('button', { name: 'Open POS session' }).click();
    await page.waitForTimeout(1200);
  }
  await addItem(page, 'Crescent Caesar Salad', 2);
  const waiter = selectWithOption(page, 'Naledi Sebego');
  await waiter.selectOption(await waiter.locator('option', { hasText: 'Naledi Sebego' }).getAttribute('value'));
  await page.locator('#accountCharge').check();
  const pick = page.locator('#accountPick');
  assert.deepEqual(await pick.locator('option').allInnerTexts(), ['-- Choose an account --', 'CA-00001 · Baobab Safaris (Pty) Ltd'], 'the held account is not offered');
  await page.getByRole('button', { name: /Charge to Customer Account/ }).isDisabled();
  await pick.selectOption({ label: 'CA-00001 · Baobab Safaris (Pty) Ltd' });
  assert.equal(await page.getByText('Payment', { exact: true }).count(), 0, 'no payment method when charged to an account');
  await mark(page.getByRole('button', { name: /Charge to Customer Account/ }));
  await shot(page, 'accounts-pos-charge', { full: true });
  await unmark(page);
  await page.getByRole('button', { name: /Charge to Customer Account/ }).click();
  const receipt = page.getByRole('dialog', { name: 'POS receipt' });
  await receipt.waitFor();
  const printed = await receipt.innerText();
  assert.match(printed, /CUSTOMER ACCOUNT - NOT YET PAID/);
  assert.match(printed, /Baobab Safaris/);
  assert.match(printed, /Signature/);
  await closeReceipt(page);

  // Another three would take the account over its limit: the till says so and prints nothing
  await addItem(page, 'Crescent Caesar Salad', 2);
  await page.locator('#accountCharge').check();
  await page.locator('#accountPick').selectOption({ label: 'CA-00001 · Baobab Safaris (Pty) Ltd' });
  await page.getByRole('button', { name: /Charge to Customer Account/ }).click();
  await page.getByText(/over the credit limit of USD/).waitFor();
  assert.equal(await receipt.count(), 0, 'no receipt for a refused charge');
  await page.getByRole('button', { name: /^Clear/ }).first().click().catch(() => {});

  // The receptionist's copy of the accounts holds names only
  const thandi = await tokenFor(RECEPTION, c.STAFF_PASSWORD);
  const seen = await state(thandi);
  const baobabSeen = seen.collections.customerAccounts.find(a => a.name.startsWith('Baobab'));
  assert.ok(baobabSeen && baobabSeen.creditLimitUSD === 0 && baobabSeen.email === '' && baobabSeen.contactPerson === '', 'contact details and limits are not sent to the till');
  assert.deepEqual(seen.collections.accountPayments, [], 'payments are not sent to the till');
  await logout(page);

  // ---- The server decides, whatever a screen sends ----
  const sales = (await state(admin)).collections.orders.filter(o => o.customerAccountId);
  assert.equal(sales.length, 1);
  const first = sales[0];
  assert.equal(first.customerAccountName, 'Baobab Safaris (Pty) Ltd');
  assert.equal(first.paymentMethod, undefined);
  const accounts = (await state(admin)).collections.customerAccounts;
  const baobab = accounts.find(a => a.name.startsWith('Baobab'));
  const moyo = accounts.find(a => a.name.startsWith('Moyo'));
  const send = (token, extra, over = {}) => api('POST', '/changes', { batchId: 'BT-' + Math.random().toString(36).slice(2), ops: [{ type: 'insert', collection: 'orders', id: 'ORD-X' + Math.random().toString(36).slice(2, 8), data: { ...first, id: 'ORD-X' + Math.random().toString(36).slice(2, 8), orderNumber: 'ORD-20990101-' + Math.floor(Math.random() * 900 + 100), ...extra, ...over } }] }, token);
  const clone = (extra, token = thandi) => { const id = 'O-' + Math.random().toString(36).slice(2, 10); return api('POST', '/changes', { batchId: 'BT-' + id, ops: [{ type: 'insert', collection: 'orders', id, data: { ...first, id, orderNumber: 'ORD-T-' + id, ...extra } }] }, token); };
  let r = await clone({ customerAccountId: moyo.id });
  assert.equal(r.status, 409); assert.match(r.json.error, /on hold/);
  r = await clone({ customerAccountId: baobab.id, totalPriceUSD: limit + 1 });
  assert.equal(r.status, 409); assert.match(r.json.error, /credit limit/);
  r = await clone({ customerAccountId: baobab.id, paymentMethod: 'Cash' });
  assert.equal(r.status, 400, 'an account sale is not paid at the till');
  r = await clone({ customerAccountId: baobab.id, guestBookingId: 'B001' });
  assert.equal(r.status, 400, 'not a room and an account at once');
  r = await clone({ customerAccountId: 'CA-NOPE' });
  assert.equal(r.status, 409); assert.match(r.json.error, /no longer exists/);
  r = await api('POST', `/accounts/${baobab.id}/check`, { amountUSD: limit }, thandi);
  assert.equal(r.status, 409, 'the pre-check agrees');
  r = await api('POST', `/accounts/${baobab.id}/check`, { amountUSD: 1 }, thandi);
  assert.equal(r.status, 200);
  const insertAccount = (token, name) => api('POST', '/changes', { batchId: 'BT-' + name, ops: [{ type: 'insert', collection: 'customerAccounts', id: 'CA-' + name, data: { ...baobab, id: 'CA-' + name, name } }] }, token);
  assert.equal((await insertAccount(thandi, 'Sneaky')).status, 403, 'a receptionist cannot open accounts');
  assert.equal((await insertAccount(await tokenFor(GATE, c.STAFF_PASSWORD), 'Sneaky2')).status, 403, 'nor a cashier');

  // ---- Finance sees the balance, records a payment and prints the statement ----
  await login(page, FINANCE, c.STAFF_PASSWORD);
  await tab(page, 'Customer Accounts');
  const owed = Math.round(salad.priceUSD * 2 * 100) / 100;
  await row(page, 'Baobab').getByRole('cell', { name: new RegExp(`\\$?${owed.toFixed(2).replace('.', '\\.')}`) }).first().waitFor();
  await page.getByRole('button', { name: 'Open Baobab Safaris (Pty) Ltd' }).click();
  await page.getByRole('region', { name: 'Statement for Baobab Safaris (Pty) Ltd' }).waitFor();
  const statement = await page.getByRole('region', { name: /Statement for Baobab/ }).innerText();
  assert.match(statement, /Crescent Caesar Salad/);
  await mark(page.getByRole('region', { name: /Statement for Baobab/ }));
  await shot(page, 'accounts-statement', { full: true });
  await unmark(page);

  const part = Math.round(owed / 2 * 100) / 100;
  await page.getByRole('button', { name: 'Record a payment from Baobab Safaris (Pty) Ltd' }).click();
  const modal = page.getByRole('dialog', { name: /Payment from Baobab/ });
  await modal.waitFor();
  const dueList = modal.getByRole('list', { name: 'Orders due' });
  assert.match(await dueList.innerText(), /Crescent Caesar Salad/, 'the modal lists the orders due with their items');
  assert.match(await modal.innerText(), new RegExp(`Balance due \\$${owed.toFixed(2).replace('.', '\\.')}`));
  const pf = paymentForm(page);
  assert.equal(await pf.getByLabel('Amount tendered').inputValue(), owed.toFixed(2), 'the tendered amount starts at the balance');
  assert.deepEqual(await pf.getByLabel('Payment method').locator('option').allInnerTexts(), ['Bank Transfer', 'Cash', 'Card', 'Mobile Pay', 'Cheque']);
  await pf.getByLabel('Payment method').selectOption('Bank Transfer');
  await pf.getByLabel('Amount tendered').fill(String(part));
  await pf.getByLabel('Reference (slip, transfer no, cheque no)').fill('EFT-4471');
  assert.match(await modal.innerText(), /Balance after payment/);
  await shot(page, 'accounts-payment', { locator: modal });
  await page.getByRole('button', { name: 'Record payment' }).click();
  await page.getByRole('status').filter({ hasText: 'Payment of' }).waitFor();
  await page.getByText('AR-00001').first().waitFor();
  const afterPay = (await state(admin)).collections;
  assert.equal(afterPay.accountPayments.length, 1);
  assert.equal(afterPay.accountPayments[0].receivedBy, 'Lerato Banda');
  assert.ok(afterPay.audits.some(a => a.action === 'Account Payment' && a.details.includes('AR-00001') && a.details.includes('Baobab')), 'audited');
  assert.ok(afterPay.audits.some(a => a.action === 'Account Charge' && a.details.includes('Baobab')), 'the charge was audited');
  assert.ok(afterPay.audits.some(a => a.action === 'Create Customer Account'), 'opening was audited');
  assert.ok(afterPay.audits.some(a => a.action === 'Update Customer Account' && a.details.includes('status Active → On hold')), 'the hold was audited');
  assert.equal(await page.getByRole('button', { name: /^Delete payment/ }).count(), 0, 'Finance cannot delete a payment');
  r = await api('POST', '/changes', { batchId: 'BT-delpay', ops: [{ type: 'delete', collection: 'accountPayments', id: afterPay.accountPayments[0].id }] }, await tokenFor(FINANCE, c.STAFF_PASSWORD));
  assert.equal(r.status, 403);
  r = await api('POST', '/changes', { batchId: 'BT-editpay', ops: [{ type: 'update', collection: 'accountPayments', id: afterPay.accountPayments[0].id, data: { ...afterPay.accountPayments[0], amount: 1 }, version: 1 }] }, await tokenFor(FINANCE, c.STAFF_PASSWORD));
  assert.equal(r.status, 403, 'a payment cannot be edited');

  // Month-end statements, and the printed page
  await page.getByRole('tab', { name: 'Month-end statements' }).click();
  const mrow = page.locator('tbody tr').filter({ hasText: 'Baobab' });
  await mrow.waitFor();
  assert.match(await mrow.innerText(), new RegExp(`${(owed - part).toFixed(2).replace('.', '\\.')}`), 'closing balance after the part payment');
  await shot(page, 'accounts-month-end', { full: true });
  const [popup] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Print statement for Baobab Safaris (Pty) Ltd' }).click()]);
  await popup.waitForLoadState();
  const printedPage = await popup.innerText('body');
  assert.match(printedPage, /Statement of account/); assert.match(printedPage, /CA-00001/); assert.match(printedPage, /Crescent Caesar Salad/); assert.match(printedPage, /EFT-4471/);
  await popup.close();

  // Clear the account: tender more than is owed, in cash. Only the balance is taken and the rest is change
  await page.getByRole('tab', { name: 'Accounts' }).click();
  await page.getByRole('button', { name: 'Record a payment from Baobab Safaris (Pty) Ltd' }).click();
  const clear = paymentForm(page);
  const rest = Math.round((owed - part) * 100) / 100;
  assert.equal(await clear.getByLabel('Amount tendered').inputValue(), rest.toFixed(2));
  await clear.getByLabel('Payment method').selectOption('Cash');
  await clear.getByLabel('Amount tendered').fill(String(rest + 10));
  assert.match(await page.getByRole('dialog', { name: /Payment from Baobab/ }).innerText(), /Change to give back\s*\$10\.00/);
  await page.getByRole('button', { name: 'Record payment' }).click();
  await page.getByRole('status').filter({ hasText: 'The account is cleared' }).waitFor();
  assert.match(await page.getByRole('status').filter({ hasText: 'The account is cleared' }).innerText(), /Change due: \$10\.00/);
  const cleared = (await state(admin)).collections.accountPayments;
  assert.equal(cleared.length, 2);
  assert.equal(cleared.find(p => p.method === 'Cash').amountUSD, rest, 'only the balance was taken');
  await logout(page);

  // ---- A manager voids the charge: the balance follows; accounts with history cannot be deleted ----
  const neo = await tokenFor(MANAGER, c.STAFF_PASSWORD);
  r = await api('POST', `/sales/${first.id}/void`, { reason: 'Customer disputed it', restock: true }, neo);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  await login(page, MANAGER, c.STAFF_PASSWORD);
  await tab(page, 'Customer Accounts');
  await row(page, 'Baobab').waitFor();
  const baobabRow = await row(page, 'Baobab').innerText();
  assert.match(baobabRow, new RegExp(`-\\$?${owed.toFixed(2).replace('.', '\\.')}|\\$-${owed.toFixed(2).replace('.', '\\.')}|-?USD ?-?${owed.toFixed(2).replace('.', '\\.')}`), `a void leaves the payment as a credit: ${baobabRow}`);
  r = await api('POST', '/changes', { batchId: 'BT-delacc', ops: [{ type: 'delete', collection: 'customerAccounts', id: baobab.id }] }, neo);
  assert.equal(r.status, 409); assert.match(r.json.error, /Closed instead/);
  await page.getByRole('button', { name: 'Delete Moyo Family Trust' }).click();
  await row(page, 'Moyo').waitFor({ state: 'detached' });
  assert.ok((await state(admin)).collections.audits.some(a => a.action === 'Delete Customer Account' && a.details.includes('Moyo')), 'deleting is audited');
  // Sales shows where it was charged, and Transactions has its own type
  await tab(page, 'Transactions');
  await page.locator('tbody span').filter({ hasText: 'Account charge' }).first().waitFor();
  assert.deepEqual(errors, [], 'no page errors');
});
