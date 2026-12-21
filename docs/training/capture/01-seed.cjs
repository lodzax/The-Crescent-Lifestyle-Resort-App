// Step 01: seeds the throwaway server through its API with staff accounts, a staff roster and stock counts,
// and writes the staff password to the credentials file. All names, emails and phone numbers are made up.
const fs = require('fs');
const crypto = require('crypto');
const BASE = (process.env.CAPTURE_BASE || 'http://127.0.0.1:8099') + '/api';
const CREDS = process.env.CAPTURE_CREDS;
if (!CREDS) { console.error('CAPTURE_CREDS is not set: run the steps through capture.sh'); process.exit(1); }

const env = Object.fromEntries(fs.readFileSync(CREDS, 'utf8').trim().split('\n').map(l => l.split(/=(.*)/s).slice(0, 2)));
if (!env.STAFF_PASSWORD) {
  env.STAFF_PASSWORD = 'Staff-' + crypto.randomBytes(5).toString('hex');
  fs.appendFileSync(CREDS, `STAFF_PASSWORD=${env.STAFF_PASSWORD}\n`, { mode: 0o600 });
}

async function call(method, path, body, token) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${json.error || ''}`);
  return json;
}

const id = (p) => `${p}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

(async () => {
  const { token } = await call('POST', '/login', { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD });

  // Staff accounts, one per role plus a gate cashier (the café Cashier is created on screen for the tutorial)
  const people = [
    ['Neo Dube', 'neo.dube@crescent.example', 'General Manager', []],
    ['Thandi Moyo', 'thandi.moyo@crescent.example', 'Receptionist', ['Suite Room Rate', 'Dining Room']],
    ['Lerato Banda', 'lerato.banda@crescent.example', 'Finance', []],
    ['Tumelo Phiri', 'tumelo.phiri@crescent.example', 'Chef/Kitchen', []],
    ['Mpho Ndlovu', 'mpho.ndlovu@crescent.example', 'Butcher/Cafe', []],
    ['Boitumelo Kgosi', 'boitumelo.kgosi@crescent.example', 'Butler/Events', []],
    ['Kabelo Mokoena', 'kabelo.mokoena@crescent.example', 'Cashier', ['Entrance Gate']],
  ];
  for (const [name, email, role, posTerminals] of people) {
    try {
      await call('POST', '/users', { name, email, role, password: env.STAFF_PASSWORD, posTerminals }, token);
      console.log('  user', name);
    } catch (e) { console.log('user skipped:', e.message); }
  }

  const state = await call('GET', '/state?since=', null, token);

  // Staff roster for today and tomorrow (only once)
  if (!state.collections.staff.length) {
    // Departments must match the roster form's options: the POS and bookings pick staff by them
    const shifts = [
      ['Thandi Moyo', 'Receptionist', 'Reception', 'Morning (06:00 - 14:00)', '+267 71 000 101', 0],
      ['Kagiso Sithole', 'Cashier', 'Cafe & Lounge', 'Morning (06:00 - 14:00)', '+267 71 000 102', 0],
      ['Tumelo Phiri', 'Head Chef', 'Kitchen & Restaurant', 'Afternoon (14:00 - 22:00)', '+267 71 000 103', 0],
      ['Mpho Ndlovu', 'Butcher', 'The Crescent Butchery', 'Morning (06:00 - 14:00)', '+267 71 000 104', 0],
      ['Boitumelo Kgosi', 'Butler', 'Events & Weddings', 'Afternoon (14:00 - 22:00)', '+267 71 000 105', 0],
      // The gate clerk list on the Entrance Gate draws on Reception, Kitchen, Cafe and Butchery staff
      ['Kabelo Mokoena', 'Gate Attendant', 'Reception', 'Morning (06:00 - 14:00)', '+267 71 000 107', 0],
    ];
    const ops = shifts.map(([staffName, role, department, shiftType, phoneNumber, offset]) => {
      const sid = id('STF');
      return { type: 'insert', collection: 'staff', id: sid, data: {
        id: sid, staffName, role, department, shiftDate: day(offset), shiftType, phoneNumber,
        hourlyRateUSD: 6.5, hoursLogged: 0, syncStatus: 'Synced',
      } };
    });
    await call('POST', '/changes', { batchId: id('BT'), ops }, token);
    console.log('  roster rows', ops.length);
  }

  // Stock counts: most items comfortably stocked, three left low so the alerts have something to show
  const low = new Set(['Wagyu Ribeye Steak A5 (Direct Import)', 'Fresh Organic Oat Milk (Barista Edition)', 'Truffle Oil Extra Virgin (White)']);
  const ops = [];
  for (const item of state.collections.inventory) {
    if (item.stock > 0) continue;
    const stock = low.has(item.name) ? Math.max(1, Math.floor(item.minStockLevel / 3)) : Math.round(item.minStockLevel * 3);
    ops.push({ type: 'update', collection: 'inventory', id: item.id, before: item,
      data: { ...item, stock, lastUpdated: new Date().toISOString() }, version: state.versions[`inventory/${item.id}`] });
  }
  if (ops.length) {
    await call('POST', '/changes', { batchId: id('BT'), ops }, token);
    console.log('  stock counts', ops.length);
  }
  console.log('01 seed done');
})().catch(e => { console.error('01 seed FAILED:', e.message); process.exit(1); });
