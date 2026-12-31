// Step 18: units typed into a cart line at the till, and quantities typed into the inventory Quick audit column.
const assert = require('assert/strict');
const { login, logout, tab, step } = require('./lib.cjs');

const RECEPTION = 'lerato.banda@crescent.example';

step('18 typed quantities', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await login(page, RECEPTION, c.STAFF_PASSWORD);
  await tab(page, 'Point of Sale');
  await page.getByRole('button', { name: /Restaurant/ }).first().click();
  await page.waitForTimeout(400);
  if (await page.getByRole('button', { name: 'Open POS session' }).count()) {
    await page.getByLabel('Opening cash (USD)').fill('50');
    await page.getByRole('button', { name: 'Open POS session' }).click();
    await page.waitForTimeout(1200);
  }
  await page.getByText('Crescent Caesar Salad', { exact: true }).first().click();
  const box = page.getByLabel('Units of Crescent Caesar Salad');
  assert.equal(await box.inputValue(), '1');
  await box.fill('7');
  await box.press('Enter');
  assert.equal(await box.inputValue(), '7', 'typed units are kept');
  await box.fill('3');
  await page.keyboard.press('Tab');
  assert.equal(await box.inputValue(), '3', 'leaving the box applies the units');
  await page.getByRole('button', { name: /Clear Cart/ }).click();
  assert.equal(await page.getByLabel('Units of Crescent Caesar Salad').count(), 0);
  await page.getByText('Crescent Caesar Salad', { exact: true }).first().click();
  await page.getByLabel('Units of Crescent Caesar Salad').fill('0');
  await page.keyboard.press('Tab');
  assert.equal(await page.getByLabel('Units of Crescent Caesar Salad').count(), 0, '0 removes the line');
  await logout(page);

  await login(page, c.ADMIN_EMAIL, c.ADMIN_PASSWORD);
  await tab(page, 'Inventory');
  // Card view first (the default): the same box sits in each card
  const card = page.getByLabel(/Quantity to audit for/).first();
  await card.waitFor();
  assert.ok(await page.getByRole('button', { name: /Add typed quantity/ }).first().isDisabled(), 'Add waits for a quantity in the cards');
  await page.getByRole('button', { name: 'List view' }).click();
  const first = page.locator('tbody tr').first();
  const stockCell = first.locator('td').filter({ hasText: /^\s*[\d.]+ \/ [\d.]+/ });
  const before = parseFloat((await stockCell.innerText()).split('/')[0]);
  const qty = first.getByLabel(/Quantity to audit for/);
  assert.ok(await first.getByRole('button', { name: /Add typed quantity/ }).isDisabled(), 'Add waits for a quantity');
  await qty.fill('12');
  await first.getByRole('button', { name: /Add typed quantity/ }).click();
  await page.waitForTimeout(500);
  assert.equal(parseFloat((await stockCell.innerText()).split('/')[0]), before + 12, 'typed quantity added');
  await qty.fill('4');
  await first.getByRole('button', { name: /Remove typed quantity/ }).click();
  await page.waitForTimeout(500);
  assert.equal(parseFloat((await stockCell.innerText()).split('/')[0]), before + 8, 'typed quantity removed');
  await qty.fill('100000');
  await first.getByRole('button', { name: /Remove typed quantity/ }).click();
  await page.waitForTimeout(400);
  assert.equal(parseFloat((await stockCell.innerText()).split('/')[0]), before + 8, 'cannot remove more than is in stock');
  await page.getByRole('button', { name: 'Card view' }).click();
  await logout(page);
  assert.deepEqual(errors, [], 'no page errors');
});
