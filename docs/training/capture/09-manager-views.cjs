// Step 09: the manager's and finance's overview pages once the day's activity is in.
const { login, logout, tab, shot, step } = require('./lib.cjs');

async function report(page, name, file) {
  await page.locator(`[aria-label="${name}"]`).getByRole('button', { name: /View/ }).click();
  await page.getByRole('button', { name: 'Close preview' }).waitFor();
  await page.waitForTimeout(600);
  await shot(page, file);
  await page.getByRole('button', { name: 'Close preview' }).click();
  await page.waitForTimeout(300);
}

step('09 manager views', async (page, c) => {
  await login(page, 'neo.dube@crescent.example', c.STAFF_PASSWORD);
  await shot(page, 'gm-dashboard');
  await tab(page, 'Transactions');
  await shot(page, 'transactions', { full: true });
  await tab(page, 'Z-Reports');
  await shot(page, 'z-reports-list', { full: true });
  await tab(page, 'Analytics');
  await shot(page, 'analytics', { full: true });
  await tab(page, 'Reports');
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await shot(page, 'reports', { full: true });
  await report(page, 'Sales Report', 'report-sales');
  await report(page, 'Z-Report Summary', 'report-z-summary');
  await tab(page, 'Audit Logs');
  await shot(page, 'audit-logs', { full: true });
  await logout(page);
});
