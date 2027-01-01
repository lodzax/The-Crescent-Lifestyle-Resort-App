// The Crescent Lifestyle client agent.
// Runs on each client computer and listens on 127.0.0.1 only. The shortcut opens the app through it:
//   online   it passes every request to the server and keeps a copy of the app and of the data on disk;
//   offline  it carries on from that copy: people who signed in here before can sign in again, sales and till
//            closing are saved in an outbox on disk, and the app shows what the server last told it;
//   back     it sends the outbox to the server in order, then goes back to passing requests through.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { IDLE_TIMEOUT_MS } from '../src/auth';
import { DEFAULT_COMPANY } from '../src/company';
import { currencyRates } from '../src/data';
import { canAccess } from '../src/permissions';
import { closingCurrencies } from '../src/currencies';
import { buildZReport } from '../src/zReport';
import { POSOrder, PosSession } from '../src/types';

interface Config { server: string; port: number; dataDir?: string; offlineDays?: number }
type Mode = 'online' | 'offline' | 'syncing';
interface Op { type: 'insert' | 'update' | 'delete'; collection: string; id: string; data?: any; before?: any; version?: number }
interface Entry { batchId: string; userId: string; at: string; kind: 'changes' | 'closeSession'; ops?: Op[]; sessionId?: string; body?: any }
interface Snapshot { rev: string; me: string; users: any[]; resetRequests: any[]; collections: Record<string, any[]>; versions: Record<string, number>; localRev?: number }
interface KnownUser { userId: string; name: string; role: string; status: string; posTerminals: string[]; salt: string; hash: string; lastOnlineAt: number }

const VERSION = process.env.CRESCENT_CLIENT_VERSION || 'dev';
const NEWEST_FIRST = ['bookings', 'inventory', 'orders', 'staff', 'invoices', 'notifications', 'audits', 'goodsReceived', 'quotations', 'expenses', 'requisitions', 'stockIssues', 'suppliers', 'customerAccounts', 'accountPayments', 'stockCounts'];
const DOWN = [502, 503, 504, 530]; // what a proxy or tunnel in front of a stopped server answers
const LOCK_MS = 30_000;

// ---- Settings and files ----
const args = process.argv.slice(2);
const configPath = path.resolve(args[args.indexOf('--config') + 1] || process.env.CRESCENT_CLIENT_CONFIG || 'agent.json');
const config: Config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const SERVER = config.server.replace(/\/+$/, '');
const PORT = config.port || 8787;
const OFFLINE_MS = (config.offlineDays || 7) * 86_400_000;
const DATA = path.resolve(config.dataDir || (process.platform === 'win32'
  ? path.join(process.env.LOCALAPPDATA || os.homedir(), 'Crescent Lifestyle Client')
  : path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'crescent-client', 'data')));
fs.mkdirSync(path.join(DATA, 'app'), { recursive: true, mode: 0o700 });

