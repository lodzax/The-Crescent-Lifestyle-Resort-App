// Step 11: Inventory selling prices, row actions and bulk price changes, and Stock Issuing to the Kitchen and Cafe Bar.
// It also checks the server rules as it goes, and fails if anything is off.
const assert = require('assert/strict');
const { BASE, login, logout, tab, shot, step } = require('./lib.cjs');

const MANAGER = 'neo.dube@crescent.example';
const FINANCE = 'lerato.banda@crescent.example';
const CHEF = 'tumelo.phiri@crescent.example';

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const tokenFor = async (email, pw) => (await api('POST', '/login', { email, password: pw })).json.token;
const stateOf = async token => (await api('GET', '/state?since=', null, token)).json;
const row = (page, text) => page.locator('tbody tr').filter({ hasText: text });

async function addItem(page, { name, sku, dept, stock, min, cost, price }) {
  await page.getByRole('button', { name: /Add Strategic SKU/ }).click();
  const form = page.locator('form').filter({ hasText: 'Add New Inventory Asset' });
  await form.getByPlaceholder('e.g. Kobe Beef Ribeye Select').fill(name);
  await form.getByPlaceholder('REST-KOBE-STEAK').fill(sku);
  await form.locator('select').first().selectOption(dept);
  await form.getByPlaceholder('e.g. 50.0').fill(stock);
  await form.getByPlaceholder('e.g. 10.0').fill(min);
  await form.getByPlaceholder('22.50').fill(cost);
  await form.getByLabel('Selling Price (USD)').fill(price);
  await form.getByRole('button', { name: /^(?!Cancel)/ }).last().click();
  await row(page, name).first().waitFor();
}

