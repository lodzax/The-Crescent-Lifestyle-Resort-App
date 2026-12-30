// Step 10: the Expenses page. Management and Finance capture, edit, filter and total company spending; other roles
// never see it. This step also checks the page and the server rules as it goes, and fails if anything is off.
const assert = require('assert/strict');
const { BASE, login, logout, tab, shot, mark, unmark, step } = require('./lib.cjs');

const FINANCE = 'lerato.banda@crescent.example';
const MANAGER = 'neo.dube@crescent.example';

const day = (monthsBack, d) => {
  const t = new Date(); t.setUTCDate(1); t.setUTCMonth(t.getUTCMonth() - monthsBack);
  return `${t.toISOString().slice(0, 8)}${String(d).padStart(2, '0')}`;
};
const THIS_MONTH = day(0, 5);
const LAST_MONTH = day(1, 15);

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const tokenFor = async (email, password) => (await api('POST', '/login', { email, password })).json.token;

async function capture(page, e) {
  await form(page).getByLabel('Date', { exact: true }).fill(e.date);
  await form(page).getByLabel('Category').selectOption(e.category);
  await form(page).getByLabel('Department / cost centre').selectOption(e.department);
  await form(page).getByLabel('Supplier / payee').fill(e.payee);
  await form(page).getByLabel('Description').fill(e.description);
  await form(page).getByLabel('Amount', { exact: true }).fill(e.amount);
  await form(page).getByLabel('Currency').selectOption(e.currency);
  await form(page).getByLabel('Payment method').selectOption(e.method);
  await form(page).getByLabel('Invoice / reference no.').fill(e.reference);
  await form(page).getByLabel('Status').selectOption(e.status);
  await page.getByRole('button', { name: 'Save expense' }).click();
  await page.getByRole('status').filter({ hasText: e.payee }).waitFor();
}

const form = page => page.locator('form[aria-label="Expense"]');
const text = (page, id) => page.getByTestId(id).innerText();
const rows = page => page.locator('tbody tr').filter({ has: page.locator('button', { hasText: 'Edit' }) });

