// Step 12: the stock issuing reports, from the issues made in step 11. The figures are checked in the Excel download
// (the preview is a PDF), and the preview and the PDF download are checked to open.
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const XLSX = require('../../../node_modules/xlsx');
const { login, logout, tab, shot, step } = require('./lib.cjs');

async function sheetText(download) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'stock-report-')), download.suggestedFilename());
  await download.saveAs(file);
  const book = XLSX.read(fs.readFileSync(file));
  fs.rmSync(path.dirname(file), { recursive: true, force: true });
  return book.SheetNames.map(n => `## ${n}\n` + XLSX.utils.sheet_to_csv(book.Sheets[n])).join('\n');
}

step('12 stock reports', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  for (const [email, name] of [['neo.dube@crescent.example', 'General Manager'], ['lerato.banda@crescent.example', 'Finance']]) {
    await login(page, email, c.STAFF_PASSWORD);
    await tab(page, 'Reports');
    await page.getByRole('button', { name: 'All time' }).click();
    await page.getByRole('heading', { name: 'Stock', exact: true }).waitFor();
    const excel = async card => {
      const [d] = await Promise.all([page.waitForEvent('download'), card.getByRole('button', { name: 'Excel' }).click()]);
      return sheetText(d);
    };

    // Stock Issuing: 3 issues, USD 70.00 issued; the 2 closed ones used 38.50 and wasted 5.50
    const issuing = page.locator('[aria-label="Stock Issuing"]');
    const all = await excel(issuing);
    for (const expected of ['ISS-CRES-00001', 'ISS-CRES-00002', 'ISS-CRES-00003', 'Test Arabica Beans', 'Test Oat Milk', 'Kitchen', 'Cafe Bar', '70.00', '38.50', '5.50']) {
      assert.ok(all.includes(expected), `${name}: Stock Issuing report shows ${expected}\n${all}`);
    }
    await issuing.getByRole('button', { name: /View/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Stock Issuing Report' });
    await dialog.waitFor();
    await page.getByRole('button', { name: 'Close preview' }).waitFor();
    await page.waitForTimeout(800);
    if (name === 'General Manager') await shot(page, 'report-stock-issuing');
    await page.getByRole('button', { name: 'Close preview' }).click();

    // Filtered to the Kitchen: only the open oat milk issue
    await issuing.getByLabel('Destination').selectOption('Kitchen');
    const kitchen = await excel(issuing);
    assert.ok(kitchen.includes('ISS-CRES-00002') && !kitchen.includes('ISS-CRES-00001'), `${name}: Kitchen filter`);

    // Usage and wastage counts closed issues only
    const usage = page.locator('[aria-label="Stock Usage and Wastage"]');
    const u = await excel(usage);
    for (const expected of ['Test Arabica Beans', '38.50', '5.50']) assert.ok(u.includes(expected), `${name}: usage report shows ${expected}\n${u}`);
    assert.ok(!u.includes('Test Oat Milk'), 'the open issue is not in usage');
    await usage.getByRole('button', { name: /View/ }).click();
    await page.getByRole('dialog', { name: 'Stock Usage and Wastage Report' }).waitFor();
    await page.waitForTimeout(800);
    if (name === 'General Manager') await shot(page, 'report-stock-usage');
    await page.getByRole('button', { name: 'Close preview' }).click();

    const [pdf] = await Promise.all([page.waitForEvent('download'), issuing.getByRole('button', { name: 'PDF' }).click()]);
    assert.match(pdf.suggestedFilename(), /^Stock_Issuing_Report_Kitchen.*\.pdf$/);
    await logout(page);
  }
  assert.deepEqual(errors, [], 'no page errors');
  console.log('  stock report checks passed');
});
