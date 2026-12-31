// Step 21: the Drinks category on the Cafe menu item form, and the 25% markup on drinks at the Cafe Bar terminal on weekends only.
const assert = require('assert/strict');
const { BASE, login, logout, tab, step } = require('./lib.cjs');

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

step('21 cafe drinks markup', async (page, c) => {
  // Move the till's clock; a touch of the mouse first so the idle sign-out does not count the jump as inactivity
  const jump = async iso => { await page.clock.setSystemTime(new Date(iso)); await page.mouse.move(5, 5); await page.mouse.move(40, 40); await page.clock.fastForward(31_000); };
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const admin = (await api('POST', '/login', { email: c.ADMIN_EMAIL, password: c.ADMIN_PASSWORD })).json.token;
  const posItems = (await api('GET', '/state?since=', null, admin)).json.collections.posItems;
  const cafe = posItems.find(i => i.department === 'Cafe' && i.category !== 'Drinks' && i.priceUSD > 0);
  assert.ok(cafe, 'the seed has a Cafe item');

  // The till's clock decides the day: start on a Wednesday
  await page.clock.install({ time: new Date('2027-01-06T10:00:00') });
  await login(page, c.ADMIN_EMAIL, c.ADMIN_PASSWORD);
  await tab(page, 'Point of Sale');
  await page.getByRole('button', { name: /Cafe Bar/ }).first().click();
  await page.waitForTimeout(500);
  if (await page.getByRole('button', { name: 'Open POS session' }).count()) {
    for (const code of ['USD', 'ZAR', 'BWP']) { const f = page.getByLabel(`Opening cash (${code})`); if (await f.count()) await f.fill('0'); }
    await page.getByRole('button', { name: 'Open POS session' }).click();
    await page.waitForTimeout(1200);
  }
  await page.getByRole('button', { name: `Edit ${cafe.name}` }).first().click();
  const category = page.getByLabel('Custom item category');
  assert.ok((await category.locator('option').allInnerTexts()).includes('Drinks'), 'Drinks is a category on the Cafe form');
  await page.getByLabel('Custom item price in USD').fill('4.00');
  await category.selectOption('Drinks');
  assert.match(await page.getByRole('note').innerText(), /Saturdays and Sundays.*25% above this price.*\$5\.00.*weekdays.*this price/);
  await page.getByRole('button', { name: 'Update Item' }).click();
  await page.waitForTimeout(1500);

  // The menu keeps $4.00. On a weekday the Cafe Bar till charges $4.00; on a Saturday it charges $5.00
  const saved = (await api('GET', '/state?since=', null, admin)).json.collections.posItems.find(i => i.id === cafe.id);
  assert.equal(saved.category, 'Drinks'); assert.equal(saved.priceUSD, 4, 'the stored price is the base price');
  await page.getByText(cafe.name, { exact: true }).first().click();
  const line = page.locator('h4.leading-tight', { hasText: cafe.name }).last();
  await line.waitFor();
  assert.match(await line.locator('xpath=..').innerText(), /\$4\.00 each/, 'a weekday: the cart line is the menu price');
  assert.match(await page.locator('body').innerText(), /\+25% at weekends/);
  // The clock passes into Saturday: the menu and the cart line follow it without anyone touching the ticket
  await jump('2027-01-09T09:00:00');
  await page.waitForTimeout(300);
  assert.match(await line.locator('xpath=..').innerText(), /\$5\.00 each/, 'a Saturday: the cart line is 25% more');
  assert.match(await page.locator('body').innerText(), /\+25% weekend/);
  await jump('2027-01-10T20:00:00');
  await page.waitForTimeout(300);
  assert.match(await line.locator('xpath=..').innerText(), /\$5\.00 each/, 'a Sunday too');
  await jump('2027-01-11T08:00:00');
  await page.waitForTimeout(300);
  assert.match(await line.locator('xpath=..').innerText(), /\$4\.00 each/, 'Monday: back to the menu price');
  await page.getByRole('button', { name: new RegExp(`Edit ${cafe.name.replace(/[()]/g, '\\$&')}`) }).first().click();
  assert.equal(await page.getByLabel('Custom item price in USD').inputValue(), '4.00', 'editing shows the base price');
  await page.getByRole('button', { name: 'Cancel custom item' }).click();

  // Back on the real day, a sale goes through the server's weekend check and is stored at the day's price
  await jump(new Date().toISOString());
  const todayWeekend = [0, 6].includes(new Date().getDay());
  const want = todayWeekend ? 5 : 4;
  assert.match(await line.locator('xpath=..').innerText(), new RegExp(`\\$${want}\\.00 each`), 'the real day sets the price');
  await page.locator('select').filter({ has: page.locator('option', { hasText: 'Mobile Pay' }) }).first().selectOption('Cash');
  await page.getByPlaceholder('0.00').last().fill('20');
  await page.getByRole('button', { name: /Transmit Ticket Order/ }).click();
  const receipt = page.getByRole('dialog', { name: 'POS receipt' });
  await receipt.waitFor();
  await receipt.getByRole('button', { name: 'Close' }).last().click();
  await page.waitForTimeout(1500);
  const sold = (await api('GET', '/state?since=', null, admin)).json.collections.orders.find(o => o.items.some(i => i.posItem.id === cafe.id));
  assert.ok(sold, 'the server accepted the sale');
  assert.equal(sold.items[0].posItem.priceUSD, want); assert.match(sold.saleDay, /^\d{4}-\d{2}-\d{2}$/);

  // The category is not offered on another terminal's form
  await page.getByRole('button', { name: /Restaurant/ }).first().click();
  await page.getByRole('button', { name: /Add custom|Add Item|New item/i }).first().click().catch(() => {});
  const other = page.getByLabel('Custom item category');
  if (await other.count()) assert.ok(!(await other.locator('option').allInnerTexts()).includes('Drinks'), 'no Drinks option on the Restaurant form');
  await logout(page);
  assert.deepEqual(errors, [], 'no page errors');
});
