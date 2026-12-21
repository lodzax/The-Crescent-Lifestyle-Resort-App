// Step 08: guest folio and quotation (Receptionist), invoice settlement (Finance), and closing POS sessions at shift end.
const { login, logout, tab, shot, mark, unmark, step } = require('./lib.cjs');

const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

async function closeSession(page, counts, notes, capture) {
  await page.getByRole('button', { name: 'Close session' }).click();
  for (const [code, amount] of Object.entries(counts)) await page.getByLabel(`Cash counted (${code})`).fill(amount);
  if (notes) await page.locator('form[aria-label="Close POS session"]').getByLabel('Notes (optional)').fill(notes);
  if (capture) {
    await mark(page.getByRole('button', { name: 'Submit count and close' }));
    await shot(page, capture);
    await unmark(page);
  }
  await page.getByRole('button', { name: 'Submit count and close' }).click();
  // Closing shows the session's Z-report
  await page.getByRole('button', { name: 'Close report' }).waitFor();
  await page.waitForTimeout(600);
  if (capture) await shot(page, 'z-report', { locator: page.getByRole('dialog', { name: /^Z-Report/ }).locator('> div') });
  await page.getByRole('button', { name: 'Close report' }).click();
  await page.waitForTimeout(400);
}

step('08 close and finance', async (page, c) => {
  // ---- Receptionist: a guest's folio, then a quotation ----
  await login(page, 'thandi.moyo@crescent.example', c.STAFF_PASSWORD);
  await tab(page, 'Guest Ledger');
  await page.getByRole('row', { name: /Lindiwe/ }).click();
  await page.waitForTimeout(500);
  await mark(page.getByRole('button', { name: /Settle Guest Balance on POS/ }));
  await shot(page, 'guest-ledger-folio', { full: true });
  await unmark(page);
  await page.getByRole('button', { name: /Settle Guest Balance on POS/ }).click();
  await page.waitForTimeout(400);
  await shot(page, 'folio-settle');
  await page.getByRole('heading', { name: 'Settle Outstanding Folio Balance' }).locator('xpath=..').locator('button').first().click();
  await page.waitForTimeout(300);

  await tab(page, 'Quotations');
  const q = page.locator('form[aria-label="Quotation"]');
  await q.getByLabel('Customer name').fill('Sample Holdings Ltd');
  await q.getByLabel('Email (optional)').fill('events@sample-holdings.example');
  await q.getByLabel('Valid until').fill(day(14));
  await q.getByLabel('Description 1').fill('Conference Hall A, full day');
  await q.getByLabel('Quantity 1').fill('1');
  await q.getByLabel('Unit price 1').fill('800');
  await q.getByRole('button', { name: 'Add line' }).click();
  await q.getByLabel('Description 2').fill('Lunch buffet per delegate');
  await q.getByLabel('Quantity 2').fill('40');
  await q.getByLabel('Unit price 2').fill('18');
  await q.getByLabel('Notes / terms (printed on the quotation)').fill('50% deposit confirms the booking. Prices valid until the date shown.');
  await mark(q.getByRole('button', { name: 'Save quotation' }));
  await shot(page, 'quotation-form', { full: true });
  await unmark(page);
  await q.getByRole('button', { name: 'Save quotation' }).click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /Sample Holdings Ltd/ }).first().click();
  await page.waitForTimeout(400);
  await page.locator('select[aria-label^="Status of"]').first().selectOption('Sent');
  await page.waitForTimeout(800);
  await shot(page, 'quotation-saved', { full: true });

  // Receptionist closes the Dining Room and Suite Room Rate sessions
  await tab(page, 'Point of Sale');
  await page.getByRole('button', { name: /Dining Room/ }).first().click();
  await closeSession(page, { USD: '50', ZAR: '0', BWP: '0' }, '');
  await page.getByRole('button', { name: /Suite Room Rate/ }).first().click();
  await closeSession(page, { USD: '0', ZAR: '0', BWP: '0' }, '');
  await logout(page);

  // ---- Finance: settle the guest's invoice ----
  await login(page, 'lerato.banda@crescent.example', c.STAFF_PASSWORD);
  await tab(page, 'Billing');
  await page.getByText('Lindiwe Khumalo', { exact: true }).first().click();
  await page.waitForTimeout(400);
  await page.getByLabel('Invoice currency').selectOption('USD');
  await page.getByLabel('Payment method').selectOption({ label: 'Visa/Gold Key' });
  await mark(page.getByRole('button', { name: /Execute Settlement Payout/ }));
  await shot(page, 'billing-invoice', { full: true });
  await unmark(page);
  await page.getByRole('button', { name: /Execute Settlement Payout/ }).click();
  await page.waitForTimeout(1200);
  await shot(page, 'billing-paid', { full: true });
  await page.getByRole('button', { name: 'Compile Room Ledger Invoice' }).click();
  await page.waitForTimeout(500);
  await shot(page, 'billing-compile');
  await logout(page);

  // ---- Cashier closes the Espresso Bar session (a small shortage, to show a cash difference) ----
  await login(page, 'kagiso.sithole@crescent.example', c.STAFF_PASSWORD);
  await tab(page, 'Point of Sale');
  await closeSession(page, { USD: '130', ZAR: '0', BWP: '431.20' }, 'Short $2.50, reported to the duty manager', 'pos-close-session');
  await shot(page, 'z-report-after-close', { full: true });
  await logout(page);
});
