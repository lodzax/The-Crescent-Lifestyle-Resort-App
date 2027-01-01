// Step 24: changing a requisition (and the Finance Manager as second approver), and paying it out and accounting for it. The requester can edit it until the first approver
// approves, and can change a flagged one (which cancels the approvals it had). After the last approval the Treasurer or the
// Finance Manager pays it out and then acquits it. Also the Requisitions section of the manager dashboard.
const assert = require('assert/strict');
const { BASE, login, logout, tab, step } = require('./lib.cjs');

async function api(method, path, body, token) {
  const res = await fetch(BASE + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const DOC = (title, extra = {}) => ({ title, department: 'Restaurant', neededBy: '2099-01-31', priority: 'Normal', justification: 'Needed for service', items: [{ description: 'Gas bottles', quantity: 4, unit: 'each', unitCostUSD: 25 }], ...extra });

step('24 requisition payout', async (page, c) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const emails = { cashier: 'kabelo.mokoena@crescent.example', gm: 'neo.dube@crescent.example', finance: 'lerato.banda@crescent.example', director: 'tendai.moyo@crescent.example', accountant: 'ruth.kgosi@crescent.example', treasurer: 'sipho.zulu@crescent.example', fm: 'grace.tau@crescent.example' };
  const tokenFor = async (email, password) => (await api('POST', '/login', { email, password })).json.token;
  const admin = await tokenFor(c.ADMIN_EMAIL, c.ADMIN_PASSWORD);
  for (const [name, email, role] of [['Tendai Moyo', emails.director, 'Director'], ['Ruth Kgosi', emails.accountant, 'Accountant'], ['Sipho Zulu', emails.treasurer, 'Treasurer'], ['Grace Tau', emails.fm, 'Finance Manager']]) {
    const r = await api('POST', '/users', { name, email, role, password: c.STAFF_PASSWORD, posTerminals: [] }, admin);
    assert.ok([200, 201].includes(r.status) || /already|exists|in use/i.test(r.json.error || ''), `create ${role}: ${r.status} ${r.json.error}`); // step 23 made the Director and Accountant
  }
  const T = {};
  for (const k of Object.keys(emails)) T[k] = await tokenFor(emails[k], c.STAFF_PASSWORD);
  const list = async t => (await api('GET', '/state?since=', null, t)).json.collections.requisitions;
  const find = async (t, title) => (await list(t)).find(r => r.title === title);
  const mk = async title => { const r = await api('POST', '/requisitions', DOC(title), T.cashier); assert.equal(r.status, 200, JSON.stringify(r.json)); return find(T.cashier, title); };
  const decide = (t, id, body) => api('POST', `/requisitions/${id}/decision`, body, t);
  const approveAll = async (id, from = ['gm', 'finance', 'director']) => { for (const k of from) assert.equal((await decide(T[k], id, { decision: 'approve' })).status, 200, `approve as ${k}`); };

  // Editing before the first approver approves
  const a = await mk('Gas for the kitchen');
  const upd = (t, id, body) => api('POST', `/requisitions/${id}/update`, body, t);
  assert.equal((await upd(T.gm, a.id, DOC('Hijack'))).status, 403, 'only the author edits');
  assert.equal((await upd(T.cashier, a.id, DOC('Gas for the kitchen'))).status, 400, 'nothing changed');
  assert.equal((await upd(T.cashier, a.id, DOC('Gas for the kitchen', { items: [] }))).status, 400, 'an edit is checked like a new one');
  assert.equal((await upd(T.cashier, a.id, DOC('Gas bottles for the kitchen', { items: [{ description: 'Gas bottles', quantity: 6, unit: 'each', unitCostUSD: 25 }] }))).status, 200);
  const edited = await find(T.cashier, 'Gas bottles for the kitchen');
  assert.equal(edited.totalUSD, 150); assert.equal(edited.status, 'Awaiting General Manager'); assert.equal(edited.steps.at(-1).decision, 'Edited');
  assert.equal((await decide(T.gm, a.id, { decision: 'approve' })).status, 200);
  assert.equal((await upd(T.cashier, a.id, DOC('Too late'))).status, 409, 'locked once an approver has approved');

  // The same, on screen: the author edits one that is still with the first approver
  const b = await mk('Mop heads');
  await login(page, emails.cashier, c.STAFF_PASSWORD);
  await tab(page, 'Requisitions');
  await page.getByRole('tab', { name: /My requisitions/ }).click();
  const card = page.getByRole('listitem', { name: `Requisition ${b.number}` });
  await card.getByRole('button').first().click();
  assert.equal(await page.getByRole('listitem', { name: `Requisition ${a.number}` }).getByRole('button', { name: 'Edit this requisition' }).count(), 0, 'no Edit button once approved');
  await card.getByRole('button', { name: 'Edit this requisition' }).click();
  const form = page.getByRole('form', { name: `Edit ${b.number}` });
  await form.getByLabel('Title').fill('Mop heads and buckets');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText(`${b.number} updated.`).waitFor();
  await logout(page);
  assert.equal((await find(T.cashier, 'Mop heads and buckets')).status, 'Awaiting General Manager');

  // A flagged requisition: an answer alone keeps the approvals; a change voids them and starts again
  const f = await mk('Coolroom compressor');
  await decide(T.gm, f.id, { decision: 'approve' });
  assert.equal((await api('POST', `/requisitions/${f.id}/flag`, { note: 'Is there a cheaper model?' }, T.finance)).status, 200);
  assert.equal((await upd(T.cashier, f.id, DOC('Changed while flagged'))).status, 409, 'a flagged one is changed by answering');
  assert.equal((await api('POST', `/requisitions/${f.id}/clarify`, { note: 'No, it is the only one that fits', details: { ...DOC('Coolroom compressor'), items: [] } }, T.cashier)).status, 400, 'changes are checked');
  assert.equal((await api('POST', `/requisitions/${f.id}/clarify`, { note: 'No, it is the only one that fits' }, T.cashier)).status, 200);
  const kept = await find(T.cashier, 'Coolroom compressor');
  assert.equal(kept.status, 'Awaiting Finance'); assert.equal(kept.steps.filter(x => x.voided).length, 0, 'an answer alone keeps the approvals');

  assert.equal((await api('POST', `/requisitions/${f.id}/flag`, { note: 'The amount looks high' }, T.finance)).status, 200);
  const signedBefore = kept.steps.find(x => x.decision === 'Approved');
  const changedDoc = DOC('Coolroom compressor', { items: [{ description: 'Compressor 2hp', quantity: 1, unit: 'each', unitCostUSD: 300 }] });
  assert.equal((await api('POST', `/requisitions/${f.id}/clarify`, { note: 'Quote reduced to 300', details: changedDoc }, T.cashier)).status, 200);
  const restarted = await find(T.cashier, 'Coolroom compressor');
  assert.equal(restarted.status, 'Awaiting General Manager', 'it starts again with the first approver');
  assert.equal(restarted.totalUSD, 300); assert.ok(restarted.steps.find(x => x.decision === 'Approved').voided, 'the earlier approval is voided');
  const old = await fetch(`${BASE}/verify/${f.id}/gm/${signedBefore.signature}`);
  const oldHtml = await old.text();
  assert.match(oldHtml, /Superseded/, 'the old QR says it no longer stands'); assert.doesNotMatch(oldHtml, /Valid signature/);
  await approveAll(f.id);
  const reapproved = await find(T.cashier, 'Coolroom compressor');
  assert.equal(reapproved.status, 'Approved'); assert.equal(reapproved.steps.filter(x => x.decision === 'Approved' && !x.voided).length, 3);
  const fresh = reapproved.steps.find(x => x.decision === 'Approved' && !x.voided);
  assert.match(await (await fetch(`${BASE}/verify/${f.id}/gm/${fresh.signature}`)).text(), /Valid signature/, 'the new approval verifies');

  // Paying out: only the Treasurer or Finance Manager, and not before it is approved, and not more than approved
  const pay = (t, id, body) => api('POST', `/requisitions/${id}/disburse`, body, t);
  const acq = (t, id, body) => api('POST', `/requisitions/${id}/acquit`, body, t);
  const payDoc = { amountUSD: 300, method: 'Bank Transfer', reference: 'TRF-1001', date: '2099-01-02', note: '' };
  assert.equal((await pay(T.treasurer, a.id, payDoc)).status, 409, 'not approved yet');
  for (const who of ['accountant', 'director', 'gm', 'finance', 'cashier']) assert.equal((await pay(T[who], f.id, payDoc)).status, 403, `${who} cannot pay out`);
  assert.equal((await pay(T.admin || admin, f.id, payDoc)).status, 403, 'an Admin does not pay out');
  assert.equal((await pay(T.treasurer, f.id, { ...payDoc, amountUSD: 300.01 })).status, 400, 'no more than approved');
  assert.equal((await pay(T.treasurer, f.id, { ...payDoc, reference: '' })).status, 400, 'a transfer needs a reference');
  assert.equal((await api('POST', `/requisitions/${f.id}/cancel`, {}, T.cashier)).status, 403, 'an approved requisition cannot be cancelled');
  assert.equal((await acq(T.treasurer, f.id, { spentUSD: 300, returnedUSD: 0, receipts: 'R1' })).status, 409, 'not paid out yet');
  assert.equal((await pay(T.treasurer, f.id, { ...payDoc, amountUSD: 280 })).status, 200);
  const paid = await find(T.gm, 'Coolroom compressor');
  assert.equal(paid.status, 'Disbursed'); assert.equal(paid.disbursement.amountUSD, 280); assert.equal(paid.disbursement.byRole, 'Treasurer');
  assert.equal((await pay(T.fm, f.id, payDoc)).status, 409, 'it is paid out once');

  // Acquittal: spent + returned must equal the 280 paid out
  assert.equal((await acq(T.accountant, f.id, { spentUSD: 280, returnedUSD: 0, receipts: 'R1' })).status, 403, 'only the Treasurer or Finance Manager');
  assert.equal((await acq(T.fm, f.id, { spentUSD: 250, returnedUSD: 10, receipts: 'R1' })).status, 400, 'it must add up');
  assert.equal((await acq(T.fm, f.id, { spentUSD: 270, returnedUSD: 10, receipts: '' })).status, 400, 'spending needs receipts');
  assert.equal((await acq(T.fm, f.id, { spentUSD: 270, returnedUSD: 10, receipts: 'Invoice 771 Cold Parts; slip 5' })).status, 200);
  const closed = await find(T.gm, 'Coolroom compressor');
  assert.equal(closed.status, 'Acquitted'); assert.equal(closed.acquittal.spentUSD, 270); assert.equal(closed.acquittal.returnedUSD, 10); assert.equal(closed.acquittal.byRole, 'Finance Manager');
  assert.equal((await acq(T.fm, f.id, { spentUSD: 270, returnedUSD: 10, receipts: 'x' })).status, 409, 'acquitted once');

  // A requester who is also a Treasurer cannot pay their own
  const own = (await api('POST', '/requisitions', DOC('Treasurer stationery'), T.treasurer)); assert.equal(own.status, 200);
  const ownDoc = await find(T.treasurer, 'Treasurer stationery');
  await approveAll(ownDoc.id);
  assert.equal((await pay(T.treasurer, ownDoc.id, { ...payDoc, amountUSD: 100 })).status, 403, 'not your own');
  assert.equal((await pay(T.fm, ownDoc.id, { ...payDoc, amountUSD: 100 })).status, 200, 'another person can');

  // The second approval can be given by the Finance Manager; they then cannot pay out what they approved
  const fmReq = await mk('Linen trolleys');
  assert.equal((await decide(T.fm, fmReq.id, { decision: 'approve' })).status, 403, 'not at the first step');
  await decide(T.gm, fmReq.id, { decision: 'approve' });
  assert.equal((await decide(T.fm, fmReq.id, { decision: 'approve', note: 'Within budget' })).status, 200, 'the Finance Manager gives the second approval');
  assert.equal((await find(T.gm, 'Linen trolleys')).steps.find(x => x.stage === 'finance' && x.decision === 'Approved').byRole, 'Finance Manager');
  await decide(T.accountant, fmReq.id, { decision: 'approve' });
  assert.equal((await pay(T.fm, fmReq.id, { ...payDoc, amountUSD: 100 })).status, 403, 'a Finance Manager cannot pay out what they approved');
  assert.equal((await pay(T.treasurer, fmReq.id, { ...payDoc, amountUSD: 100 })).status, 200, 'the Treasurer can');

  // On screen: the Treasurer pays out an approved requisition
  const g = await mk('Tent pegs'); await approveAll(g.id);
  await login(page, emails.treasurer, c.STAFF_PASSWORD);
  await tab(page, 'Requisitions');
  const gCard = page.getByRole('listitem', { name: `Requisition ${g.number}` });
  await gCard.getByRole('button').first().click();
  const panel = page.getByRole('group', { name: `Disburse ${g.number}` });
  await panel.getByLabel('Reference').fill('');
  await panel.getByRole('button', { name: 'Record disbursement' }).click();
  await panel.getByRole('alert').waitFor();
  assert.match(await panel.getByRole('alert').innerText(), /reference/i, 'a transfer needs a reference');
  await panel.getByLabel('Reference').fill('TRF-2002');
  await panel.getByRole('button', { name: 'Record disbursement' }).click();
  await page.getByText(`${g.number} paid out.`).waitFor();
  await logout(page);
  assert.equal((await find(T.gm, 'Tent pegs')).status, 'Disbursed');
  // ... and the Finance Manager acquits it on screen
  await login(page, emails.fm, c.STAFF_PASSWORD);
  await tab(page, 'Requisitions');
  const gCard2 = page.getByRole('listitem', { name: `Requisition ${g.number}` });
  await gCard2.getByRole('button').first().click();
  const aPanel = page.getByRole('group', { name: `Acquit ${g.number}` });
  await aPanel.getByLabel('Amount spent (USD)').fill('90');
  await aPanel.getByLabel('Amount returned (USD)').fill('10');
  await aPanel.getByLabel('Receipts or invoices').fill('Receipt 5521');
  await aPanel.getByRole('button', { name: 'Record acquittal' }).click();
  await page.getByText(`${g.number} acquitted.`).waitFor();
  await logout(page);
  assert.equal((await find(T.gm, 'Tent pegs')).status, 'Acquitted');

  // The Requisitions section of the manager dashboard
  await login(page, emails.gm, c.STAFF_PASSWORD);
  const section = page.getByRole('region', { name: 'Requisitions' });
  await section.waitFor();
  for (const id of ['needs-me', 'in-approval', 'to-disburse', 'to-acquit', 'acquitted']) await section.getByTestId(`requisitions-${id}`).waitFor();
  const all = await list(T.gm);
  const count = st => all.filter(r => r.status === st).length;
  assert.match(await section.getByTestId('requisitions-acquitted').innerText(), new RegExp(`\\n${count('Acquitted')}\\n`));
  assert.match(await section.getByTestId('requisitions-to-disburse').innerText(), new RegExp(`\\n${count('Approved')}\\n`));
  assert.ok(await section.getByRole('list', { name: 'Latest requisitions' }).getByRole('listitem').count() >= 1, 'the latest requisitions are listed');
  await section.getByTestId('requisitions-acquitted').click();
  await page.getByRole('heading', { name: 'Requisitions' }).first().waitFor();
  await logout(page);
  // A cashier has no such section
  await login(page, emails.cashier, c.STAFF_PASSWORD);
  assert.equal(await page.getByRole('region', { name: 'Requisitions' }).count(), 0, 'ordinary staff do not see it');
  await logout(page);

  const audited = (await api('GET', '/state?since=', null, admin)).json.collections.audits.map(x => x.action);
  for (const act of ['Edit Requisition', 'Disburse Requisition', 'Acquit Requisition']) assert.ok(audited.includes(act), `audit: ${act}`);
  assert.deepEqual(errors, [], 'no page errors');
});
