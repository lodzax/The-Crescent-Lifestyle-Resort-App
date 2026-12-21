// Step 03: the screen tour and header (Receptionist), the staff roster (General Manager) and bookings (Receptionist).
const { login, logout, tab, shot, mark, unmark, step } = require('./lib.cjs');

const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

step('03 front office', async (page, c) => {
  // General Manager logs a new roster shift
  await login(page, 'neo.dube@crescent.example', c.STAFF_PASSWORD);
  await tab(page, 'Staff Roster');
  await page.getByRole('button', { name: 'Log Shift' }).click();
  await page.getByPlaceholder('e.g. Liam Sterling').fill('Naledi Sebego');
  await page.getByPlaceholder('e.g. Chef de Cuisine').fill('Waiter');
  const rosterForm = page.locator('form').filter({ hasText: 'Roster Scheduling Form' });
  await rosterForm.locator('select').nth(0).selectOption('Kitchen & Restaurant');
  await rosterForm.locator('select').nth(1).selectOption('Afternoon (14:00 - 22:00)');
  await page.getByPlaceholder('+1 (555) 700-1122').fill('+267 71 000 106');
  await page.getByPlaceholder('25.00').fill('6.5');
  await mark(page.getByRole('button', { name: /Commit Roster Row/ }));
  await shot(page, 'roster-form');
  await unmark(page);
  await page.getByRole('button', { name: /Commit Roster Row/ }).click();
  await page.waitForTimeout(1000);
  await shot(page, 'roster-list');
  await logout(page);

  // Receptionist: the header and the account dialogs
  await login(page, 'thandi.moyo@crescent.example', c.STAFF_PASSWORD);
  await shot(page, 'header', { clip: { x: 640, y: 0, width: 640, height: 64 } });

  await page.getByRole('button', { name: 'Change password' }).click();
  await shot(page, 'change-password', { locator: page.getByRole('dialog').first() });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  if (await page.getByRole('dialog').count()) await page.getByRole('dialog').getByRole('button', { name: /cancel|close/i }).first().click();

  await page.getByRole('button', { name: 'My activity' }).click();
  await shot(page, 'my-activity', { locator: page.getByRole('dialog').first() });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  if (await page.getByRole('dialog').count()) await page.getByRole('dialog').getByRole('button', { name: /close/i }).first().click();

  // Bookings: one shown step by step, then four more for the sample data
  await tab(page, 'Bookings');
  const bookings = [
    ['Lindiwe Khumalo', 'lindiwe.k@guest.example', '+267 72 000 201', 'Accommodation', 'Suite 105', 'Thandi Moyo', 0, 3, '480', 'USD'],
    ['James Carter', 'james.carter@guest.example', '+27 82 000 0202', 'Accommodation', 'Suite 108', 'Thandi Moyo', -1, 2, '360', 'ZAR'],
    ['Sample Holdings Ltd', 'events@sample-holdings.example', '+267 390 0203', 'Conferencing', 'Conference Hall A, 40 delegates', 'Boitumelo Kgosi', 4, 4, '1200', 'USD'],
    ['Mosadi & Tebogo', 'mosadi.t@guest.example', '+267 72 000 204', 'Weddings', 'Garden Pavilion, 120 guests', 'Boitumelo Kgosi', 33, 33, '3500', 'BWP'],
    ['Peter Nkosi', 'peter.nkosi@guest.example', '+267 72 000 205', 'Restaurant', 'Table 4 at 19:00', '', 0, 0, '60', 'USD'],
  ];
  for (const [i, [name, email, phone, division, details, host, from, to, price, currency]] of bookings.entries()) {
    await page.getByRole('button', { name: 'New Strategic Booking' }).click();
    await page.getByPlaceholder('e.g. Lord Harrington').fill(name);
    await page.getByPlaceholder('name@noble.com').fill(email);
    await page.getByPlaceholder('+44 7911 110928').fill(phone);
    const form = page.locator('form').filter({ hasText: 'Create Unified Resort Booking Record' });
    await form.locator('select').nth(0).selectOption(division);
    await page.getByPlaceholder('e.g. Royal Suite 105, Garden Lawn B & Catering').fill(details);
    if (host) {
      const hostSelect = form.locator('select').nth(1);
      await hostSelect.selectOption(await hostSelect.locator('option', { hasText: host }).first().getAttribute('value'));
    }
    await form.locator('input[type="date"]').nth(0).fill(day(from));
    await form.locator('input[type="date"]').nth(1).fill(day(to));
    await page.getByPlaceholder('e.g. 1500.00').fill(price);
    await form.locator('select').nth(2).selectOption(currency);
    if (i === 0) {
      await mark(page.getByRole('button', { name: 'Confirm Booking & Alerts' }));
      await shot(page, 'booking-form');
      await unmark(page);
    }
    await page.getByRole('button', { name: 'Confirm Booking & Alerts' }).click();
    await page.waitForTimeout(900);
    if (i === 0) await shot(page, 'booking-confirmation');
  }
  await page.waitForTimeout(800);
  await shot(page, 'bookings-grid', { full: true });
  await page.locator('button[title*="List" i], button[aria-label*="List" i]').first().click().catch(() => {});
  await page.waitForTimeout(500);
  await shot(page, 'bookings-list');

  await logout(page);
});
