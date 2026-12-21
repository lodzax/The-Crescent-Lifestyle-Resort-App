// Step 04: Point of Sale. The Cashier sells at the Espresso Bar; the Receptionist charges dinner to a room,
// sells a table order and takes a stay payment at the Suite Room Rate terminal.
const { login, logout, tab, shot, mark, unmark, step } = require('./lib.cjs');

async function addItem(page, name, times = 1) {
  for (let i = 0; i < times; i++) {
    await page.getByText(name, { exact: true }).first().click();
    await page.waitForTimeout(200);
  }
}
const selectWithOption = (page, text) => page.locator('select').filter({ has: page.locator('option', { hasText: text }) }).first();
async function closeReceipt(page) {
  await page.getByRole('dialog', { name: 'POS receipt' }).getByRole('button', { name: 'Close' }).last().click();
  await page.waitForTimeout(300);
}
async function openSession(page, floats) {
  for (const [code, amount] of Object.entries(floats)) await page.getByLabel(`Opening cash (${code})`).fill(amount);
}

step('04 point of sale', async (page, c) => {

  // ---- Cashier at the Espresso Bar ----
  await login(page, 'kagiso.sithole@crescent.example', c.STAFF_PASSWORD);
  await tab(page, 'Point of Sale');
  await openSession(page, { USD: '100', BWP: '200' });
  await mark(page.getByRole('button', { name: 'Open POS session' }));
  await shot(page, 'pos-open-session');
  await unmark(page);
  await page.getByRole('button', { name: 'Open POS session' }).click();
  await page.waitForTimeout(1200);
  await shot(page, 'pos-terminal');

  // Sale 1: cash in USD, with change
  await addItem(page, 'Pour-Over Panama Geisha Coffee', 2);
  await addItem(page, 'Pistachio Butter Croissant');
  await page.locator('#cartCustomer').fill('Walk-in guest');
  const clerk = selectWithOption(page, 'Kagiso Sithole');
  await clerk.selectOption(await clerk.locator('option', { hasText: 'Kagiso Sithole' }).getAttribute('value'));
  await selectWithOption(page, 'Mobile Pay').selectOption('Cash');
  await page.getByPlaceholder('0.00').last().fill('40');
  await mark(page.getByRole('button', { name: /Transmit Ticket Order/ }));
  await shot(page, 'pos-cart-cash', { full: true });
  await unmark(page);
  await page.getByRole('button', { name: /Transmit Ticket Order/ }).click();
  await page.getByRole('dialog', { name: 'POS receipt' }).waitFor();
  await shot(page, 'pos-receipt', { locator: page.getByRole('dialog', { name: 'POS receipt' }).locator('> div') });
  await page.getByRole('button', { name: /View A4 Tax Invoice/ }).click();
  await page.getByRole('dialog', { name: 'A4 tax invoice' }).waitFor();
  await shot(page, 'pos-invoice-a4');
  await page.getByRole('dialog', { name: 'A4 tax invoice' }).getByRole('button', { name: 'Close' }).first().click();
  await page.waitForTimeout(300);

  // Sale 2: card
  await addItem(page, 'Iced Matcha Espress Latte');
  await addItem(page, 'Smoked Salmon Avocado Sourdough');
  await selectWithOption(page, 'Mobile Pay').selectOption('Card');
  await page.getByRole('button', { name: /Transmit Ticket Order/ }).click();
  await page.getByRole('dialog', { name: 'POS receipt' }).waitFor();
  await closeReceipt(page);

  // Sale 3: cash in Pula
  await addItem(page, 'Pistachio Butter Croissant', 2);
  await selectWithOption(page, 'BWP - ').selectOption('BWP');
  await selectWithOption(page, 'Mobile Pay').selectOption('Cash');
  await page.getByPlaceholder('0.00').last().fill('250');
  await mark(selectWithOption(page, 'BWP - '));
  await shot(page, 'pos-cart-bwp', { full: true });
  await unmark(page);
  await page.getByRole('button', { name: /Transmit Ticket Order/ }).click();
  await page.getByRole('dialog', { name: 'POS receipt' }).waitFor();
  await closeReceipt(page);
  await logout(page);

  // ---- Receptionist at the Dining Room: dinner charged to a room, then a table order ----
  await login(page, 'thandi.moyo@crescent.example', c.STAFF_PASSWORD);
  await tab(page, 'Point of Sale');
  await page.getByRole('button', { name: /Dining Room/ }).first().click();
  await openSession(page, { USD: '50' });
  await page.getByRole('button', { name: 'Open POS session' }).click();
  await page.waitForTimeout(1200);
  await addItem(page, 'Filet Mignon with Truffle Butter');
  await addItem(page, 'Vintage Bordeaux Glass', 2);
  await page.getByPlaceholder('Add cooking specs / notes...').first().fill('Medium rare, no mushrooms');
  const waiter = selectWithOption(page, 'Naledi Sebego');
  await waiter.selectOption(await waiter.locator('option', { hasText: 'Naledi Sebego' }).getAttribute('value'));
  await page.locator('#roomCharge').check();
  const room = selectWithOption(page, 'Active Check-Ins');
  await room.selectOption(await room.locator('option', { hasText: 'Lindiwe Khumalo' }).getAttribute('value'));
  await mark(page.getByRole('button', { name: /Validate Room Charge/ }));
  await shot(page, 'pos-room-charge', { full: true });
  await unmark(page);
  await page.getByRole('button', { name: /Validate Room Charge/ }).click();
  await page.getByRole('dialog', { name: 'POS receipt' }).waitFor();
  await closeReceipt(page);

  await addItem(page, 'Crescent Caesar Salad', 2);
  await addItem(page, 'Dom Pérignon Glass');
  const table = page.getByPlaceholder('e.g. Table 18, Sunset Garden Lawn');
  if (await table.count()) await table.fill('Table 6');
  await selectWithOption(page, 'Mobile Pay').selectOption('Card');
  await page.getByRole('button', { name: /Transmit Ticket Order/ }).click();
  await page.getByRole('dialog', { name: 'POS receipt' }).waitFor();
  await closeReceipt(page);

  // ---- Suite Room Rate terminal: a stay payment ----
  await page.getByRole('button', { name: /Suite Room Rate/ }).first().click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Open POS session' }).click();
  await page.waitForTimeout(1200);
  await shot(page, 'pos-suite-room-rate');
  await page.getByText('James Carter', { exact: true }).first().click();
  await page.waitForTimeout(300);
  const desk = selectWithOption(page, 'Thandi Moyo');
  await desk.selectOption(await desk.locator('option', { hasText: 'Thandi Moyo' }).getAttribute('value'));
  await selectWithOption(page, 'Mobile Pay').selectOption('Card');
  await mark(page.getByRole('button', { name: /Transmit Ticket Order/ }));
  await shot(page, 'pos-stay-payment', { full: true });
  await unmark(page);
  await page.getByRole('button', { name: /Transmit Ticket Order/ }).click();
  await page.getByRole('dialog', { name: 'POS receipt' }).waitFor();
  await closeReceipt(page);
  await logout(page);

});
