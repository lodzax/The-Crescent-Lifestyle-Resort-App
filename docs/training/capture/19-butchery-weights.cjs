// Step 19: meat sold by weight at the Butchery till: a decimal weight in kg (under a kilo too), priced per kg,
// taken off stock to the gram, shown on the receipt, and part-returnable by weight.
const assert = require('assert/strict');
const { BASE, login, logout, tab, step } = require('./lib.cjs');

const selectWithOption = (page, text) => page.locator('select').filter({ has: page.locator('option', { hasText: text }) }).first();
async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const NAME = 'Dry-Age T-Bone Steaks Premium (Per kg)';

step('19 butchery weights', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const fresh = async () => (await api('POST', '/login', { email: c.ADMIN_EMAIL, password: c.ADMIN_PASSWORD })).json.token;
  const admin = (await api('POST', '/login', { email: c.ADMIN_EMAIL, password: c.ADMIN_PASSWORD })).json.token;
  const stockNow = async () => (await api('GET', '/state?since=', null, await fresh())).json.collections.inventory.find(i => i.id === 'INV006').stock;
  const before = await stockNow();

  await login(page, c.ADMIN_EMAIL, c.ADMIN_PASSWORD);
  await tab(page, 'Point of Sale');
  await page.getByRole('button', { name: /Butchery/ }).first().click();
  await page.waitForTimeout(500);
  if (await page.getByRole('button', { name: 'Open POS session' }).count()) {
    for (const code of ['USD', 'ZAR', 'BWP']) { const f = page.getByLabel(`Opening cash (${code})`); if (await f.count()) await f.fill('0'); }
    await page.getByRole('button', { name: 'Open POS session' }).click();
    await page.waitForTimeout(1200);
  }
  await page.getByText(NAME, { exact: true }).first().click();
  const weight = page.getByLabel(`Weight in kg of ${NAME}`);
  assert.equal(await weight.inputValue(), '1');
  await weight.fill('0.35');
  await weight.press('Enter');
  assert.equal(await weight.inputValue(), '0.35', 'a weight under a kilo is kept');
  assert.ok((await page.locator('body').innerText()).includes('$15.75'), '0.35 kg at $45.00 per kg is $15.75');
  await page.getByRole('button', { name: `Weight in kg of ${NAME}` }).count();
  await selectWithOption(page, 'Mobile Pay').selectOption('Cash');
  await page.getByPlaceholder('0.00').last().fill('20');
  await page.getByRole('button', { name: /Transmit Ticket Order/ }).click();
  const receipt = page.getByRole('dialog', { name: 'POS receipt' });
  await receipt.waitFor();
  assert.ok((await receipt.innerText()).includes('0.35 kg'), 'the receipt shows the weight');
  await receipt.getByRole('button', { name: 'Close' }).last().click();
  await page.waitForTimeout(800);
  assert.equal(Math.round((before - await stockNow()) * 1000) / 1000, 0.35, 'stock drops by 350 g');

  // Part return by weight, through the API the Sales page uses: whole-gram weights only
  const admin2 = (await api('POST', '/login', { email: c.ADMIN_EMAIL, password: c.ADMIN_PASSWORD })).json.token;
  const order = (await api('GET', '/state?since=', null, admin2)).json.collections.orders.find(o => o.items.some(i => i.posItem.name === NAME));
  const line = order.items.findIndex(i => i.posItem.name === NAME);
  const ret = q => api('POST', `/sales/${order.id}/return`, { reason: 'Customer took less', restock: true, items: [{ line, quantity: q }] }, admin2);
  assert.equal((await ret(0.4)).status, 409, 'cannot return more than was sold');
  assert.equal((await ret(0.1234)).status, 409, 'weights are to the gram');
  assert.equal((await ret(0.1)).status, 200, 'a 100 g return is accepted');
  assert.equal(Math.round((before - await stockNow()) * 1000) / 1000, 0.25, 'the 100 g return went back on the shelf');
  assert.equal((await ret(0.25)).status, 200, 'the rest of the weight can be returned');
  assert.equal(await stockNow(), before, 'all of it is back');
  await logout(page);
  assert.deepEqual(errors, [], 'no page errors');
});
