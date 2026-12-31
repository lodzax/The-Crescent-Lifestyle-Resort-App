// Step 20: the Daily Stock Count on the Kitchen view and on the Butchery and Cafe Bar terminals. The server compares each count
// with the stock on record, optionally sets the stock to the count, numbers it and audits it. Counts are never edited.
const assert = require('assert/strict');
const { BASE, login, logout, tab, step } = require('./lib.cjs');

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const tokenFor = async (email, password) => (await api('POST', '/login', { email, password })).json.token;
const state = async token => (await api('GET', '/state?since=', null, token)).json.collections;

step('20 daily stock count', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const CHEF = 'tumelo.phiri@crescent.example', BUTCHER = 'mpho.ndlovu@crescent.example', FINANCE = 'lerato.banda@crescent.example', CASHIER = 'kabelo.mokoena@crescent.example';
  const admin = await tokenFor(c.ADMIN_EMAIL, c.ADMIN_PASSWORD);
  const kitchenItems = (await state(admin)).inventory.filter(i => i.department === 'Restaurant');
  assert.ok(kitchenItems.length >= 2, 'the seed has Restaurant stock');
  const [a, b] = kitchenItems;

  // ---- Chef counts the Kitchen: item A is 2 short, item B matches. Stock is set to the count ----
  await login(page, CHEF, c.STAFF_PASSWORD);
  await tab(page, 'Kitchen');
  const panel = page.getByRole('region', { name: 'Daily stock count for the Kitchen' });
  await panel.waitFor();
  assert.match(await panel.innerText(), /Not counted yet today/);
  await panel.getByLabel(`Counted ${a.name}`).fill(String(Math.max(0, a.stock - 2)));
  await panel.getByLabel(`Counted ${b.name}`).fill(String(b.stock));
  const shown = await panel.innerText();
  assert.match(shown, /2 counted, 1 with a difference/);
  assert.ok(shown.includes('Matches'));
  await panel.getByRole('button', { name: 'Record count' }).click();
  await page.getByRole('status').filter({ hasText: 'Kitchen count recorded' }).waitFor();
  await page.waitForTimeout(1500);
  const after = await state(admin);
  assert.equal(after.stockCounts.length, 1);
  const k = after.stockCounts[0];
  assert.equal(k.countNumber, 'SC-00001'); assert.equal(k.location, 'Kitchen'); assert.equal(k.countedBy, 'Tumelo Phiri'); assert.equal(k.adjusted, true);
  const line = k.items.find(l => l.inventoryId === a.id);
  assert.equal(line.system, a.stock); assert.equal(line.variance, -Math.min(2, a.stock));
  assert.equal(after.inventory.find(i => i.id === a.id).stock, Math.max(0, a.stock - 2), 'stock was set to the count');
  assert.ok(after.audits.some(x => x.action === 'Stock Count' && x.details.includes('SC-00001') && x.details.includes(a.name)), 'audited');
  assert.match(await panel.innerText(), /Counted today at/);
  await panel.getByText('SC-00001').click();
  assert.match(await panel.innerText(), /Stock was set to the count/);
  await logout(page);

  // ---- Butcher counts the Butchery from the terminal, leaving stock as it was ----
  const meat = (await state(admin)).inventory.find(i => i.department === 'Butchery');
  assert.ok(meat, 'the seed has Butchery stock');
  await login(page, BUTCHER, c.STAFF_PASSWORD);
  await tab(page, 'Point of Sale');
  await page.getByRole('button', { name: /Butchery/ }).first().click();
  await page.waitForTimeout(500);
  if (await page.getByRole('button', { name: 'Open POS session' }).count()) {
    for (const code of ['USD', 'ZAR', 'BWP']) { const f = page.getByLabel(`Opening cash (${code})`); if (await f.count()) await f.fill('0'); }
    await page.getByRole('button', { name: 'Open POS session' }).click();
    await page.waitForTimeout(1200);
  }
  await page.getByRole('button', { name: /Open Daily Stock Count/ }).click();
  const bp = page.getByRole('region', { name: 'Daily stock count for the Butchery' });
  await bp.getByLabel(`Counted ${meat.name}`).fill('7.125');
  await bp.getByLabel('Set stock to the counted quantities').uncheck();
  await bp.getByRole('button', { name: 'Record count' }).click();
  await page.getByRole('status').filter({ hasText: 'Butchery count recorded' }).waitFor();
  await page.waitForTimeout(1500);
  const afterB = await state(admin);
  const bc = afterB.stockCounts.find(x => x.location === 'Butchery');
  assert.equal(bc.countNumber, 'SC-00002'); assert.equal(bc.adjusted, false); assert.equal(bc.items[0].counted, 7.125);
  assert.equal(afterB.inventory.find(i => i.id === meat.id).stock, meat.stock, 'stock left as it was');
  await logout(page);

  // ---- Rules on the server ----
  const post = (token, doc, id) => api('POST', '/changes', { batchId: 'BT-' + id, ops: [{ type: 'insert', collection: 'stockCounts', id, data: { id, ...doc } }] }, token);
  const doc = { location: 'Butchery', date: new Date().toISOString().slice(0, 10), items: [{ inventoryId: meat.id, counted: 1 }], notes: '' };
  assert.equal((await post(await tokenFor(FINANCE, c.STAFF_PASSWORD), doc, 'SC-f')).status, 403, 'Finance only reads counts');
  assert.equal((await post(await tokenFor(CASHIER, c.STAFF_PASSWORD), doc, 'SC-c')).status, 403, 'a cashier cannot count a terminal that is not theirs');
  assert.equal((await post(admin, { ...doc, location: 'Kitchen' }, 'SC-w')).status, 400, 'a Butchery item is not Kitchen stock');
  assert.equal((await post(admin, { ...doc, items: [{ inventoryId: meat.id, counted: -1 }] }, 'SC-n')).status, 400, 'negative counts are refused');
  assert.equal((await post(admin, { ...doc, items: [{ inventoryId: meat.id, counted: 1.2345 }] }, 'SC-g')).status, 400, 'counts are to the gram');
  assert.equal((await post(admin, { ...doc, items: [] }, 'SC-e')).status, 400, 'an empty count is refused');
  let r = await api('POST', '/changes', { batchId: 'BT-editcount', ops: [{ type: 'update', collection: 'stockCounts', id: bc.id, data: { ...bc, notes: 'x' }, version: 1 }] }, admin);
  assert.equal(r.status, 403, 'a count cannot be edited');
  r = await api('POST', '/changes', { batchId: 'BT-delcount', ops: [{ type: 'delete', collection: 'stockCounts', id: bc.id }] }, admin);
  assert.equal(r.status, 403, 'a count cannot be deleted');
  assert.deepEqual(errors, [], 'no page errors');
});
