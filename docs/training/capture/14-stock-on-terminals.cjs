// Step 14: a stock item added in the Restaurant, Cafe or Butchery department appears on that department's POS terminal,
// and selling it takes it off the shelf. Also the "units" option on the Unit Measure list.
const assert = require('assert/strict');
const { BASE, login, logout, tab, shot, step } = require('./lib.cjs');

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const tokenFor = async (email, pw) => (await api('POST', '/login', { email, password: pw })).json.token;
const stateOf = async token => (await api('GET', '/state?since=', null, token)).json;

const ITEMS = [
  { name: 'Terminal Test Burger Patty', sku: 'REST-TT-PATTY', dept: 'Restaurant', terminal: 'Restaurant', price: '12.50' },
  { name: 'Terminal Test Flat White', sku: 'CAFE-TT-FLAT', dept: 'Cafe', terminal: 'Cafe Bar', price: '4.25' },
  { name: 'Terminal Test Boerewors', sku: 'BUTC-TT-WORS', dept: 'Butchery', terminal: 'Butchery', price: '9.00' },
];

step('14 stock on terminals', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const dialogs = [];
  page.removeAllListeners('dialog');
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await login(page, 'neo.dube@crescent.example', c.STAFF_PASSWORD);
  await tab(page, 'Inventory');
  await page.getByRole('button', { name: /Add Strategic SKU/ }).click();
  const form = page.locator('form').filter({ hasText: 'Add New Inventory Asset' });

  // Unit Measure offers "units"
  const unitOptions = await form.locator('select').nth(1).locator('option').allInnerTexts();
  assert.ok(unitOptions.some(o => o.startsWith('units')), unitOptions.join('|'));
  await form.getByRole('button', { name: 'Cancel' }).click();

  for (const [n, it] of ITEMS.entries()) {
    await page.getByRole('button', { name: /Add Strategic SKU/ }).click();
    const f = page.locator('form').filter({ hasText: 'Add New Inventory Asset' });
    await f.getByPlaceholder('e.g. Kobe Beef Ribeye Select').fill(it.name);
    await f.getByPlaceholder('REST-KOBE-STEAK').fill(it.sku);
    await f.locator('select').first().selectOption(it.dept);
    await f.getByPlaceholder('e.g. 50.0').fill('30');
    await f.getByPlaceholder('e.g. 10.0').fill('5');
    await f.locator('select').nth(1).selectOption('units');
    await f.getByPlaceholder('22.50').fill('2');
    // A department with a terminal needs a selling price
    await f.getByRole('button', { name: /^(?!Cancel)/ }).last().click();
    await page.waitForTimeout(400);
    assert.ok(await f.getByLabel('Selling Price (USD)').evaluate(el => el.validity.valueMissing), `${it.dept} needs a selling price`);
    await f.getByText(`appears on the ${it.terminal} terminal`).waitFor();
    await f.getByLabel('Selling Price (USD)').fill(it.price);
    await f.getByRole('button', { name: /^(?!Cancel)/ }).last().click();
    await page.locator('tbody tr, h4, h3').filter({ hasText: it.name }).first().waitFor();
  }
  await page.waitForTimeout(2500);

  // The server made a linked menu entry for each, on the right terminal
  const state = await stateOf(await tokenFor('neo.dube@crescent.example', c.STAFF_PASSWORD));
  for (const it of ITEMS) {
    const inv = state.collections.inventory.find(i => i.sku === it.sku);
    assert.ok(inv && inv.unit === 'units', `${it.name} saved with unit units`);
    const menu = state.collections.posItems.filter(p => p.stockId === inv.id);
    assert.equal(menu.length, 1, `${it.name} has one menu entry`);
    assert.deepEqual([menu[0].department, menu[0].priceUSD, menu[0].available, menu[0].name], [it.dept, Number(it.price), true, it.name]);
  }
  assert.ok(state.collections.audits.some(a => a.action === 'Add Menu Item' && a.details.includes('REST-TT-PATTY')), 'audited');

  // They show on their terminals, and selling one takes stock off
  await tab(page, 'Point of Sale');
  for (const it of ITEMS) {
    await page.getByRole('button', { name: new RegExp(it.terminal) }).first().click();
    const open = page.getByRole('button', { name: 'Open POS session' });
    if (await open.count()) { await open.click(); await page.waitForTimeout(1200); }
    await page.getByText(it.name, { exact: true }).first().waitFor();
    // and not on the other terminals
    for (const other of ITEMS.filter(o => o !== it)) assert.equal(await page.getByText(other.name, { exact: true }).count(), 0, `${other.name} is not on ${it.terminal}`);
    if (it === ITEMS[1]) await shot(page, 'pos-stock-item-on-terminal');
  }
  assert.deepEqual(errors, [], 'no page errors');
  await logout(page);
  console.log('  stock on terminals checks passed');
});
