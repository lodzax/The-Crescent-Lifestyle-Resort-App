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
  await page.getByText(`${fryer.number} approved and signed.`).waitFor();
  await page.getByRole('tab', { name: /All requisitions/ }).click();
  if ((await gmCard.getByRole('button').first().getAttribute('aria-expanded')) !== 'true') await gmCard.getByRole('button').first().click();
  await gmCard.getByLabel('Approval signatures').waitFor();
  assert.equal(await gmCard.getByAltText(/Signature QR/).count(), 1, 'the approval carries a QR signature');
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
  // Each approval is signed; the QR opens a public check that confirms it and fails for anything altered
  const signed = done.steps.filter(x => x.signature);
  assert.equal(signed.length, 3, 'three signatures');
  for (const x of signed) {
    const ok = await fetch(`${BASE}/verify/${done.id}/${x.stage}/${x.signature}`);
    const html = await ok.text();
    assert.equal(ok.status, 200); assert.match(html, /Valid signature/); assert.ok(html.includes(x.byName) && html.includes(done.number), 'names the approver and requisition');
  }
  const bad = async (path) => fetch(`${BASE}/verify/${path}`);
  const s0 = signed[0];
  assert.equal((await bad(`${done.id}/${s0.stage}/${'0'.repeat(32)}`)).status, 404, 'a made-up code fails');
  assert.equal((await bad(`${done.id}/${signed[1].stage}/${s0.signature}`)).status, 404, 'a code from another step fails');
  assert.equal((await bad(`RQ-NONE/${s0.stage}/${s0.signature}`)).status, 404, 'an unknown requisition fails');
  assert.notEqual(signed[0].signature, signed[1].signature);

  // The approved requisition downloads as a PDF
  await login(page, CASHIER, c.STAFF_PASSWORD);
  await tab(page, 'Requisitions');
  await page.getByRole('tab', { name: /My requisitions/ }).click();
  const doneCard = page.getByRole('listitem', { name: `Requisition ${done.number}` });
  await doneCard.getByRole('button').first().click();
  const [download] = await Promise.all([page.waitForEvent('download'), doneCard.getByRole('button', { name: 'Download PDF' }).click()]);
  assert.equal(download.suggestedFilename(), `Crescent_${done.number}.pdf`);
  const fs = require('fs'); const path = await download.path();
  const bytes = fs.readFileSync(path);
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-', 'a PDF');
  assert.ok(bytes.length > 5000, 'with content');
  assert.equal(await doneCard.getByRole('button', { name: 'Download PDF' }).count(), 1);
  await logout(page);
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

  // Flagging: an approver asks the requester a question; it waits for the answer, then returns to that approver
  const flagged = await mk('Mower');
  const flag = (token, id, body) => api('POST', `/requisitions/${id}/flag`, body, token);
  assert.equal((await flag(finance, flagged.id, { note: 'too early' })).status, 403, 'only the current step can flag');
  assert.equal((await flag(gm, flagged.id, { note: '' })).status, 400, 'a flag needs a question');
  assert.equal((await flag(cashier, flagged.id, { note: 'self' })).status, 403, 'the author cannot flag');
  assert.equal((await flag(gm, flagged.id, { note: 'Which model, and is there a quote?' })).status, 200);
  const f1 = await find(cashier, 'Mower');
  assert.equal(f1.status, 'Flagged for clarification'); assert.equal(f1.flaggedAt, 'gm');
  assert.equal((await decide(gm, flagged.id, { decision: 'approve' })).status, 409, 'a flagged requisition cannot be approved');
  assert.equal((await flag(gm, flagged.id, { note: 'again' })).status, 409, 'nor flagged twice');
  const clarify = (token, id, body) => api('POST', `/requisitions/${id}/clarify`, body, token);
  assert.equal((await clarify(gm, flagged.id, { note: 'no' })).status, 403, 'only the author answers');
  assert.equal((await clarify(cashier, flagged.id, { note: '' })).status, 400, 'an answer needs words');
  assert.equal((await clarify(cashier, flagged.id, { note: 'Honda HRX, quote attached at the office' })).status, 200);
  const f2 = await find(cashier, 'Mower');
  assert.equal(f2.status, 'Awaiting General Manager', 'back with the approver who asked'); assert.equal(f2.flaggedAt, undefined);
  assert.deepEqual(f2.steps.map(x => x.decision), ['Flagged', 'Clarified']);
  assert.equal((await clarify(cashier, flagged.id, { note: 'again' })).status, 409, 'no flag is open');
  assert.equal((await decide(gm, flagged.id, { decision: 'approve' })).status, 200, 'it then proceeds to the next approver');
  assert.equal((await find(cashier, 'Mower')).status, 'Awaiting Finance');
  // A flag at a later step returns to that step, and the approver may reject after the answer
  assert.equal((await flag(finance, flagged.id, { note: 'Budget line?' })).status, 200);
  assert.equal((await clarify(cashier, flagged.id, { note: 'Grounds budget' })).status, 200);
  assert.equal((await find(cashier, 'Mower')).status, 'Awaiting Finance');
  assert.equal((await decide(finance, flagged.id, { decision: 'reject', note: 'Over the grounds budget' })).status, 200);
  assert.equal((await find(cashier, 'Mower')).status, 'Rejected');
  const audited = (await api('GET', '/state?since=', null, admin)).json.collections.audits.map(a => a.action);
  for (const a of ['Flag Requisition', 'Clarify Requisition']) assert.ok(audited.includes(a), `audit: ${a}`);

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
