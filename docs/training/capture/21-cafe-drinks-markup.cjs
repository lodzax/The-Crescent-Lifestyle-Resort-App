// Step 21: the Drinks category on the Cafe menu item form, and the 25% markup on drinks at the Cafe Bar terminal only.
const assert = require('assert/strict');
const { BASE, login, logout, tab, step } = require('./lib.cjs');

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

step('21 cafe drinks markup', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const admin = (await api('POST', '/login', { email: c.ADMIN_EMAIL, password: c.ADMIN_PASSWORD })).json.token;
  const posItems = (await api('GET', '/state?since=', null, admin)).json.collections.posItems;
  const cafe = posItems.find(i => i.department === 'Cafe' && i.category !== 'Drinks' && i.priceUSD > 0);
  assert.ok(cafe, 'the seed has a Cafe item');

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
  assert.match(await page.getByRole('note').innerText(), /25% above this price.*\$5\.00/);
  await page.getByRole('button', { name: 'Update Item' }).click();
  await page.waitForTimeout(1500);

  // The menu keeps $4.00; the Cafe Bar till charges $5.00
  const saved = (await api('GET', '/state?since=', null, admin)).json.collections.posItems.find(i => i.id === cafe.id);
  assert.equal(saved.category, 'Drinks'); assert.equal(saved.priceUSD, 4, 'the stored price is the base price');
  await page.getByText(cafe.name, { exact: true }).first().click();
  const line = page.locator('h4.leading-tight', { hasText: cafe.name }).last();
  await line.waitFor();
  assert.match(await line.locator('xpath=..').innerText(), /\$5\.00 each/, 'the cart line is $5.00');
  await page.getByRole('button', { name: new RegExp(`Edit ${cafe.name.replace(/[()]/g, '\\$&')}`) }).first().click();
  assert.equal(await page.getByLabel('Custom item price in USD').inputValue(), '4.00', 'editing shows the base price');
  await page.getByRole('button', { name: 'Cancel custom item' }).click();

  // The category is not offered on another terminal's form
  await page.getByRole('button', { name: /Clear Cart/ }).click();
  await page.getByRole('button', { name: /Restaurant/ }).first().click();
  await page.getByRole('button', { name: /Add custom|Add Item|New item/i }).first().click().catch(() => {});
  const other = page.getByLabel('Custom item category');
  if (await other.count()) assert.ok(!(await other.locator('option').allInnerTexts()).includes('Drinks'), 'no Drinks option on the Restaurant form');
  await logout(page);
  assert.deepEqual(errors, [], 'no page errors');
});
