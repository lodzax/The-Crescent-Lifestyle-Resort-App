// Step 05: the Entrance Gate (gate Cashier). A walk-in family pays cash, then a car of visitors drives in and pays
// by card, with its registration number on the ticket. The gate session stays open for the rest of the day.
const { login, logout, tab, shot, mark, unmark, step } = require('./lib.cjs');

const selectWithOption = (page, text) => page.locator('select').filter({ has: page.locator('option', { hasText: text }) }).first();

async function addTickets(page, label, count) {
  for (let i = 0; i < count; i++) await page.getByRole('button', { name: `Add ${label}`, exact: true }).click();
}

async function issueTicket(page, receiptShot) {
  await page.getByRole('button', { name: /Issue Ticket|Issue Free Entry Pass/ }).click();
  const receipt = page.getByRole('dialog', { name: 'POS receipt' });
  await receipt.waitFor();
  if (receiptShot) await shot(page, receiptShot, { locator: receipt.locator('> div') });
  await receipt.getByRole('button', { name: 'Close' }).last().click();
  await page.waitForTimeout(300);
}

step('05 entrance gate', async (page, c) => {
  await login(page, 'kabelo.mokoena@crescent.example', c.STAFF_PASSWORD);
  await tab(page, 'Point of Sale');
  await page.getByLabel('Opening cash (USD)').fill('50');
  await page.getByRole('button', { name: 'Open POS session' }).click();
  await page.waitForTimeout(1200);
  const clerk = selectWithOption(page, 'Kabelo Mokoena');
  await clerk.selectOption(await clerk.locator('option', { hasText: 'Kabelo Mokoena' }).getAttribute('value'));

  // Walk-in: two adults and a teenager pay $13 in cash with a $20 note
  await addTickets(page, 'Adult', 2);
  await addTickets(page, 'Child (9-17 yrs)', 1);
  await page.getByLabel('Customer / Group Name (optional)').fill('Sebina family');
  await selectWithOption(page, 'Mobile Pay').selectOption('Cash');
  await page.getByPlaceholder('0.00').last().fill('20');
  await mark(page.getByRole('button', { name: /Issue Ticket/ }));
  await shot(page, 'entrance-walk-in', { full: true });
  await unmark(page);
  await issueTicket(page);

  // Drive-in: two adults and a toddler arrive by car and pay $10 by card
  await addTickets(page, 'Adult', 2);
  await addTickets(page, 'Child (under 9)', 1);
  await page.getByRole('radio', { name: 'Drive-in' }).click();
  await page.getByLabel('Vehicle Reg Number').fill('B 482 DKT');
  await selectWithOption(page, 'Mobile Pay').selectOption('Card');
  await mark(page.getByLabel('Vehicle Reg Number'));
  await shot(page, 'entrance-drive-in', { full: true });
  await unmark(page);
  await issueTicket(page, 'entrance-receipt');
  await logout(page);
});
