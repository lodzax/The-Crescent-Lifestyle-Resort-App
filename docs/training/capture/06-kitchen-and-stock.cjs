// Step 06: the kitchen board, stock alerts, inventory and goods receiving (Chef/Kitchen).
const assert = require('assert/strict');
const { login, logout, tab, shot, mark, unmark, step } = require('./lib.cjs');

step('06 kitchen and stock', async (page, c) => {
  await login(page, 'tumelo.phiri@crescent.example', c.STAFF_PASSWORD);

  // Kitchen: start the room-service order and mark it ready; the table order stays pending
  await tab(page, 'Kitchen');
  const pending = page.getByRole('region', { name: 'Pending orders' });
  await mark(pending.getByRole('button', { name: /Start preparing/ }).first());
  await shot(page, 'kitchen-pending');
  await unmark(page);
  await pending.getByRole('button', { name: /Start preparing/ }).first().click();
  await page.waitForTimeout(900);
  await page.getByRole('region', { name: 'Processing orders' }).getByRole('button', { name: /Ready for collection/ }).first().click();
  await page.waitForTimeout(900);
  await shot(page, 'kitchen-board', { full: true });

  // Low stock alerts from the header
  await page.getByTitle('Low stock alerts').click();
  await page.waitForTimeout(600);
  await shot(page, 'low-stock-alerts');
  // The drawer's close button is the × beside its heading
  await page.getByRole('heading', { name: 'Low-Stock Active Alerts' }).locator('xpath=../..').locator('button').first().click();
  await page.waitForTimeout(300);

  // Inventory: the critical items, the reorder dialog and the add-item form
  await tab(page, 'Inventory');
  await page.getByTitle('Stock status').selectOption('Critical');
  await page.waitForTimeout(500);
  await mark(page.getByRole('button', { name: /Generate Purchase Order/ }));
  await shot(page, 'inventory-critical');
  await unmark(page);
  await page.getByRole('button', { name: /Generate Purchase Order/ }).click();
  await page.waitForTimeout(600);
  await shot(page, 'purchase-order');
  // "Dispatch & Update Stock" would add these quantities to stock before delivery, so the draft is closed
  await page.getByRole('button', { name: 'Close Draft' }).click();
  await page.waitForTimeout(300);
  await page.getByTitle('Stock status').selectOption('All');
  await page.getByRole('button', { name: /Add Strategic SKU/ }).click();
  await page.waitForTimeout(400);
  await shot(page, 'inventory-add-item');
  await page.getByRole('button', { name: /Add Strategic SKU|Cancel/ }).first().click().catch(() => {});

  // Goods receiving: a two-line delivery
  await tab(page, 'Goods Receiving');
  const form = page.locator('form[aria-label="Receive goods"]');
  await form.getByLabel('Supplier').fill('Kobe Reserve Selections Ltd');
  await form.getByLabel('Delivery note / invoice no.').fill('DN-20431');
  const item1 = form.getByLabel('Item 1');
  await item1.selectOption(await item1.locator('option', { hasText: 'Wagyu Ribeye' }).getAttribute('value'));
  await form.getByLabel('Quantity 1').fill('10');
  await form.getByLabel('Unit cost 1').fill('165');
  assert.equal(await form.getByLabel('Total cost 1').inputValue(), '1650', 'the line total follows the unit cost');
  await form.getByRole('button', { name: /Add (line|item)/i }).click();
  const item2 = form.getByLabel('Item 2');
  await item2.selectOption(await item2.locator('option', { hasText: 'Oat Milk' }).getAttribute('value'));
  await form.getByLabel('Quantity 2').fill('48');
  // The second line is entered the way the supplier's invoice gives it: a line total
  await form.getByLabel('Total cost 2').fill('100.80');
  assert.equal(await form.getByLabel('Unit cost 2').inputValue(), '2.1', 'the unit cost follows the line total');
  await form.getByLabel('Quantity 2').fill('24');
  assert.equal(Number(await form.getByLabel('Total cost 2').inputValue()), 100.8, 'a typed total is kept when the quantity changes');
  assert.equal(await form.getByLabel('Unit cost 2').inputValue(), '4.2');
  await form.getByLabel('Quantity 2').fill('48');
  assert.equal(await form.getByLabel('Unit cost 2').inputValue(), '2.1');
  await form.getByLabel('Notes').fill('Wagyu delivered frozen; checked by the chef');
  await mark(form.getByRole('button', { name: /Receive goods/ }));
  await shot(page, 'receive-goods', { full: true });
  await unmark(page);
  await form.getByRole('button', { name: /Receive goods/ }).click();
  await page.waitForTimeout(1200);
  await shot(page, 'received-goods-list', { full: true });
  await page.getByRole('button', { name: /GRN-/ }).first().click();
  const received = await page.locator('li').filter({ hasText: 'DN-20431' }).innerText();
  assert.ok(received.includes('1,650.00') && received.includes('100.80') && received.includes('1,750.80'), `line totals recorded: ${received}`);
  await logout(page);
});