const file = (name: string) => path.join(DATA, name);
function readJson<T>(name: string, fallback: T): T {
  try { return JSON.parse(fs.readFileSync(file(name), 'utf8')) as T; } catch { return fallback; }
}
function writeJson(name: string, value: unknown) {
  const tmp = file(`${name}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(tmp, file(name));
}
const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex');
const scrypt = (password: string, salt: string) => crypto.scryptSync(password, salt, 64).toString('hex');
const log = (msg: string) => console.log(`${new Date().toISOString()} ${msg}`);

let device = readJson<{ id: string; secret: string } | null>('device.json', null);
let knownUsers = readJson<Record<string, KnownUser>>('users.json', {}); // by email
let tokens = readJson<Record<string, { userId: string; lastActive: number }>>('tokens.json', {}); // by token hash
let outbox = readJson<Entry[]>('outbox.json', []);
let rejected = readJson<{ entry: Entry; notes: string[]; at: string }[]>('rejected.json', []);
let notices = readJson<{ at: string; batchId: string; notes: string[] }[]>('notices.json', []);
let lastSync = readJson<string>('lastsync.json', '');
const snapshots = new Map<string, Snapshot>();
const pendingLogins = new Map<string, { email: string; salt: string; hash: string }>();
const failures = new Map<string, { count: number; until: number }>();

const saveOutbox = () => writeJson('outbox.json', outbox);
const saveTokens = () => writeJson('tokens.json', tokens);
const snapshotOf = (userId: string): Snapshot | null => {
  if (!snapshots.has(userId)) {
    const s = readJson<Snapshot | null>(`snapshot-${userId.replace(/[^\w-]/g, '_')}.json`, null);
    if (s) snapshots.set(userId, s);
  }
  return snapshots.get(userId) || null;
};
const saveSnapshot = (userId: string, s: Snapshot) => { snapshots.set(userId, s); writeJson(`snapshot-${userId.replace(/[^\w-]/g, '_')}.json`, s); };
const allSnapshotUsers = () => [...new Set(Object.values(knownUsers).map(u => u.userId))];

// ---- Connection state ----
let mode: Mode = outbox.length ? 'offline' : 'online';
let offlineSince = outbox.length ? new Date().toISOString() : '';
let probing = false;

function goOffline(why: string) {
  if (mode === 'online') { mode = 'offline'; offlineSince = new Date().toISOString(); log(`Server not reachable (${why}); working offline.`); }
  startProbe();
}

async function serverFetch(pathAndQuery: string, init: { method?: string; headers?: Record<string, string>; body?: Buffer | string } = {}, timeoutMs = 8000) {
  try {
    const res = await fetch(`${SERVER}${pathAndQuery}`, { ...init, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
    if (DOWN.includes(res.status)) throw new Error(`HTTP ${res.status}`);
    return res;
  } catch (e) { throw new Error(`down: ${(e as Error).message}`); }
}

function startProbe() {
  if (probing) return;
  probing = true;
  const tick = async () => {
    try {
      const res = await serverFetch('/api/health', {}, 4000);
      if (res.ok) { probing = false; void syncOutbox(); return; }
    } catch { /* still down */ }
    setTimeout(tick, 5000);
  };
  setTimeout(tick, 2000);
}

// ---- Sending the outbox ----
let syncing = false;
async function syncOutbox() {
  if (syncing) return;
  syncing = true; mode = 'syncing';
  try {
    while (outbox.length) {
      if (!device) { log('No device secret; sales stay in the outbox until someone signs in while connected.'); mode = 'offline'; probing = false; startProbe(); return; }
      const userId = outbox[0].userId;
      const run: Entry[] = [];
      for (const e of outbox) { if (e.userId !== userId || run.length >= 50) break; run.push(e); }
      let res: Response;
      try {
        res = await serverFetch('/api/offline/sync', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-device-id': device.id, 'x-device-secret': device.secret },
          body: JSON.stringify({ userId, entries: run }),
        }, 60_000);
      } catch (e) { mode = 'offline'; probing = false; startProbe(); return; }
      if (res.status === 401) {
        log('The server no longer knows this computer. Sign in while connected to enrol it again.');
        device = null; try { fs.rmSync(file('device.json')); } catch { /* none */ }
        mode = 'offline'; return;
      }
      if (res.status >= 500) { mode = 'offline'; probing = false; startProbe(); return; }
      const body = await res.json().catch(() => null) as { results?: { batchId: string; status: string; notes: string[] }[]; error?: string } | null;
      if (!res.ok || !body?.results) {
        // The whole request was refused (for example the person no longer exists): keep the sales aside, never lose them
        for (const e of run) rejected.push({ entry: e, notes: [body?.error || `The server answered ${res.status}.`], at: new Date().toISOString() });
        outbox = outbox.filter(e => !run.includes(e));
      } else {
        for (const r of body.results) {
          const entry = run.find(e => e.batchId === r.batchId);
          if (r.status === 'rejected' && entry) rejected.push({ entry, notes: r.notes, at: new Date().toISOString() });
          else if (r.notes.length) notices.push({ at: new Date().toISOString(), batchId: r.batchId, notes: r.notes });
        }
        const done = new Set(body.results.map(r => r.batchId));
        outbox = outbox.filter(e => !done.has(e.batchId));
      }
      saveOutbox(); writeJson('rejected.json', rejected); writeJson('notices.json', notices.slice(-50));
    }
    lastSync = new Date().toISOString(); writeJson('lastsync.json', lastSync);
    snapshots.clear(); // the next screen load fetches the server's own, now complete, data
    mode = 'online'; offlineSince = '';
    log('Offline changes sent to the server.');
  } finally {
    syncing = false;
    if (mode === 'syncing') mode = 'offline';
  }
}

// ---- Who is calling ----
function tokenUser(req: http.IncomingMessage): { userId: string; hash: string } | null {
  const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
  if (!token) return null;
  const hash = sha256(token);
  const t = tokens[hash];
  if (!t) return null;
  const now = Date.now();
  if (now - t.lastActive > IDLE_TIMEOUT_MS + 60_000) { delete tokens[hash]; saveTokens(); return null; }
  const idle = Math.max(0, Number(req.headers['x-idle-ms']) || 0);
  t.lastActive = Math.max(t.lastActive, now - idle);
  return { userId: t.userId, hash };
}
const profileOf = (userId: string) => Object.values(knownUsers).find(u => u.userId === userId);

// ---- Offline changes ----
const refusal = (what: string) => ({ status: 403, body: { error: `${what} needs a connection to the server.` } });

function checkOfflineOps(userId: string, ops: Op[], snap: Snapshot): { status: number; body: { error: string } } | null {
  const profile = profileOf(userId);
  for (const op of ops) {
    if (op.collection === 'orders' && op.type === 'insert') {
      const o = op.data as POSOrder;
      if (!profile || !canAccess(profile.role as any, 'pos')) return { status: 403, body: { error: 'Your role cannot use the Point of Sale.' } };
      if (o.customerAccountId) return refusal('Charging a customer account');
      if (o.staffDiscount) return refusal('A staff discount, which needs a manager\'s approval');
      if (o.guestBookingId || (o.paymentMethod && ['Room Charge', 'Charge to Room'].includes(o.paymentMethod))) return refusal('Charging a meal to a guest\'s room');
      const session = (snap.collections.posSessions || []).find(s => s.id === o.sessionId) as PosSession | undefined;
      if (!session || session.status !== 'Open' || session.terminal !== o.terminal) {
        return { status: 409, body: { error: `Open a POS session on ${o.terminal} before selling. The sale was not recorded.` } };
      }
    } else if (op.collection === 'inventory' && op.type === 'update') {
      const b = op.before, d = op.data;
      const stockOnly = b && d && Object.keys({ ...b, ...d }).every(k => k === 'stock' || k === 'lastUpdated' || JSON.stringify(b[k]) === JSON.stringify(d[k]));
      if (!stockOnly || d.stock > b.stock) return refusal('Changing stock');
    } else if ((op.collection === 'audits' || op.collection === 'notifications') && op.type === 'insert') {
      // allowed
    } else if (op.collection === 'stockIssues') {
      return refusal('Issuing stock');
    } else if (op.collection === 'stockCounts') {
      return refusal('Recording a stock count');
    } else if (op.collection === 'requisitions') {
      return refusal('A requisition');
    } else if (op.collection === 'suppliers') {
      return refusal('Changing the supplier register');
    } else if (op.collection === 'expenses') {
      return refusal('Capturing or changing an expense');
    } else if (op.collection === 'customerAccounts' || op.collection === 'accountPayments') {
      return refusal('Changing customer accounts');
    } else if (op.collection === 'invoices' || op.collection === 'bookings') {
      return refusal(op.collection === 'bookings' ? 'Taking payment for a stay' : 'Charging a guest\'s room');
    } else {
      return refusal('This change');
    }
  }
  return null;
}

function applyToSnapshots(ops: Op[]) {
  for (const userId of allSnapshotUsers()) {
    const snap = snapshotOf(userId);
    if (!snap) continue;
    for (const op of ops) {
      const list = snap.collections[op.collection] || (snap.collections[op.collection] = []);
      const at = list.findIndex(d => d.id === op.id);
      if (op.type === 'insert' && at < 0) { if (NEWEST_FIRST.includes(op.collection)) list.unshift(op.data); else list.push(op.data); }
      else if (op.type === 'update' && at >= 0) list[at] = op.data;
      else if (op.type === 'delete' && at >= 0) list.splice(at, 1);
      const key = `${op.collection}/${op.id}`;
      snap.versions[key] = (snap.versions[key] || 0) + 1;
    }
    snap.localRev = (snap.localRev || 0) + 1;
    saveSnapshot(userId, snap);
  }
}

function offlineClose(userId: string, sessionId: string, body: any): { status: number; body: unknown } {
  const profile = profileOf(userId);
  const snap = snapshotOf(userId);
  if (!profile || !snap) return { status: 401, body: { error: 'Please sign in.' } };
  const session = (snap.collections.posSessions || []).find(s => s.id === sessionId) as PosSession | undefined;
  if (!session) return { status: 404, body: { error: 'That session no longer exists.' } };
  if (session.status !== 'Open') return { status: 409, body: { error: 'This session is already closed.' } };
  if (session.openedById !== userId && !canAccess(profile.role as any, 'sales')) return { status: 403, body: { error: `Only ${session.openedBy} or a manager can close this session.` } };
  const counted: Record<string, number> = {};
  const till = closingCurrencies({ ...DEFAULT_COMPANY, ...((snap.collections.settings || []).find(s => s.id === 'company') || {}) }, session, snap.collections.orders as POSOrder[]);
  for (const cur of till) {
    const v = body?.counted?.[cur];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return { status: 400, body: { error: 'Enter your cash count for every currency (0 if none) before closing.' } };
    counted[cur] = v;
  }
  const settings = { ...DEFAULT_COMPANY, ...((snap.collections.settings || []).find(s => s.id === 'company') || {}) };
  const rates = Object.fromEntries(currencyRates(settings).map(r => [r.code, r.rate]));
  const report = buildZReport(session, snap.collections.orders as POSOrder[], {
    zNumber: 'Z-pending', closedAt: new Date().toISOString(), closedBy: profile.name,
    notes: String(body?.notes || '').trim().slice(0, 500), counted, rates,
  });
  entryFor(userId, { kind: 'closeSession', sessionId, body: { counted, notes: body?.notes || '' } });
  for (const u of allSnapshotUsers()) {
    const s = snapshotOf(u);
    if (!s) continue;
    const list = s.collections.posSessions;
    const at = list.findIndex(x => x.id === sessionId);
    if (at >= 0) { list[at] = { ...session, status: 'Closed', report }; s.localRev = (s.localRev || 0) + 1; saveSnapshot(u, s); }
  }
  return { status: 200, body: { ok: true } };
}

function entryFor(userId: string, part: Pick<Entry, 'kind' | 'ops' | 'sessionId' | 'body'> & { batchId?: string }) {
  outbox.push({ batchId: part.batchId || `BT-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`, userId, at: new Date().toISOString(), ...part } as Entry);
  saveOutbox();
}

// ---- Requests ----
const readBody = (req: http.IncomingMessage) => new Promise<Buffer>((resolve, reject) => {
  const chunks: Buffer[] = []; let size = 0;
  req.on('data', c => { size += c.length; if (size > 6_000_000) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => resolve(Buffer.concat(chunks)));
  req.on('error', reject);
});

function send(res: http.ServerResponse, status: number, body: unknown, extra: Record<string, string> = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { 'content-type': typeof body === 'string' ? 'text/html; charset=utf-8' : 'application/json', 'cache-control': 'no-store', 'x-crescent-mode': mode, 'x-crescent-queued': String(outbox.length), ...extra });
  res.end(text);
}

const statusBody = () => ({
  mode, version: VERSION, server: SERVER, queued: outbox.length,
  queuedSales: outbox.reduce((n, e) => n + (e.ops || []).filter(o => o.collection === 'orders' && o.type === 'insert').length, 0),
  offlineSince, lastSync, enrolled: !!device, notices: notices.slice(-10), rejected: rejected.length,
});

async function handleApi(req: http.IncomingMessage, res: http.ServerResponse, url: URL) {
  const raw = req.method === 'GET' || req.method === 'HEAD' ? Buffer.alloc(0) : await readBody(req);
  const pathName = url.pathname;
  let json: any = null;
  if (raw.length) { try { json = JSON.parse(raw.toString('utf8')); } catch { /* not JSON */ } }

  if (mode === 'online') {
    try {
      const headers: Record<string, string> = {};
      for (const h of ['authorization', 'content-type', 'x-idle-ms']) if (req.headers[h]) headers[h] = String(req.headers[h]);
      const upstream = await serverFetch(url.pathname + url.search, { method: req.method, headers, body: raw.length ? raw : undefined }, pathName === '/api/changes' ? 30_000 : 12_000);
      const text = await upstream.text();
      afterOnline(req, pathName, json, upstream.status, text);
      res.writeHead(upstream.status, { 'content-type': upstream.headers.get('content-type') || 'application/json', 'cache-control': 'no-store', 'x-crescent-mode': mode, 'x-crescent-queued': String(outbox.length) });
      res.end(text);
      return;
    } catch (e) { goOffline((e as Error).message); }
  }
  const r = offlineApi(req, req.method || 'GET', pathName, url, json);
  send(res, r.status, r.body);
}

// What the agent learns from a request the server answered
function afterOnline(req: http.IncomingMessage, pathName: string, json: any, status: number, text: string) {
  const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
  let body: any = null;
  try { body = JSON.parse(text); } catch { /* not JSON */ }

  if (pathName === '/api/login' && status === 200 && body?.token && json?.email && json?.password) {
    const salt = crypto.randomBytes(16).toString('hex');
    pendingLogins.set(sha256(body.token), { email: String(json.email).trim().toLowerCase(), salt, hash: scrypt(String(json.password), salt) });
    if (pendingLogins.size > 50) pendingLogins.delete(pendingLogins.keys().next().value as string);
    void enrol(body.token);
    return;
  }
  if (pathName === '/api/state' && status === 200 && body?.collections && token) {
    const me = body.me as string;
    const hash = sha256(token);
    tokens[hash] = { userId: me, lastActive: Date.now() };
    const self = (body.users as any[]).find(u => u.id === me);
    const pending = pendingLogins.get(hash);
    if (self) {
      const existing = Object.entries(knownUsers).find(([, u]) => u.userId === me);
      if (pending) {
        for (const [email, u] of Object.entries(knownUsers)) if (u.userId === me && email !== pending.email) delete knownUsers[email];
        knownUsers[pending.email] = { userId: me, name: self.name, role: self.role, status: self.status, posTerminals: self.posTerminals || [], salt: pending.salt, hash: pending.hash, lastOnlineAt: Date.now() };
        pendingLogins.delete(hash);
      } else if (existing) {
        knownUsers[existing[0]] = { ...existing[1], name: self.name, role: self.role, status: self.status, posTerminals: self.posTerminals || [], lastOnlineAt: Date.now() };
      }
      writeJson('users.json', knownUsers);
    }
    saveTokens();
    saveSnapshot(me, body as Snapshot);
    return;
  }
  if (token && status === 200 && tokens[sha256(token)]) {
    const t = tokens[sha256(token)];
    t.lastActive = Math.max(t.lastActive, Date.now() - Math.max(0, Number(req.headers['x-idle-ms']) || 0));
  }
  if (pathName === '/api/logout' && token) { delete tokens[sha256(token)]; saveTokens(); }
}

// Enrol this computer once, so the server accepts the sales it sends later
async function enrol(token: string) {
  if (device) return;
  try {
    const res = await serverFetch('/api/devices', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: os.hostname() }) });
    const body = await res.json().catch(() => null) as { id?: string; secret?: string } | null;
    if (res.ok && body?.id && body?.secret) { device = { id: body.id, secret: body.secret }; writeJson('device.json', device); log(`Enrolled as ${os.hostname()}.`); }
  } catch { /* tried again at the next sign-in */ }
}

function offlineApi(req: http.IncomingMessage, method: string, pathName: string, url: URL, json: any): { status: number; body: unknown } {
  const down = { status: 503, body: { error: 'Cannot reach the server. Check the network connection.' } };

  if (pathName === '/api/login' && method === 'POST') {
    const email = String(json?.email || '').trim().toLowerCase();
    const f = failures.get(email) || { count: 0, until: 0 };
    if (f.until > Date.now()) return { status: 429, body: { error: `Too many failed attempts. Try again in ${Math.ceil((f.until - Date.now()) / 1000)}s.` } };
    const u = knownUsers[email];
    const fresh = u && Date.now() - u.lastOnlineAt < OFFLINE_MS;
    const ok = u && fresh && crypto.timingSafeEqual(Buffer.from(scrypt(String(json?.password || ''), u.salt)), Buffer.from(u.hash));
    if (!ok) {
      if (u && !fresh) return { status: 400, body: { error: `You have not signed in with the server for over ${config.offlineDays || 7} days. Connect to the server to sign in.` } };
      f.count += 1; if (f.count >= 5) { f.count = 0; f.until = Date.now() + LOCK_MS; }
      failures.set(email, f);
      return { status: 400, body: { error: u ? 'Invalid email or password.' : 'The server cannot be reached, and you have not signed in on this computer before. Connect to the server to sign in.' } };
    }
    if (u.status !== 'Active') return { status: 400, body: { error: 'This account is suspended. Contact an administrator.' } };
    if (!snapshotOf(u.userId)) return { status: 503, body: { error: 'No saved data for you on this computer. Connect to the server once.' } };
    failures.delete(email);
    const token = `off${crypto.randomBytes(32).toString('hex')}`;
    tokens[sha256(token)] = { userId: u.userId, lastActive: Date.now() };
    saveTokens();
    return { status: 200, body: { token } };
  }
  if (pathName === '/api/logout' && method === 'POST') {
    const t = String(req.headers.authorization || '').replace(/^Bearer /, '');
    if (t) { delete tokens[sha256(t)]; saveTokens(); }
    return { status: 200, body: { ok: true } };
  }

  const who = tokenUser(req);
  if (!who) return { status: 401, body: { error: 'Your session has ended. Please sign in again.' } };
  const snap = snapshotOf(who.userId);
  if (!snap) return { status: 401, body: { error: 'Please sign in.' } };

  if (pathName === '/api/state' && method === 'GET') {
    const rev = `${snap.rev}~${snap.localRev || 0}`;
    if (url.searchParams.get('since') === rev) return { status: 200, body: { rev } };
    return { status: 200, body: { ...snap, rev } };
  }

  if (pathName === '/api/changes' && method === 'POST') {
    const { batchId, ops } = json || {};
    if (typeof batchId !== 'string' || batchId.length > 64 || !Array.isArray(ops) || ops.length > 500) return { status: 400, body: { error: 'Invalid request' } };
    if (outbox.some(e => e.batchId === batchId)) return { status: 200, body: { versions: {} } }; // a retry
    const refused = checkOfflineOps(who.userId, ops, snap);
    if (refused) return refused;
    entryFor(who.userId, { kind: 'changes', ops, batchId });
    applyToSnapshots(ops);
    const versions: Record<string, number> = {};
    for (const op of ops) versions[`${op.collection}/${op.id}`] = snap.versions[`${op.collection}/${op.id}`];
    return { status: 200, body: { versions } };
  }

  const close = /^\/api\/pos-sessions\/([^/]+)\/close$/.exec(pathName);
  if (close && method === 'POST') return offlineClose(who.userId, decodeURIComponent(close[1]), json);
  if (pathName === '/api/pos-sessions' && method === 'POST') return refusal('Opening a till');
  if (/^\/api\/sales\//.test(pathName)) return refusal('Voiding or returning a sale');
  if (/^\/api\/requisitions/.test(pathName)) return refusal('A requisition');
  return down;
}

// ---- The app itself: kept from the server so it is the same version, and used when the server is away ----
const mime: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.map': 'application/json' };
const cachePath = (pathName: string) => path.join(DATA, 'app', pathName === '/' ? 'index.html' : encodeURIComponent(pathName.slice(1)));

async function handleStatic(req: http.IncomingMessage, res: http.ServerResponse, url: URL) {
  const pathName = url.pathname;
  if (mode === 'online') {
    try {
      const upstream = await serverFetch(pathName, {}, 10_000);
      const buf = Buffer.from(await upstream.arrayBuffer());
      const type = upstream.headers.get('content-type') || mime[path.extname(pathName)] || 'application/octet-stream';
      if (upstream.status === 200) {
        // Pages that are not files (for example /sales) are the same index.html the server sends for every address
        const target = path.extname(pathName) || pathName === '/' ? cachePath(pathName) : cachePath('/');
        if (buf.length < 30_000_000) { try { fs.writeFileSync(target, buf, { mode: 0o600 }); } catch { /* cache is optional */ } }
      }
      res.writeHead(upstream.status, { 'content-type': type, 'cache-control': 'no-cache' });
      res.end(buf);
      return;
    } catch (e) { goOffline((e as Error).message); }
  }
  const wanted = path.extname(pathName) ? cachePath(pathName) : cachePath('/');
  try {
    const buf = fs.readFileSync(wanted);
    res.writeHead(200, { 'content-type': mime[path.extname(wanted === cachePath('/') ? 'index.html' : pathName)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(buf);
  } catch {
    send(res, 503, '<!doctype html><meta charset="utf-8"><title>The Crescent Lifestyle</title><body style="font-family:sans-serif;max-width:32rem;margin:4rem auto"><h2>The server cannot be reached</h2><p>This computer has not opened the app while connected yet, so there is nothing saved to show. Connect to the server and reload this page once.</p></body>');
  }
}

const server = http.createServer((req, res) => {
  // Only this computer's own address: stops a web page elsewhere from reaching the agent by rebinding its DNS name
  const host = String(req.headers.host || '');
  if (host !== `127.0.0.1:${PORT}` && host !== `localhost:${PORT}`) { res.writeHead(403); res.end('Forbidden'); return; }
  const url = new URL(req.url || '/', `http://${host}`);
  (async () => {
    if (url.pathname === '/agent/status') return send(res, 200, statusBody());
    if (url.pathname === '/agent/sync' && req.method === 'POST') { if (mode === 'offline') startProbe(); return send(res, 202, statusBody()); }
    if (url.pathname.startsWith('/api/') || url.pathname === '/api') return handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    return handleStatic(req, res, url);
  })().catch(e => { log(`Error: ${(e as Error).stack || e}`); if (!res.headersSent) send(res, 500, { error: 'The client agent hit a problem.' }); else res.end(); });
});

server.listen(PORT, '127.0.0.1', () => {
  log(`Crescent client agent ${VERSION} on http://127.0.0.1:${PORT}, server ${SERVER}, data in ${DATA}`);
  if (outbox.length) { log(`${outbox.length} saved change(s) waiting to be sent.`); startProbe(); }
});
