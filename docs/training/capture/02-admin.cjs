// Step 02: signing in, forgot password, and the administrator's setup (settings, users, terminals, password reset).
const { login, logout, tab, shot, mark, unmark, BASE, step } = require('./lib.cjs');

step('02 admin', async (page, c) => {

  // Sign-in screen with an email typed in
  await page.goto(BASE + '/');
  await page.getByPlaceholder('name@crescent.com').fill('thandi.moyo@crescent.example');
  await page.locator('input[type="password"]').fill('example-password');
  await mark(page.getByRole('button', { name: /^sign in$/i }));
  await shot(page, 'sign-in');
  await unmark(page);

  // Forgot password: the request goes to an administrator
  await page.locator('input[type="password"]').fill('');
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.getByPlaceholder('name@crescent.com').fill('thandi.moyo@crescent.example');
  await page.locator('form[aria-label="Forgot password"] button[type="submit"]').click();
  await page.waitForTimeout(600);
  await shot(page, 'forgot-password-sent');

  // Administrator: company settings
  await login(page, c.ADMIN_EMAIL, c.ADMIN_PASSWORD);
  await tab(page, 'Settings');
  const form = page.locator('form[aria-label="Company settings"]');
  await form.getByLabel('Company address').fill('12 Sample Road, Gaborone, Botswana');
  await form.getByLabel('Contact number').fill('+267 390 0000');
  await form.getByLabel('Email').fill('accounts@crescent.example');
  await form.getByLabel('VAT number').fill('VAT-SAMPLE-0001');
  await form.getByLabel('TIN number').fill('TIN-SAMPLE-0001');
  await form.getByLabel('Botswana Pula (BWP)').fill('13.6');
  await mark(form.getByRole('button', { name: /save settings/i }));
  await shot(page, 'settings');
  await unmark(page);
  await form.getByRole('button', { name: /save settings/i }).click();
  await page.waitForTimeout(800);

  // Administrator: add the Cashier's account with a POS terminal
  await tab(page, 'User Management');
  await shot(page, 'users-reset-request');
  await page.getByRole('button', { name: 'Add user' }).click();
  await page.getByLabel('Full name').fill('Kagiso Sithole');
  await page.locator('form').getByLabel('Email').fill('kagiso.sithole@crescent.example');
  await page.getByPlaceholder(/Min \d+ characters/).first().fill(c.STAFF_PASSWORD);
  await page.getByLabel('Role').selectOption('Cashier');
  await page.waitForTimeout(300);
  await page.locator('form').getByLabel('Espresso Bar').check();
  await mark(page.getByRole('button', { name: 'Create user' }));
  await shot(page, 'add-user');
  await unmark(page);
  await page.getByRole('button', { name: 'Create user' }).click();
  await page.waitForTimeout(1200);
  await shot(page, 'users-list');

  // Assign terminals dialog (opened for the Receptionist, then cancelled)
  await page.getByRole('button', { name: 'Assign terminals to Thandi Moyo' }).click();
  await shot(page, 'assign-terminals', { locator: page.getByRole('dialog', { name: 'Assign POS terminals' }) });
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

  // Answer Thandi's reset request with a new password
  await page.getByRole('region', { name: 'Password reset requests' }).getByRole('button', { name: 'Set new password' }).click();
  await page.getByRole('dialog', { name: 'Reset password' }).locator('input[type="password"]').fill(c.STAFF_PASSWORD);
  await shot(page, 'reset-password', { locator: page.getByRole('dialog', { name: 'Reset password' }) });
  await page.getByRole('dialog').getByRole('button', { name: 'Save password' }).click();
  await page.waitForTimeout(800);

  await logout(page);
});
