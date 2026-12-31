// Step 22: the 50% staff discount on the Butchery terminal, approved by a manager at the till. Nothing is discounted until a
// manager (Admin or General Manager) types their own email and password; then the ticket total halves, the receipt shows the
// discount and the approver, and the server checks the approval, the price and the staff member and audits it.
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
  const BUTCHER = 'mpho.ndlovu@crescent.example', FINANCE = 'lerato.banda@crescent.example', GM = 'neo.dube@crescent.example';
  const tokenFor = async (email, password) => (await api('POST', '/login', { email, password })).json.token;
  const admin = await tokenFor(c.ADMIN_EMAIL, c.ADMIN_PASSWORD);
  const staffList = (await api('GET', '/state?since=', null, admin)).json.collections.staff;
  const staff = staffList[0], other = staffList[1];

  await login(page, BUTCHER, c.STAFF_PASSWORD);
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

  // Ticking the box changes nothing yet: the price waits for a manager
  await page.locator('#staffPurchase').check();
  await page.locator('#staffBuyer').selectOption(staff.id);
  assert.match(await cartLine().innerText(), /\$45\.00 per kg/, 'still full price before approval');
  await selectWithOption(page, 'Mobile Pay').selectOption('Cash');
  await page.getByPlaceholder('0.00').last().fill('20');
  await page.getByRole('button', { name: /Transmit Ticket Order/ }).click();
  await page.getByText(/needs a manager's approval/).first().waitFor();

  // A wrong password, then a non-manager, are refused
  const group = page.getByRole('group', { name: 'Manager approval' });
  await group.getByLabel('Manager email').fill(c.ADMIN_EMAIL);
  await group.getByLabel('Manager password').fill('not-the-password');
  await group.getByRole('button', { name: 'Ask manager to approve' }).click();
  await group.getByRole('alert').waitFor();
  assert.match(await group.getByRole('alert').innerText(), /not a manager's email and password/);
  await group.getByLabel('Manager email').fill(FINANCE);
  await group.getByLabel('Manager password').fill(c.STAFF_PASSWORD);
  await group.getByRole('button', { name: 'Ask manager to approve' }).click();
  await page.getByText(/Only an active Admin or General Manager/).waitFor();
  assert.match(await cartLine().innerText(), /\$45\.00 per kg/, 'a refusal leaves the price alone');

  // The manager approves with their own credentials: the ticket halves
  await group.getByLabel('Manager email').fill(c.ADMIN_EMAIL);
  await group.getByLabel('Manager password').fill(c.ADMIN_PASSWORD);
  await group.getByRole('button', { name: 'Ask manager to approve' }).click();
  await page.getByRole('status').filter({ hasText: /^Approved by/ }).waitFor();
  assert.match(await cartLine().innerText(), /\$22\.50 per kg/, 'the line is at the staff price');
  const panel = await page.locator('body').innerText();
  assert.match(panel, /Cart Subtotal\s*\$18\.00/, 'subtotal at full price: 0.4 kg x $45');
  assert.match(panel, /Staff discount \(50%, approved by .*\)\s*-\$9\.00/);
  assert.match(panel, /Gross Order Ticket\s*\$9\.00/, 'the ticket total is half');
  await page.getByPlaceholder('0.00').last().fill('20');
  await page.getByRole('button', { name: /Transmit Ticket Order/ }).click();
  const receipt = page.getByRole('dialog', { name: 'POS receipt' });
  await receipt.waitFor();
  const text = await receipt.innerText();
  assert.match(text, /Subtotal\s*\$18\.00/); assert.match(text, /Staff discount 50%\s*-\$9\.00/); assert.match(text, /TOTAL USD\s*\$9\.00/);
  assert.ok(text.includes(`Staff purchase for ${staff.staffName}, approved by`), 'the receipt names the buyer and the approver');
  assert.match(text, /0\.4 kg x \$45\.00/, 'lines show the menu price');
  await receipt.getByRole('button', { name: 'Close' }).last().click();
  await page.waitForTimeout(1500);
  await page.getByText(NAME, { exact: true }).first().click();
  assert.equal(await page.locator('#staffPurchase').isChecked(), false, 'the next ticket starts at full price with no approval');
  assert.match(await cartLine().innerText(), /\$45\.00 per kg/);

  const after = (await api('GET', '/state?since=', null, admin)).json.collections;
  const sale = after.orders.find(o => o.staffDiscount);
  assert.equal(sale.staffDiscount.staffName, staff.staffName); assert.equal(sale.staffDiscount.percent, 50); assert.equal(sale.staffDiscount.savedUSD, 9);
  assert.ok(sale.staffDiscount.approvedBy && sale.staffDiscount.approvalId); assert.equal(sale.items[0].listPriceUSD, 45); assert.equal(sale.totalPriceUSD, 9);
  assert.ok(after.audits.some(a => a.action === 'Staff Discount Approved' && a.details.includes(staff.staffName)), 'the approval is audited');
  assert.ok(after.audits.some(a => a.action === 'Staff Discount' && a.details.includes(staff.staffName) && a.details.includes('USD 9.00 off')), 'the sale is audited');
  await logout(page);

  // Rules on the server
  const butcher = await tokenFor(BUTCHER, c.STAFF_PASSWORD);
  const approve = async (staffId, who = { email: c.ADMIN_EMAIL, password: c.ADMIN_PASSWORD }, token = butcher) => api('POST', '/staff-discount/approve', { ...who, staffId }, token);
  assert.equal((await approve(staff.id, { email: c.ADMIN_EMAIL, password: c.ADMIN_PASSWORD }, admin)).status, 403, 'a manager cannot approve their own sale');
  const forge = async (id, approvalId, patch = {}) => {
    const items = patch.items || sale.items;
    const order = { ...sale, id, orderNumber: id, items, staffDiscount: { percent: 50, staffId: staff.id, staffName: 'Forged', savedUSD: 999, approvalId, approvedBy: 'Forged' }, ...(patch.order || {}) };
    return api('POST', '/changes', { batchId: 'BT-' + id, ops: [{ type: 'insert', collection: 'orders', id, data: order }] }, admin);
  };
  const withPrice = p => [{ ...sale.items[0], posItem: { ...sale.items[0].posItem, priceUSD: p } }];
  const a1 = (await approve(staff.id)).json.approvalId;
  assert.ok(a1, 'a manager approval is issued');
  assert.equal((await forge('ORD-F0', 'no-such-approval')).status, 409, 'no approval, no discount');
  assert.equal((await forge('ORD-F1', a1, { items: withPrice(45) })).status, 409, 'full price with the flag is refused');
  assert.equal((await forge('ORD-F2', a1, { items: withPrice(10) })).status, 409, 'a deeper discount is refused');
  assert.equal((await forge('ORD-F3', a1, { order: { staffDiscount: { percent: 90, staffId: staff.id, approvalId: a1 } } })).status, 409, 'only 50% is allowed');
  const cafe = after.posItems.find(i => i.department === 'Cafe');
  assert.equal((await forge('ORD-F5', a1, { items: [{ posItem: { ...cafe, priceUSD: cafe.priceUSD / 2 }, quantity: 1, notes: '' }] })).status, 409, 'cafe items are not discounted');
  const aOther = (await approve(other.id)).json.approvalId;
  assert.equal((await forge('ORD-F7', aOther)).status, 409, 'an approval is for one staff member');
  assert.equal((await forge('ORD-F6', a1)).status, 200, 'the true staff price with a good approval is accepted');
  const stored = (await api('GET', '/state?since=', null, admin)).json.collections.orders.find(o => o.id === 'ORD-F6');
  assert.equal(stored.staffDiscount.staffName, staff.staffName, 'the server sets the name'); assert.equal(stored.staffDiscount.savedUSD, 9, 'the amount saved');
  assert.notEqual(stored.staffDiscount.approvedBy, 'Forged', 'and the approver');
  assert.equal((await forge('ORD-F8', a1)).status, 409, 'an approval is used once');
  assert.deepEqual(errors, [], 'no page errors');
});
