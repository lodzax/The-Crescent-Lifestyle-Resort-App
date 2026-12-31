// Step 22: the 50% staff discount on the Butchery terminal. The cashier ticks "Staff purchase" and names the staff member;
// every Butchery line drops to half price, the receipt says so, and the server checks the price, sets the name and audits it.
const assert = require('assert/strict');
const { BASE, login, logout, tab, step } = require('./lib.cjs');

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const NAME = 'Dry-Age T-Bone Steaks Premium (Per kg)';
const selectWithOption = (page, text) => page.locator('select').filter({ has: page.locator('option', { hasText: text }) }).first();

step('22 butchery staff discount', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const admin = (await api('POST', '/login', { email: c.ADMIN_EMAIL, password: c.ADMIN_PASSWORD })).json.token;
  const staff = (await api('GET', '/state?since=', null, admin)).json.collections.staff[0];

  await login(page, 'mpho.ndlovu@crescent.example', c.STAFF_PASSWORD);
  await tab(page, 'Point of Sale');
  await page.getByRole('button', { name: /Butchery/ }).first().click();
  await page.waitForTimeout(500);
  if (await page.getByRole('button', { name: 'Open POS session' }).count()) {
    for (const code of ['USD', 'ZAR', 'BWP']) { const f = page.getByLabel(`Opening cash (${code})`); if (await f.count()) await f.fill('0'); }
    await page.getByRole('button', { name: 'Open POS session' }).click();
    await page.waitForTimeout(1200);
  }
  await page.getByText(NAME, { exact: true }).first().click();
  const cartLine = () => page.locator('h4.leading-tight', { hasText: NAME }).last().locator('xpath=..');
  assert.match(await cartLine().innerText(), /\$45\.00 per kg/);
  await page.getByLabel(`Weight in kg of ${NAME}`).fill('0.4');
  await page.getByLabel(`Weight in kg of ${NAME}`).press('Enter');

  // Ticking staff purchase halves the price; a staff member must be named
  await page.locator('#staffPurchase').check();
  assert.match(await cartLine().innerText(), /\$22\.50 per kg/, 'the line is at the staff price');
  await selectWithOption(page, 'Mobile Pay').selectOption('Cash');
  await page.getByPlaceholder('0.00').last().fill('20');
  await page.getByRole('button', { name: /Transmit Ticket Order/ }).click();
  await page.getByText('Choose the staff member who is buying.').first().waitFor();
  await page.locator('#staffBuyer').selectOption(staff.id);
  await page.getByRole('button', { name: /Transmit Ticket Order/ }).click();
  const receipt = page.getByRole('dialog', { name: 'POS receipt' });
  await receipt.waitFor();
  const text = await receipt.innerText();
  assert.match(text, /Staff purchase: 50% staff discount for/); assert.ok(text.includes(staff.staffName)); assert.ok(text.includes('$9.00'), 'the total is 0.4 kg at $22.50');
  await receipt.getByRole('button', { name: 'Close' }).last().click();
  await page.waitForTimeout(1500);
  await page.getByText(NAME, { exact: true }).first().click();
  assert.equal(await page.locator('#staffPurchase').isChecked(), false, 'the next ticket starts at full price');
  assert.match(await cartLine().innerText(), /\$45\.00 per kg/);

  const after = (await api('GET', '/state?since=', null, admin)).json.collections;
  const sale = after.orders.find(o => o.staffDiscount);
  assert.equal(sale.staffDiscount.staffName, staff.staffName); assert.equal(sale.staffDiscount.percent, 50); assert.equal(sale.staffDiscount.savedUSD, 9);
  assert.equal(sale.totalPriceUSD, 9);
  assert.ok(after.audits.some(a => a.action === 'Staff Discount' && a.details.includes(staff.staffName) && a.details.includes('USD 9.00 off')), 'audited');

  // Rules on the server: full price, a deeper discount, another terminal's item, an unknown staff member
  const forge = async (id, patch) => {
    const items = patch.items || sale.items;
    const order = { ...sale, id, orderNumber: id, items, staffDiscount: { percent: 50, staffId: staff.id, staffName: 'Forged', savedUSD: 999 }, ...patch.order };
    delete patch.items;
    return api('POST', '/changes', { batchId: 'BT-' + id, ops: [{ type: 'insert', collection: 'orders', id, data: order }] }, admin);
  };
  const withPrice = p => [{ ...sale.items[0], posItem: { ...sale.items[0].posItem, priceUSD: p } }];
  assert.equal((await forge('ORD-F1', { items: withPrice(45) })).status, 409, 'full price with the flag is refused');
  assert.equal((await forge('ORD-F2', { items: withPrice(10) })).status, 409, 'a deeper discount is refused');
  assert.equal((await forge('ORD-F3', { order: { staffDiscount: { percent: 50, staffId: 'nobody' } } })).status, 409, 'an unknown staff member is refused');
  assert.equal((await forge('ORD-F4', { order: { staffDiscount: { percent: 90, staffId: staff.id } } })).status, 409, 'only 50% is allowed');
  const cafe = after.posItems.find(i => i.department === 'Cafe');
  assert.equal((await forge('ORD-F5', { items: [{ posItem: { ...cafe, priceUSD: cafe.priceUSD / 2 }, quantity: 1, notes: '' }] })).status, 409, 'cafe items are not discounted');
  assert.equal((await forge('ORD-F6', {})).status, 200, 'the true staff price is accepted');
  const stored = (await api('GET', '/state?since=', null, admin)).json.collections.orders.find(o => o.id === 'ORD-F6');
  assert.equal(stored.staffDiscount.staffName, staff.staffName, 'the server sets the name'); assert.equal(stored.staffDiscount.savedUSD, 9, 'and the amount saved');
  await logout(page);
  assert.deepEqual(errors, [], 'no page errors');
});