step('10 expenses', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  // ---- Finance captures expenses ----
  await login(page, FINANCE, c.STAFF_PASSWORD);
  await tab(page, 'Expenses');
  await page.getByText('No expenses captured yet.').waitFor();

  await capture(page, { date: THIS_MONTH, category: 'Food & Beverage Supplies', department: 'Restaurant', payee: 'Karoo Fresh Produce', description: 'Weekly vegetables and fruit', amount: '250', currency: 'USD', method: 'Bank Transfer', reference: 'KFP-2041', status: 'Pending' });
  await capture(page, { date: LAST_MONTH, category: 'Utilities', department: 'Administration', payee: 'Highveld Power Utility', description: 'Electricity for the month', amount: '1820', currency: 'ZAR', method: 'Bank Transfer', reference: 'HPU-88213', status: 'Paid' });
  await capture(page, { date: THIS_MONTH, category: 'Maintenance & Repairs', department: 'Pool', payee: 'Clearwater Pool Services', description: 'Pump repair', amount: '75.50', currency: 'USD', method: 'Card', reference: 'CPS-317', status: 'Approved' });

  // The server numbers them and records who captured them
  await page.getByRole('cell', { name: 'EXP-CRES-00003', exact: true }).waitFor();
  assert.equal(await rows(page).count(), 2, 'default period is this month: two expenses');
  await page.getByRole('button', { name: 'All time' }).click();
  assert.equal(await rows(page).count(), 3);
  assert.equal(await text(page, 'summary-total-spend'), '$425.50', 'USD 250 + ZAR 1820 (= USD 100) + USD 75.50');
  assert.equal(await text(page, 'summary-paid'), '$100.00');
  assert.equal(await text(page, 'summary-still-to-pay'), '$325.50');
  const zar = rows(page).filter({ hasText: 'Highveld Power Utility' });
  assert.match(await zar.innerText(), /R1,820\.00/);
  assert.match(await zar.innerText(), /\$100\.00/);
  assert.match(await zar.innerText(), /captured by Lerato Banda/);

  // Breakdowns: by category, department and month
  const cat = page.getByRole('region', { name: 'Spend by category' });
  assert.match(await cat.innerText(), /Food & Beverage Supplies[\s\S]*\$250\.00/);
  assert.match(await page.getByRole('region', { name: 'Spend by department' }).innerText(), /Pool[\s\S]*\$75\.50/);
  const months = await page.getByRole('region', { name: 'Spend by month' }).innerText();
  assert.match(months, /\$100\.00/); assert.match(months, /\$325\.50/);

  // Invalid input is refused by the form
  await form(page).getByLabel('Supplier / payee').fill('Someone');
  await form(page).getByLabel('Description').fill('x');
  await form(page).getByLabel('Date', { exact: true }).fill(THIS_MONTH);
  await form(page).getByLabel('Category').selectOption('Other');
  await form(page).getByLabel('Department / cost centre').selectOption('Security');
  await form(page).getByLabel('Amount', { exact: true }).fill('-5');
  await page.getByRole('button', { name: 'Save expense' }).click();
  assert.equal(await rows(page).count(), 3, 'a negative amount is not saved');
  await form(page).getByLabel('Supplier / payee').fill(''); await form(page).getByLabel('Description').fill(''); await form(page).getByLabel('Amount', { exact: true }).fill('');
  await form(page).getByLabel('Category').selectOption(''); await form(page).getByLabel('Department / cost centre').selectOption('');

  // ---- Edit ----
  await page.getByRole('button', { name: 'Edit EXP-CRES-00003' }).click();
  await form(page).getByLabel('Amount', { exact: true }).fill('90');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('status').filter({ hasText: 'Clearwater Pool Services' }).waitFor();
  await page.waitForFunction(() => document.body.innerText.includes('edited by Lerato Banda'));
  assert.equal(await text(page, 'summary-total-spend'), '$440.00');
  await page.getByLabel('Status of EXP-CRES-00003').selectOption('Paid');
  await page.waitForFunction(() => document.querySelector('[data-testid="summary-paid"]').innerText === '$190.00');
  assert.equal(await text(page, 'summary-still-to-pay'), '$250.00');

  // ---- Filters ----
  await page.getByLabel('Filter by category').selectOption('Utilities');
  assert.equal(await rows(page).count(), 1);
  assert.equal(await text(page, 'summary-total-spend'), '$100.00');
  await page.getByLabel('Filter by category').selectOption('All');
  await page.getByLabel('Filter by department').selectOption('Pool');
  assert.equal(await rows(page).count(), 1);
  await page.getByLabel('Filter by department').selectOption('All');
  await page.getByLabel('Filter by status').selectOption('Pending');
  assert.equal(await rows(page).count(), 1);
  assert.equal(await text(page, 'summary-total-spend'), '$250.00');
  await page.getByLabel('Filter by status').selectOption('All');
  await page.getByLabel('Search expenses').fill('hpu-882');
  assert.equal(await rows(page).count(), 1);
  await page.getByLabel('Search expenses').fill('nothing like this');
  await page.getByText('No expenses match these filters.').waitFor();
  await page.getByLabel('Search expenses').fill('');
  await page.getByLabel('From').fill(THIS_MONTH.slice(0, 8) + '01');
  assert.equal(await rows(page).count(), 2, 'a date range leaves out last month');
  await page.getByRole('button', { name: 'All time' }).click();

  // Finance can capture and edit but not delete
  assert.equal(await page.getByRole('button', { name: /^Delete EXP/ }).count(), 0);
  await shot(page, 'expenses', { full: true });
  await logout(page);

  // ---- A General Manager deletes ----
  await login(page, MANAGER, c.STAFF_PASSWORD);
  await tab(page, 'Expenses');
  await page.getByRole('button', { name: 'All time' }).click();
  assert.equal(await rows(page).count(), 3);
  let asked = '';
  page.removeAllListeners('dialog');
  page.once('dialog', d => { asked = d.message(); d.dismiss(); });
  await page.getByRole('button', { name: 'Delete EXP-CRES-00002' }).click();
  assert.match(asked, /EXP-CRES-00002/); assert.equal(await rows(page).count(), 3, 'cancelling the confirmation keeps it');
  page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Delete EXP-CRES-00002' }).click();
  await page.getByRole('cell', { name: 'EXP-CRES-00002', exact: true }).waitFor({ state: 'detached' });
  assert.equal(await rows(page).count(), 2);
  assert.equal(await text(page, 'summary-total-spend'), '$340.00');
  await logout(page);

  // A new expense never reuses the deleted one's number
  await login(page, FINANCE, c.STAFF_PASSWORD);
  await tab(page, 'Expenses');
  await capture(page, { date: THIS_MONTH, category: 'Other', department: 'Security', payee: 'Bokamoso Guarding', description: 'Night guard callout', amount: '40', currency: 'USD', method: 'Cash', reference: '', status: 'Pending' });
  await page.getByRole('cell', { name: 'EXP-CRES-00004', exact: true }).waitFor();
  await logout(page);

  // ---- Roles that are not management ----
  for (const email of ['thandi.moyo@crescent.example', 'kabelo.mokoena@crescent.example', 'tumelo.phiri@crescent.example']) {
    await login(page, email, c.STAFF_PASSWORD);
    assert.equal(await page.locator('aside').getByRole('button', { name: 'Expenses', exact: true }).count(), 0, `${email} has no Expenses menu item`);
    await logout(page);
  }

  // ---- The server's own rules ----
  const good = (id, patch = {}) => ({ id, expenseNumber: '', date: THIS_MONTH, category: 'Other', department: 'Pool', payee: 'Test Payee', description: 'Check', amount: 10, currency: 'USD', exchangeRate: 1, amountUSD: 10, paymentMethod: 'Cash', reference: '', status: 'Pending', notes: '', capturedBy: 'forged', timestamp: '2001-01-01T00:00:00.000Z', ...patch });
  const insert = (token, data) => api('POST', '/changes', { batchId: 'BT-' + Math.random().toString(36).slice(2), ops: [{ type: 'insert', collection: 'expenses', id: data.id, data }] }, token);
  const roles = { receptionist: 'thandi.moyo@crescent.example', cashier: 'kabelo.mokoena@crescent.example', chef: 'tumelo.phiri@crescent.example', butcher: 'mpho.ndlovu@crescent.example', butler: 'boitumelo.kgosi@crescent.example' };
  for (const [role, email] of Object.entries(roles)) {
    const t = await tokenFor(email, c.STAFF_PASSWORD);
    const r = await insert(t, good('EX-api-' + role));
    assert.equal(r.status, 403, `${role} cannot create an expense: ${JSON.stringify(r.json)}`);
    const state = await api('GET', '/state?since=', null, t);
    assert.deepEqual(state.json.collections.expenses, [], `${role} is not sent any expenses`);
  }
  const finance = await tokenFor(FINANCE, c.STAFF_PASSWORD);
  const manager = await tokenFor(MANAGER, c.STAFF_PASSWORD);
  for (const bad of [{ amount: 0, amountUSD: 0 }, { amount: -1, amountUSD: -1 }, { category: 'Gambling' }, { currency: 'EUR' }, { amountUSD: 99 }, { status: 'Lost' }, { date: '31/12/2026' }, { payee: ' ' }]) {
    assert.equal((await insert(finance, good('EX-bad', bad))).status, 400, `refuses ${JSON.stringify(bad)}`);
  }
  // The server sets the number, who captured it and when, whatever the browser sent
  assert.equal((await insert(finance, good('EX-api-ok'))).status, 200);
  const state = (await api('GET', '/state?since=', null, finance)).json;
  const made = state.collections.expenses.find(e => e.id === 'EX-api-ok');
  assert.equal(made.expenseNumber, 'EXP-CRES-00005'); assert.equal(made.capturedBy, 'Lerato Banda'); assert.notEqual(made.timestamp, '2001-01-01T00:00:00.000Z');
  // Finance may not delete; a General Manager may
  const del = (token, id) => api('POST', '/changes', { batchId: 'BT-' + Math.random().toString(36).slice(2), ops: [{ type: 'delete', collection: 'expenses', id }] }, token);
  assert.equal((await del(finance, 'EX-api-ok')).status, 403);
  assert.equal((await del(manager, 'EX-api-ok')).status, 200);

  // ---- The audit trail ----
  const audits = (await api('GET', '/state?since=', null, manager)).json.collections.audits.filter(a => /Expense/.test(a.action));
  const seen = new Set(audits.map(a => a.action));
  for (const a of ['Create Expense', 'Update Expense', 'Delete Expense']) assert.ok(seen.has(a), `audit log has "${a}"`);
  assert.ok(audits.some(a => a.action === 'Update Expense' && /amount 75.5 → 90/.test(a.details) && a.userName === 'Lerato Banda'));
  assert.ok(audits.some(a => a.action === 'Delete Expense' && a.userName === 'Neo Dube' && /Highveld Power Utility/.test(a.details)));

  assert.deepEqual(errors, [], 'no page errors');
  console.log('  expenses checks passed');
});
