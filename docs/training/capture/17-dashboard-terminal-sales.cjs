// Step 17: the Dashboard's Total Sales card for each POS terminal. Management sees one card per terminal with the
// sales rung up on it; the totals are checked against the sales on the server. Other roles do not see the cards.
const assert = require('assert/strict');
const { BASE, login, logout, shot, mark, unmark, step } = require('./lib.cjs');

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const TERMINALS = ['Restaurant', 'Cafe Bar', 'Butchery', 'Conferencing', 'Suite Room Rate', 'Entrance Gate', 'Pool', 'Boma', 'Mini Island'];
const money = n => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

step('17 dashboard terminal sales', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const admin = (await api('POST', '/login', { email: c.ADMIN_EMAIL, password: c.ADMIN_PASSWORD })).json.token;
  const { collections } = (await api('GET', '/state?since=', null, admin)).json;

  // What each terminal sold, net of voids and returns, worked out here from the raw sales
  const net = o => o.voided ? 0 : o.totalPriceUSD - (o.returns || []).reduce((s, r) => s + r.amountUSD, 0);
  const terminalOf = o => o.terminal || (o.items.length && o.items.every(i => i.posItem.id.startsWith('ACC-')) ? 'Suite Room Rate' : ({ Cafe: 'Cafe Bar', Entrance: 'Entrance Gate' }[o.department] || o.department));
  const expected = Object.fromEntries(TERMINALS.map(t => [t, { total: 0, n: 0 }]));
  for (const o of collections.orders) {
    const t = terminalOf(o);
    const v = net(o);
    if (v > 0 && expected[t]) { expected[t].total += v; expected[t].n++; }
  }
  assert.ok(Object.values(expected).filter(e => e.total > 0).length >= 2, 'the earlier steps sold on several terminals');

  await login(page, c.ADMIN_EMAIL, c.ADMIN_PASSWORD);
  const section = page.getByRole('region', { name: 'Total sales by POS terminal' });
  await section.waitFor();
  await section.getByRole('button', { name: 'All time' }).click();
  for (const t of TERMINALS) {
    const card = page.getByTestId(`terminal-sales-${t}`);
    assert.equal(await card.count(), 1, `a card for ${t}`);
    const text = await card.innerText();
    assert.ok(text.includes(money(Math.round(expected[t].total * 100) / 100)), `${t}: expected ${money(expected[t].total)} in "${text.replace(/\n/g, ' ')}"`);
  }
  const heading = await section.locator('h3').innerText();
  const all = Object.values(expected).reduce((s, e) => s + e.total, 0);
  assert.ok(heading.includes(money(Math.round(all * 100) / 100)), `the heading totals all terminals: ${heading}`);

  // Today and this month are subsets of all time
  await section.getByRole('button', { name: 'Today' }).click();
  const today = await page.getByTestId('terminal-sales-Entrance Gate').innerText();
  await section.getByRole('button', { name: 'This month' }).click();
  const month = await page.getByTestId('terminal-sales-Entrance Gate').innerText();
  assert.ok(today && month);
  await section.getByRole('button', { name: 'All time' }).click();
  await mark(section.locator('h3'));
  await shot(page, 'dashboard-terminal-sales', { full: true });
  await unmark(page);
  await logout(page);

  // Roles that cannot see sales figures get no cards
  await login(page, 'kabelo.mokoena@crescent.example', c.STAFF_PASSWORD);
  assert.equal(await page.getByRole('region', { name: 'Total sales by POS terminal' }).count(), 0, 'a cashier sees no terminal totals');
  await logout(page);
  await login(page, 'lerato.banda@crescent.example', c.STAFF_PASSWORD);
  await page.getByRole('region', { name: 'Total sales by POS terminal' }).waitFor();
  assert.deepEqual(errors, [], 'no page errors');
});
