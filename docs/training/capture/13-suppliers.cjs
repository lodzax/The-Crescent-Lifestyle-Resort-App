// Step 13: Supplier Management. Registering, editing, renaming (stock items follow), deactivating and deleting suppliers,
// the "not yet registered" list, and the role rules on the server. Fails if anything is off.
const assert = require('assert/strict');
const { BASE, login, logout, tab, shot, step } = require('./lib.cjs');

const MANAGER = 'neo.dube@crescent.example';
const FINANCE = 'lerato.banda@crescent.example';
const CHEF = 'tumelo.phiri@crescent.example';
const FRONT = 'thandi.moyo@crescent.example';

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const tokenFor = async (email, pw) => (await api('POST', '/login', { email, password: pw })).json.token;
const stateOf = async token => (await api('GET', '/state?since=', null, token)).json;
const send = (token, ops) => api('POST', '/changes', { batchId: 'BT-' + Math.random().toString(36).slice(2), ops }, token);

step('13 suppliers', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await login(page, MANAGER, c.STAFF_PASSWORD);
  await tab(page, 'Suppliers');
  await page.getByRole('heading', { name: 'Supplier Management' }).waitFor();

  // Names already on stock items are offered for registration
  const panel = page.getByRole('region', { name: 'Suppliers not yet registered' });
  await panel.waitFor();
  const first = (await panel.locator('li span.font-semibold').first().innerText()).trim();
  const unregisteredBefore = await panel.locator('li').count();
  assert.ok(first && unregisteredBefore > 0, 'unregistered list');

  const form = page.getByRole('form', { name: 'Supplier' });
  // Register the first one from the list: the name is filled in
  await panel.getByRole('button', { name: `Register ${first}` }).click();
  assert.equal(await form.getByLabel('Supplier name').inputValue(), first);
  await form.getByRole('button', { name: /Register supplier/ }).click();
  assert.match(await form.getByRole('alert').innerText(), /what the supplier provides/);
  await form.getByLabel('Supplies').selectOption('Dry Goods');
  await form.getByLabel('Contact person').fill('Test Contact');
  await form.getByLabel('Phone').fill('+267 71 555 0100');
  await form.getByLabel('Email').fill('orders@supplier-one.example');
  await form.getByLabel('Payment terms').selectOption('14 days');
  await form.getByRole('button', { name: /Register supplier/ }).click();
  await page.getByRole('status').filter({ hasText: 'registered' }).waitFor();
  const rowOf = name => page.locator('tbody tr').filter({ has: page.getByRole('rowheader', { name, exact: true }) });
  await rowOf(first).waitFor();
  assert.ok((await rowOf(first).innerText()).includes('14 days'));
  assert.equal(await panel.locator('li').count().catch(() => 0), unregisteredBefore - 1, 'it leaves the unregistered list');
  assert.ok(!(await page.locator('body').innerText()).includes('POS Menu (auto-registered)'), 'the menu placeholder is not offered');

  // Duplicate names are refused, in the page and by the server
  await form.getByLabel('Supplier name').fill(`  ${first.toUpperCase()} `);
  await form.getByLabel('Supplies').selectOption('Dry Goods');
  await form.getByRole('button', { name: /Register supplier/ }).click();
  assert.match(await form.getByRole('alert').innerText(), /already registered/);
  await form.getByRole('button', { name: 'Cancel' }).click();

  // A brand-new supplier, then edit and rename it
  await form.getByLabel('Supplier name').fill('Zebra Test Produce Co');
  await form.getByLabel('Supplies').selectOption('Fresh Produce');
  await form.getByRole('button', { name: /Register supplier/ }).click();
  await rowOf('Zebra Test Produce Co').waitFor();
  await shot(page, 'suppliers', { full: true });

  // Rename a supplier that has stock items: the items follow the new name
  const before = await stateOf(await tokenFor(MANAGER, c.STAFF_PASSWORD));
  const linked = before.collections.inventory.filter(i => i.supplier === first);
  assert.ok(linked.length > 0, `the registered supplier has stock items: ${first} in ${[...new Set(before.collections.inventory.map(i => i.supplier))].join('|')}`);
  await page.getByRole('button', { name: `Edit ${first}` }).click();
  await form.getByLabel('Supplier name').fill(`${first} (Renamed)`);
  await form.getByRole('button', { name: /Save changes/ }).click();
  await rowOf(`${first} (Renamed)`).waitFor();
  await page.waitForTimeout(1500);
  const afterRename = await stateOf(await tokenFor(MANAGER, c.STAFF_PASSWORD));
  const renamed = afterRename.collections.suppliers.find(s => s.name === `${first} (Renamed)`);
  assert.deepEqual(renamed.formerNames, [first], 'the old name is kept');
  assert.equal(afterRename.collections.inventory.filter(i => i.supplier === `${first} (Renamed)`).length, linked.length, 'stock items follow the rename');
  assert.equal(afterRename.collections.inventory.filter(i => i.supplier === first).length, 0);
  assert.ok(afterRename.collections.suppliers.every(s => s.createdBy), 'the server records who registered it: ' + JSON.stringify(afterRename.collections.suppliers.map(s => s.createdBy)));

  // View shows the items supplied
  await page.getByRole('button', { name: `View ${first} (Renamed)` }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('region', { name: 'Stock items supplied' }).waitFor();
  assert.ok((await dialog.innerText()).includes(linked[0].name));
  assert.ok(/formerly/i.test(await dialog.innerText()), 'shows the former name');
  await shot(page, 'supplier-view');
  await page.keyboard.press('Escape');

  // Deactivate and filter
  await page.getByRole('button', { name: 'Deactivate Zebra Test Produce Co' }).click();
  await rowOf('Zebra Test Produce Co').getByText('Inactive').waitFor();
  await page.getByLabel('Status filter').selectOption('Inactive');
  assert.equal(await page.locator('tbody tr').count(), 1, 'one inactive supplier');
  await page.getByLabel('Status filter').selectOption('All');
  await page.getByLabel('Search suppliers').fill('zebra');
  assert.equal(await page.locator('tbody tr').count(), 1, 'search finds zebra');
  await page.getByLabel('Search suppliers').fill('');

  // A supplier with stock items cannot be deleted; one without can
  assert.ok(await page.getByRole('button', { name: `Delete ${first} (Renamed)` }).isDisabled(), 'delete is disabled for a supplier with stock items');
  await page.getByRole('button', { name: 'Delete Zebra Test Produce Co' }).click();
  await page.locator('tbody tr').filter({ hasText: 'Zebra Test Produce Co' }).waitFor({ state: 'detached' });

  // ---- The server's rules ----
  const gm = await tokenFor(MANAGER, c.STAFF_PASSWORD);
  const fin = await tokenFor(FINANCE, c.STAFF_PASSWORD);
  const chef = await tokenFor(CHEF, c.STAFF_PASSWORD);
  const front = await tokenFor(FRONT, c.STAFF_PASSWORD);
  const base = { name: 'API Test Supplier', category: 'Services', contactPerson: '', phone: '', email: '', address: '', taxNumber: '', paymentTerms: '30 days', notes: '', status: 'Active' };
  const ins = (token, id, patch = {}) => send(token, [{ type: 'insert', collection: 'suppliers', id, data: { ...base, id, ...patch } }]);
  assert.equal((await ins(chef, 'SUP-c')).status, 403, 'chef cannot change the register');
  assert.equal((await ins(front, 'SUP-r')).status, 403, 'receptionist cannot');
  assert.equal((await ins(gm, 'SUP-bad', { email: 'nope' })).status, 400);
  assert.equal((await ins(gm, 'SUP-bad', { category: 'X' })).status, 400);
  assert.equal((await ins(gm, 'SUP-dup', { name: 'zebra api test supplier' })).status, 200);
  assert.equal((await ins(gm, 'SUP-dup2', { name: ' ZEBRA   api test SUPPLIER ' })).status, 409, 'duplicate name');
  assert.equal((await ins(fin, 'SUP-fin', { name: 'Finance Test Supplier' })).status, 200, 'finance can register');
  const fs = (await stateOf(fin)).collections.suppliers.find(s => s.id === 'SUP-fin');
  assert.equal(fs.createdBy, 'Lerato Banda', 'server sets createdBy');
  assert.notEqual(fs.createdBy, '');
  assert.equal((await send(fin, [{ type: 'delete', collection: 'suppliers', id: 'SUP-fin' }])).status, 403, 'finance cannot delete');
  assert.equal((await send(gm, [{ type: 'delete', collection: 'suppliers', id: 'SUP-fin' }])).status, 200);
  const chefView = await stateOf(chef);
  assert.ok(chefView.collections.suppliers.length > 0, 'chef can look suppliers up');
  assert.equal((await stateOf(front)).collections.suppliers.length, 0, 'receptionist is not sent the register');
  const audit = (await stateOf(gm)).collections.audits.map(a => a.action);
  for (const a of ['Create Supplier', 'Update Supplier', 'Delete Supplier']) assert.ok(audit.includes(a), a);
  await logout(page);

  // Chef: the page is read-only
  await login(page, CHEF, c.STAFF_PASSWORD);
  await tab(page, 'Suppliers');
  await page.getByRole('heading', { name: 'Supplier Management' }).waitFor();
  assert.equal(await page.getByRole('form', { name: 'Supplier' }).count(), 0);
  await page.getByText('Your role can look suppliers up').waitFor();
  assert.equal(await page.getByRole('button', { name: /^Edit / }).count(), 0);
  await logout(page);

  // The Operational Wing options on the roster form
  await login(page, MANAGER, c.STAFF_PASSWORD);
  await tab(page, 'Staff Roster');
  await page.getByRole('button', { name: 'Log Shift' }).click();
  const wing = page.locator('label', { hasText: 'Operational Wing' }).locator('xpath=following-sibling::select');
  await wing.waitFor();
  const options = await wing.locator('option').allInnerTexts();
  assert.ok(options.some(o => o.startsWith('Cafe Bar')) && !options.some(o => o.includes('Cafe & Lounge')), options.join('|'));
  assert.ok(options.some(o => o.startsWith('Entrance Gate')) && options.some(o => o.startsWith('Conferences')), options.join('|'));
  await logout(page);

  assert.deepEqual(errors, [], 'no page errors');
  console.log('  supplier checks passed');
});
