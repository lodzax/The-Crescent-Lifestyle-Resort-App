// Step 07: a manager voids one sale and takes back an item on another (runs before the sessions are closed).
const { login, logout, tab, shot, mark, unmark, step } = require('./lib.cjs');

step('07 sales corrections', async (page, c) => {
  await login(page, 'neo.dube@crescent.example', c.STAFF_PASSWORD);
  await tab(page, 'Sales');

  // Return one glass of champagne from the Table 6 order
  const table6 = page.locator('li', { hasText: 'Table 6' }).first();
  await mark(table6.getByRole('button', { name: /Return/ }));
  await shot(page, 'sales-list', { full: true });
  await unmark(page);
  await table6.getByRole('button', { name: /Return/ }).click();
  await page.waitForTimeout(400);
  await table6.getByLabel(/Return quantity of Dom/).fill('1');
  await table6.locator('[aria-label="Process return"]').getByLabel('Reason').fill('Guest sent the glass back, served flat');
  await table6.getByLabel(/Put the items back into stock/).uncheck();
  await mark(table6.getByRole('button', { name: 'Process return' }));
  await shot(page, 'sales-return', { locator: table6 });
  await unmark(page);
  await table6.getByRole('button', { name: 'Process return' }).click();
  await page.waitForTimeout(1200);

  // Void the café card sale that was rung up twice
  const card = page.locator('li', { hasText: '$31.00' }).first();
  await card.getByRole('button', { name: /Void/ }).click();
  await page.waitForTimeout(400);
  await card.locator('[aria-label="Void sale"]').getByLabel('Reason').fill('Rung up twice by mistake; the guest paid once');
  await mark(card.getByRole('button', { name: 'Void sale' }));
  await shot(page, 'sales-void', { locator: card });
  await unmark(page);
  await card.getByRole('button', { name: 'Void sale' }).click();
  await page.waitForTimeout(1200);
  await shot(page, 'sales-after', { full: true });
  await logout(page);
});