step('11 stock issuing', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await login(page, MANAGER, c.STAFF_PASSWORD);

  // ---- Selling price on the add form and in the table ----
  await tab(page, 'Inventory');
  await page.getByRole('group', { name: 'View mode' }).getByRole('button', { name: /list/i }).click();
  await addItem(page, { name: 'Test Arabica Beans', sku: 'cafe-arabica', dept: 'Cafe', stock: '50', min: '5', cost: '10', price: '18' });
  await addItem(page, { name: 'Test Oat Milk', sku: 'cafe-oatmilk', dept: 'Cafe', stock: '30', min: '5', cost: '2', price: '5' });
  assert.match(await row(page, 'Test Arabica Beans').innerText(), /\$18\.00/);
  const heads = (await page.locator('thead th').allInnerTexts()).map(h => h.toLowerCase());
  assert.ok(heads.includes('selling price') && heads.includes('actions') && !heads.includes('delete'), 'columns: ' + heads);

  // ---- View, Update ----
  await page.getByLabel('Search inventory').fill('Arabica').catch(() => {});
  await page.getByRole('button', { name: 'View Test Arabica Beans' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.waitFor();
  assert.match(await dlg.innerText(), /Selling price[\s\S]*\$18\.00/);
  assert.match(await dlg.innerText(), /Nothing has been issued yet/);
  await page.keyboard.press('Escape');
  await dlg.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Update Test Arabica Beans' }).click();
  await dlg.getByLabel('Selling price (USD)').fill('20');
  await dlg.getByLabel('Cost price (USD)').fill('11');
  await dlg.getByRole('button', { name: 'Save changes' }).click();
  await dlg.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.body.innerText.includes('$20.00'));
  assert.match(await row(page, 'Test Arabica Beans').innerText(), /\$11\.00[\s\S]*\$20\.00/);

  // ---- Bulk selling price ----
  await page.getByLabel('Search inventory').fill('Test ');
  await page.getByLabel('Select all items on this page').check();
  const bulk = page.getByRole('form', { name: 'Bulk selling price' });
  await bulk.waitFor();
  assert.match(await bulk.innerText(), /2 items selected/);
  await bulk.getByLabel('Change selling price').selectOption('increase');
  await bulk.getByLabel('Percentage (%)').fill('10');
  await bulk.getByRole('button', { name: 'Apply to selected' }).click();
  await page.waitForFunction(() => document.body.innerText.includes('$22.00') && document.body.innerText.includes('$5.50'));
  assert.equal(await bulk.count(), 0, 'selection is cleared');
  await page.getByLabel('Select all items on this page').check();
  await bulk.getByLabel('Change selling price').selectOption('set');
  await bulk.getByLabel('New price (USD)').fill('7');
  await shot(page, 'inventory-actions', { full: true });
  await bulk.getByRole('button', { name: 'Apply to selected' }).click();
  await page.waitForFunction(() => (document.body.innerText.match(/\$7\.00/g) || []).length >= 2);
  // A menu item that sells from a stock item follows the bulk change
  await page.getByLabel('Search inventory').fill('Dom P');
  await page.getByLabel('Select all items on this page').check();
  await bulk.getByLabel('Change selling price').selectOption('increase');
  await bulk.getByLabel('Percentage (%)').fill('10');
  await bulk.getByRole('button', { name: 'Apply to selected' }).click();
  await page.waitForFunction(() => document.body.innerText.includes('$60.50'));
  const mgr = await tokenFor(MANAGER, c.STAFF_PASSWORD);
  let state = await stateOf(mgr);
  assert.equal(state.collections.posItems.find(i => i.id === 'POS005').priceUSD, 60.5, 'menu price follows');

  // ---- Stock Issuing ----
  const arabica = () => stateOf(mgr).then(s => s.collections.inventory.find(i => i.name === 'Test Arabica Beans'));
  await tab(page, 'Stock Issuing');
  const issue = async (destination, item, qty, who) => {
    const form = page.getByRole('form', { name: 'Issue stock' });
    await form.getByLabel('Issue to').selectOption(destination);
    await form.getByLabel('Collected by').fill(who);
    await form.getByLabel('Item 1').selectOption({ label: item });
    await form.getByLabel('Quantity 1').fill(qty);
    await form.getByRole('button', { name: 'Issue stock' }).click();
    await page.getByRole('status').filter({ hasText: 'Issued to the ' + destination }).waitFor();
  };
  await issue('Cafe Bar', 'Test Arabica Beans (CAFE-ARABICA) - 50 kgs in stock', '5', 'Mpho Ndlovu');
  await page.getByRole('button', { name: /ISS-CRES-00001/ }).waitFor();
  await issue('Kitchen', 'Test Oat Milk (CAFE-OATMILK) - 30 kgs in stock', '2', 'Tumelo Phiri');
  await page.getByRole('button', { name: /ISS-CRES-00002/ }).waitFor();
  assert.equal((await arabica()).stock, 45, 'stock taken off the shelf by the server');
  assert.match(await page.getByTestId('summary-cafe-bar').innerText(), /\$55\.00/);
  assert.match(await page.getByTestId('summary-kitchen').innerText(), /\$4\.00/);

  // Close the Cafe Bar issue: 1 kg returned, 0.5 kg wasted, 3.5 kg used
  await page.getByRole('button', { name: /ISS-CRES-00001/ }).click();
  await page.getByRole('button', { name: 'Close this issue' }).click();
  await page.getByLabel('Returned Test Arabica Beans').fill('1');
  await page.getByLabel('Wasted Test Arabica Beans').fill('0.5');
  await page.getByRole('button', { name: 'Close issue', exact: true }).click();
  await page.waitForFunction(() => document.body.innerText.includes('Closed by Neo Dube'));
  assert.equal((await arabica()).stock, 46, 'returned stock is back on the shelf');
  assert.match(await page.getByTestId('summary-cafe-bar').innerText(), /Used \(closed\)\s*\$38\.50/);
  assert.match(await page.getByTestId('summary-cafe-bar').innerText(), /Wasted \(closed\)\s*\$5\.50/);
  // Filters
  await page.getByLabel('Filter by destination').selectOption('Kitchen');
  await page.waitForFunction(() => !document.body.innerText.includes('ISS-CRES-00001'));
  await page.getByLabel('Filter by destination').selectOption('All');
  await page.getByLabel('Filter by status').selectOption('Open');
  await page.waitForFunction(() => !document.body.innerText.includes('ISS-CRES-00001') && document.body.innerText.includes('ISS-CRES-00002'));
  await page.getByLabel('Filter by status').selectOption('All');

  await shot(page, 'stock-issuing', { full: true });

  // Over-issuing is refused with a message, and nothing is taken
  const form = page.getByRole('form', { name: 'Issue stock' });
  await form.getByLabel('Collected by').fill('Someone');
  await form.getByLabel('Item 1').selectOption({ label: 'Test Arabica Beans (CAFE-ARABICA) - 46 kgs in stock' });
  await form.getByLabel('Quantity 1').fill('47');
  await form.getByRole('button', { name: 'Issue stock' }).click();
  await form.getByRole('alert').waitFor();
  assert.match(await form.getByRole('alert').innerText(), /only 46 kgs/);
  await form.getByLabel('Quantity 1').fill('');
  await form.getByLabel('Collected by').fill('');


  // The Inventory view now shows the item's issue history
  await tab(page, 'Inventory');
  await page.getByLabel('Search inventory').fill('Arabica');
  await page.getByRole('button', { name: 'View Test Arabica Beans' }).click();
  assert.match(await page.getByRole('dialog').innerText(), /ISS-CRES-00001[\s\S]*Cafe Bar[\s\S]*Closed/);
  await page.keyboard.press('Escape');
  await logout(page);

  // ---- Roles ----
  await login(page, FINANCE, c.STAFF_PASSWORD);
  await tab(page, 'Stock Issuing');
  assert.equal(await page.getByRole('form', { name: 'Issue stock' }).count(), 0, 'Finance cannot issue');
  await page.getByText('Your role can view issues').waitFor();
  await logout(page);
  await login(page, 'thandi.moyo@crescent.example', c.STAFF_PASSWORD);
  assert.equal(await page.locator('aside').getByRole('button', { name: 'Stock Issuing', exact: true }).count(), 0);
  await logout(page);

  // ---- The server's own rules ----
  const base = { id: 'ISS-api', issueNumber: 'forged', date: '2026-03-01', destination: 'Kitchen', purpose: 'Meal production', collectedBy: 'X', notes: '', status: 'Closed', issuedBy: 'forged', totalCostUSD: 1, timestamp: '2001-01-01T00:00:00.000Z' };
  const ins = (token, id, items, patch = {}) => api('POST', '/changes', { batchId: 'BT-' + Math.random().toString(36).slice(2), ops: [{ type: 'insert', collection: 'stockIssues', id, data: { ...base, id, items, ...patch } }] }, token);
  const item = await arabica();
  const line = q => [{ inventoryId: item.id, name: 'forged', sku: 'forged', unit: 'x', quantity: q, unitCostUSD: 0.01, returned: 5, wasted: 5 }];
  const fin = await tokenFor(FINANCE, c.STAFF_PASSWORD);
  for (const email of [FINANCE, 'thandi.moyo@crescent.example', 'kabelo.mokoena@crescent.example', 'boitumelo.kgosi@crescent.example']) {
    assert.equal((await ins(await tokenFor(email, c.STAFF_PASSWORD), 'ISS-x', line(1))).status, 403, email);
  }
  const chef = await tokenFor(CHEF, c.STAFF_PASSWORD);
  assert.equal((await ins(chef, 'ISS-big', line(1000))).status, 409, 'cannot issue more than is in stock');
  assert.equal((await ins(chef, 'ISS-neg', line(-1))).status, 400);
  assert.equal((await ins(chef, 'ISS-dup', [...line(1), ...line(1)])).status, 400);
  assert.equal((await ins(chef, 'ISS-dest', line(1), { destination: 'Pool' })).status, 400);
  assert.equal((await arabica()).stock, 46, 'refused issues take nothing');
  assert.equal((await ins(chef, 'ISS-ok', line(1))).status, 200);
  const made = (await stateOf(mgr)).collections.stockIssues.find(i => i.id === 'ISS-ok');
  assert.equal(made.issueNumber, 'ISS-CRES-00003'); assert.equal(made.issuedBy, 'Tumelo Phiri'); assert.equal(made.status, 'Open');
  assert.equal(made.items[0].unitCostUSD, 11, 'cost comes from inventory'); assert.equal(made.items[0].returned, 0); assert.equal(made.items[0].name, 'Test Arabica Beans');
  assert.equal((await arabica()).stock, 45);
  // Close it through the API: too much returned is refused, a proper close works once, and it cannot be deleted
  const closeOp = (token, items) => api('POST', '/changes', { batchId: 'BT-' + Math.random().toString(36).slice(2), ops: [{ type: 'update', collection: 'stockIssues', id: 'ISS-ok', version: undefined, data: { ...made, status: 'Closed', items } }] }, token);
  const v = (await stateOf(mgr)).versions['stockIssues/ISS-ok'];
  const send = (token, items) => api('POST', '/changes', { batchId: 'BT-' + Math.random().toString(36).slice(2), ops: [{ type: 'update', collection: 'stockIssues', id: 'ISS-ok', version: v, data: { ...made, status: 'Closed', items } }] }, token);
  assert.equal((await send(chef, [{ ...made.items[0], returned: 2, wasted: 0 }])).status, 400);
  assert.equal((await send(fin, [{ ...made.items[0], returned: 1, wasted: 0 }])).status, 403);
  assert.equal((await send(chef, [{ ...made.items[0], quantity: 99, returned: 1, wasted: 0 }])).status, 200);
  const closed = (await stateOf(mgr)).collections.stockIssues.find(i => i.id === 'ISS-ok');
  assert.equal(closed.items[0].quantity, 1, 'the issued quantity cannot be changed when closing'); assert.equal(closed.items[0].returned, 1); assert.equal(closed.closedBy, 'Tumelo Phiri');
  assert.equal((await arabica()).stock, 46, 'the returned kg is back');
  const v2 = (await stateOf(mgr)).versions['stockIssues/ISS-ok'];
  const again = await api('POST', '/changes', { batchId: 'BT-z' + Math.random(), ops: [{ type: 'update', collection: 'stockIssues', id: 'ISS-ok', version: v2, data: { ...closed, items: [{ ...closed.items[0], returned: 0 }] } }] }, chef);
  assert.equal(again.status, 409, 'a closed issue cannot be changed');
  const del = await api('POST', '/changes', { batchId: 'BT-d' + Math.random(), ops: [{ type: 'delete', collection: 'stockIssues', id: 'ISS-ok' }] }, mgr);
  assert.equal(del.status, 403);
  // Bad prices are refused
  const bad = await api('POST', '/changes', { batchId: 'BT-p' + Math.random(), ops: [{ type: 'update', collection: 'inventory', id: item.id, version: (await stateOf(mgr)).versions['inventory/' + item.id], before: item, data: { ...item, sellingPriceUSD: -3 } }] }, mgr);
  assert.equal(bad.status, 400);

  // ---- The audit trail ----
  state = await stateOf(mgr);
  const actions = new Set(state.collections.audits.map(a => a.action));
  for (const a of ['Issue Stock', 'Close Stock Issue', 'Bulk Selling Price', 'Update SKU', 'Register SKU']) assert.ok(actions.has(a), `audit log has "${a}"`);
  assert.ok(state.collections.audits.some(a => a.action === 'Close Stock Issue' && /used USD 38\.50, returned USD 11\.00, wasted USD 5\.50/.test(a.details)));
  assert.deepEqual(errors, [], 'no page errors');
  console.log('  stock issuing checks passed');
});
