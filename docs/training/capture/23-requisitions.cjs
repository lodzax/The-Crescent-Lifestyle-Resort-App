// Step 23: requisitions. Staff submit them; they are approved by the General Manager, then Finance, then an Accountant or a
// Director. The screen is used to raise one (as a cashier) and to approve the first step (as the General Manager); the
// server's rules for the order of the steps, who may decide, self-approval, rejection and cancelling are checked through the API.
const assert = require('assert/strict');
const { BASE, login, logout, tab, step } = require('./lib.cjs');

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const DOC = (title, extra = {}) => ({ title, department: 'Restaurant', neededBy: '2099-01-31', priority: 'Normal', justification: 'The old one failed', items: [{ description: 'Deep fryer', quantity: 2, unit: 'each', unitCostUSD: 150.5 }], ...extra });

step('23 requisitions', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const CASHIER = 'kabelo.mokoena@crescent.example', FINANCE = 'lerato.banda@crescent.example', GM = 'neo.dube@crescent.example';
  const tokenFor = async (email, password) => (await api('POST', '/login', { email, password })).json.token;
  const admin = await tokenFor(c.ADMIN_EMAIL, c.ADMIN_PASSWORD);
  for (const [name, email, role] of [['Tendai Moyo', 'tendai.moyo@crescent.example', 'Director'], ['Ruth Kgosi', 'ruth.kgosi@crescent.example', 'Accountant']]) {
    const r = await api('POST', '/users', { name, email, role, password: c.STAFF_PASSWORD, posTerminals: [] }, admin);
    assert.ok(r.status === 200 || r.status === 201 || r.status === 409, `create ${role}: ${r.status}`);
  }
  const DIRECTOR = 'tendai.moyo@crescent.example', ACCOUNTANT = 'ruth.kgosi@crescent.example';
  const cashier = await tokenFor(CASHIER, c.STAFF_PASSWORD), gm = await tokenFor(GM, c.STAFF_PASSWORD), finance = await tokenFor(FINANCE, c.STAFF_PASSWORD);
  const director = await tokenFor(DIRECTOR, c.STAFF_PASSWORD), accountant = await tokenFor(ACCOUNTANT, c.STAFF_PASSWORD);
  const list = async t => (await api('GET', '/state?since=', null, t)).json.collections.requisitions;
  const find = async (t, title) => (await list(t)).find(r => r.title === title);

  // A cashier raises a requisition on screen
  await login(page, CASHIER, c.STAFF_PASSWORD);
  await tab(page, 'Requisitions');
  await page.getByRole('button', { name: 'New requisition' }).click();
  const form = page.getByRole('form', { name: 'New requisition' });
  await form.getByLabel('Title').fill('Replacement deep fryer');
  await form.getByLabel('Department').selectOption('Restaurant');
  await form.getByLabel('Why is it needed?').fill('The old fryer no longer heats');
  await form.getByLabel('Item 1 description').fill('Twin-basket deep fryer');
  await form.getByLabel('Item 1 quantity').fill('2');
  await form.getByLabel('Item 1 estimated cost each').fill('150.50');
  assert.match(await form.getByTestId('draft-total').innerText(), /301\.00/);
  await form.getByRole('button', { name: 'Submit for approval' }).click();
  await page.getByText(/now with the General Manager/).waitFor();
  const card = page.getByRole('listitem', { name: /Requisition REQ-/ }).first();
  await card.getByRole('button').first().click();
  assert.match(await card.innerText(), /Awaiting General Manager/);
  assert.equal(await card.getByRole('button', { name: 'Approve' }).count(), 0, 'the author cannot approve');
  await logout(page);

  // Nobody but the author and the approvers sees it
  const fryer = await find(cashier, 'Replacement deep fryer');
  assert.equal(fryer.status, 'Awaiting General Manager'); assert.equal(fryer.totalUSD, 301); assert.match(fryer.number, /^REQ-\d{5}$/);
  const otherStaff = await tokenFor('mpho.ndlovu@crescent.example', c.STAFF_PASSWORD);
  assert.equal((await list(otherStaff)).length, 0, 'other staff do not see it');

  // The General Manager approves on screen
  await login(page, GM, c.STAFF_PASSWORD);
  await tab(page, 'Requisitions');
  const gmCard = page.getByRole('listitem', { name: `Requisition ${fryer.number}` });
  await gmCard.getByRole('button').first().click();
  await gmCard.getByLabel(`Note for ${fryer.number}`).fill('Go ahead');
  await gmCard.getByRole('button', { name: 'Approve' }).click();
  await page.getByText(`${fryer.number} approved.`).waitFor();
  await logout(page);
  assert.equal((await find(cashier, 'Replacement deep fryer')).status, 'Awaiting Finance');

  const decide = (token, id, body) => api('POST', `/requisitions/${id}/decision`, body, token);
  // The steps cannot be skipped or taken by the wrong role
  assert.equal((await decide(director, fryer.id, { decision: 'approve' })).status, 403, 'a Director cannot jump ahead of Finance');
  assert.equal((await decide(gm, fryer.id, { decision: 'approve' })).status, 403, 'a General Manager cannot take the Finance step');
  assert.equal((await decide(cashier, fryer.id, { decision: 'approve' })).status, 403, 'the author cannot approve');
  assert.equal((await decide(admin, fryer.id, { decision: 'approve' })).status, 403, 'an Admin does not approve');
  assert.equal((await decide(finance, fryer.id, { decision: 'approve', status: 'Awaiting General Manager' })).status, 409, 'an out-of-date screen is refused');
  assert.equal((await decide(finance, fryer.id, { decision: 'approve', note: 'Budget available' })).status, 200);
  assert.equal((await find(cashier, 'Replacement deep fryer')).status, 'Awaiting Accountant or Director');
  assert.equal((await decide(accountant, fryer.id, { decision: 'approve' })).status, 200, 'an Accountant finishes it');
  const done = await find(director, 'Replacement deep fryer');
  assert.equal(done.status, 'Approved');
  assert.deepEqual(done.steps.map(s => [s.stage, s.decision, s.byRole]), [['gm', 'Approved', 'General Manager'], ['finance', 'Approved', 'Finance'], ['final', 'Approved', 'Accountant']]);
  assert.equal((await decide(director, fryer.id, { decision: 'reject', note: 'too late' })).status, 409, 'a finished requisition is closed');

  // A Director can be the last step too, and rejection needs a reason and ends it
  const mk = async (title, token = cashier) => { const r = await api('POST', '/requisitions', DOC(title), token); assert.equal(r.status, 200, JSON.stringify(r.json)); return find(token, title); };
  const second = await mk('Chef knives');
  assert.equal((await decide(gm, second.id, { decision: 'approve' })).status, 200); assert.equal((await decide(finance, second.id, { decision: 'approve' })).status, 200);
  assert.equal((await decide(director, second.id, { decision: 'approve' })).status, 200); assert.equal((await find(gm, 'Chef knives')).status, 'Approved');
  const third = await mk('Gold taps');
  assert.equal((await decide(gm, third.id, { decision: 'approve' })).status, 200);
  assert.equal((await decide(finance, third.id, { decision: 'reject' })).status, 400, 'a rejection needs a reason');
  assert.equal((await decide(finance, third.id, { decision: 'reject', note: 'Not in the budget' })).status, 200);
  const rejected = await find(cashier, 'Gold taps');
  assert.equal(rejected.status, 'Rejected'); assert.equal(rejected.steps.at(-1).note, 'Not in the budget');
  assert.equal((await decide(accountant, third.id, { decision: 'approve' })).status, 409, 'a rejected requisition stays rejected');

  // A General Manager's own request goes straight to Finance, and cannot be approved by themselves
  const gmOwn = await mk('Office chairs', gm);
  assert.equal(gmOwn.status, 'Awaiting Finance'); assert.equal(gmOwn.steps[0].decision, 'Not needed');
  // Cancelling: the author only (or an Admin) while it is open
  const fourth = await mk('Tents');
  assert.equal((await api('POST', `/requisitions/${fourth.id}/cancel`, {}, gm)).status, 403, 'another person cannot cancel');
  assert.equal((await api('POST', `/requisitions/${fourth.id}/cancel`, {}, cashier)).status, 200);
  assert.equal((await find(cashier, 'Tents')).status, 'Cancelled');
  assert.equal((await decide(gm, fourth.id, { decision: 'approve' })).status, 409, 'a cancelled requisition cannot be approved');
  assert.equal((await api('POST', `/requisitions/${done.id}/cancel`, {}, cashier)).status, 403, 'an approved requisition cannot be cancelled');

  // The server refuses bad requests, forged writes through the sync route, and records the audit trail
  assert.equal((await api('POST', '/requisitions', DOC('Bad', { items: [] }), cashier)).status, 400);
  assert.equal((await api('POST', '/requisitions', DOC('Free', { items: [{ description: 'x', quantity: 1, unit: 'each', unitCostUSD: 0 }] }), cashier)).status, 400);
  const forged = { ...done, id: 'RQ-FORGED', status: 'Approved' };
  assert.equal((await api('POST', '/changes', { batchId: 'BT-RQ', ops: [{ type: 'insert', collection: 'requisitions', id: 'RQ-FORGED', data: forged }] }, admin)).status, 403, 'requisitions cannot be written through sync');
  const audits = (await api('GET', '/state?since=', null, admin)).json.collections.audits.map(a => a.action);
  for (const a of ['Submit Requisition', 'Approve Requisition', 'Reject Requisition', 'Cancel Requisition']) assert.ok(audits.includes(a), `audit: ${a}`);
  assert.deepEqual(errors, [], 'no page errors');
});
