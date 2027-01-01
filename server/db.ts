import crypto from 'node:crypto';
import mysql, { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { INITIAL_INVENTORY, INITIAL_POS_ITEMS } from '../src/data';
import { menuItemFor } from '../src/menuFromStock';

export interface DbConfig { host: string; port: number; user: string; password: string; database: string }

// Collections the app keeps. `newestFirst` mirrors how the UI orders each list.
export const COLLECTIONS = {
  bookings: { newestFirst: true },
  inventory: { newestFirst: true },
  posItems: { newestFirst: false },
  posDeleted: { newestFirst: false },
  orders: { newestFirst: true },
  staff: { newestFirst: true },
  invoices: { newestFirst: true },
  notifications: { newestFirst: true },
  audits: { newestFirst: true },
  settings: { newestFirst: false },
  goodsReceived: { newestFirst: true },
  quotations: { newestFirst: true },
  posSessions: { newestFirst: true },
  expenses: { newestFirst: true },
  stockIssues: { newestFirst: true },
  suppliers: { newestFirst: true },
  customerAccounts: { newestFirst: true },
  accountPayments: { newestFirst: true },
  stockCounts: { newestFirst: true },
  requisitions: { newestFirst: true },
} as const;
export type Collection = keyof typeof COLLECTIONS;

// Documents are stored as JSON text so MySQL and MariaDB behave identically
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS records (
     seq BIGINT NOT NULL AUTO_INCREMENT UNIQUE,
     collection VARCHAR(32) NOT NULL,
     id VARCHAR(64) NOT NULL,
     data LONGTEXT NOT NULL,
     version INT NOT NULL DEFAULT 1,
     updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
     PRIMARY KEY (collection, id)
   ) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin`,
  `CREATE TABLE IF NOT EXISTS users (
     id VARCHAR(64) PRIMARY KEY,
     name VARCHAR(120) NOT NULL,
     email VARCHAR(190) NOT NULL UNIQUE,
     role VARCHAR(40) NOT NULL,
     status VARCHAR(20) NOT NULL,
     last_login VARCHAR(40) NOT NULL DEFAULT 'Never',
     password_salt CHAR(32) NOT NULL,
     password_hash CHAR(128) NOT NULL,
     password_updated VARCHAR(40) NOT NULL
   ) CHARACTER SET utf8mb4`,
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash CHAR(64) PRIMARY KEY,
     user_id VARCHAR(64) NOT NULL,
     last_active BIGINT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS reset_requests (
     user_id VARCHAR(64) PRIMARY KEY,
     email VARCHAR(190) NOT NULL,
     requested_at VARCHAR(40) NOT NULL
   ) CHARACTER SET utf8mb4`,
  `CREATE TABLE IF NOT EXISTS applied_batches (
     batch_id VARCHAR(64) PRIMARY KEY,
     applied_at BIGINT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS meta (k VARCHAR(32) PRIMARY KEY, v BIGINT NOT NULL)`,
  // Secrets the server makes for itself, such as the key that signs requisition approvals. Included in backups so signatures stay valid after a restore.
  `CREATE TABLE IF NOT EXISTS app_secrets (k VARCHAR(32) PRIMARY KEY, v VARCHAR(128) NOT NULL)`,
  // A manager's approval of a staff discount at a till: single use, for one staff member, and short lived
  `CREATE TABLE IF NOT EXISTS discount_approvals (
     id VARCHAR(64) PRIMARY KEY,
     manager_id VARCHAR(64) NOT NULL,
     manager_name VARCHAR(120) NOT NULL,
     requested_by VARCHAR(64) NOT NULL,
     staff_id VARCHAR(64) NOT NULL,
     created_at BIGINT NOT NULL,
     used TINYINT NOT NULL DEFAULT 0
   ) CHARACTER SET utf8mb4`,
  // Client computers that may send sales made while the server could not be reached
  `CREATE TABLE IF NOT EXISTS devices (
     id VARCHAR(64) PRIMARY KEY,
     name VARCHAR(120) NOT NULL,
     secret_hash CHAR(64) NOT NULL,
     enrolled_by VARCHAR(120) NOT NULL,
     enrolled_at VARCHAR(40) NOT NULL,
     last_seen VARCHAR(40) NOT NULL DEFAULT 'Never'
   ) CHARACTER SET utf8mb4`,
];

// Columns added after the first release. CREATE TABLE IF NOT EXISTS leaves an installed table as it is,
// and MySQL has no ADD COLUMN IF NOT EXISTS, so each one is looked up before it is added.
const ADDED_COLUMNS = [
  // JSON list of POS terminal names; empty means none assigned
  { table: 'users', column: 'pos_terminals', definition: "VARCHAR(500) NOT NULL DEFAULT ''" },
];

async function addMissingColumns(pool: Pool) {
  for (const { table, column, definition } of ADDED_COLUMNS) {
    const [found] = await pool.query<RowDataPacket[]>(
      'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?', [table, column]);
    if (!found.length) await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

// A roster wing's name is stored on each shift as text
const RENAMED_WINGS: [string, string][] = [['Cafe & Lounge', 'Cafe Bar']];

async function renameWings(pool: Pool) {
  let changed = 0;
  for (const [from, to] of RENAMED_WINGS) {
    const [recs] = await pool.query<ResultSetHeader>(
      "UPDATE records SET data = REPLACE(data, ?, ?), version = version + 1 WHERE collection = 'staff' AND data LIKE ?",
      [`"department":"${from}"`, `"department":"${to}"`, `%"department":"${from}"%`]);
    changed += recs.affectedRows;
  }
  if (changed) await pool.query("UPDATE meta SET v = v + 1 WHERE k = 'rev'");
}

// Stock items for the Restaurant, Cafe and Butchery that have a selling price but were never put on a terminal's menu
// (before a menu entry was made with the stock item) are added once. Later removals from the menu are left alone.
async function menuForStockItems(pool: Pool) {
  const [[done]] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM meta WHERE k = 'menuFromStock'");
  const [[any]] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM records WHERE collection = 'inventory'");
  if (Number(done.n)) return;
  const markDone = () => pool.query("INSERT INTO meta (k, v) VALUES ('menuFromStock', 1) ON DUPLICATE KEY UPDATE v = v");
  if (!Number(any.n)) return void await markDone(); // a new database: its stock is seeded below
  const [stock] = await pool.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'inventory'");
  const [menuRows] = await pool.query<RowDataPacket[]>("SELECT id, data FROM records WHERE collection = 'posItems'");
  const menu: { id: string; stockId?: string }[] = menuRows.map(r => ({ id: r.id as string, stockId: JSON.parse(r.data).stockId as string | undefined }));
  let added = 0;
  for (const row of stock) {
    const entry = menuItemFor(JSON.parse(row.data), menu);
    if (!entry) continue;
    await pool.query("INSERT IGNORE INTO records (collection, id, data) VALUES ('posItems', ?, ?)", [entry.id, JSON.stringify(entry)]);
    menu.push(entry);
    added++;
  }
  await markDone();
  if (added) await pool.query("UPDATE meta SET v = v + 1 WHERE k = 'rev'");
}

// A terminal's name is stored on staff accounts, sessions and sales, so renaming one rewrites them.
// Audit history keeps the name as it was at the time. Safe to run on every start.
const RENAMED_TERMINALS: [string, string][] = [['Espresso Bar', 'Cafe Bar'], ['Dining Room', 'Restaurant'], ['The Butchery', 'Butchery'], ['Conferences', 'Conferencing']];

async function renameTerminals(pool: Pool) {
  let changed = 0;
  for (const [from, to] of RENAMED_TERMINALS) {
    const [users] = await pool.query<ResultSetHeader>('UPDATE users SET pos_terminals = REPLACE(pos_terminals, ?, ?) WHERE pos_terminals LIKE ?', [`"${from}"`, `"${to}"`, `%"${from}"%`]);
    const [recs] = await pool.query<ResultSetHeader>(
      "UPDATE records SET data = REPLACE(data, ?, ?), version = version + 1 WHERE collection IN ('orders', 'posSessions') AND data LIKE ?",
      [`"terminal":"${from}"`, `"terminal":"${to}"`, `%"terminal":"${from}"%`]);
    changed += users.affectedRows + recs.affectedRows;
  }
  if (changed) await pool.query("UPDATE meta SET v = v + 1 WHERE k = 'rev'"); // open screens reload
}

// MySQL 8 sends its public key to protect the password at sign-in, which mysql2 refuses to accept on an
// unencrypted connection unless told to. Allowed only when the database is on this same computer.
export const createPool = (db: DbConfig): Pool =>
  mysql.createPool({
    ...db, charset: 'utf8mb4', connectionLimit: 10, waitForConnections: true,
    allowPublicKeyRetrieval: ['127.0.0.1', 'localhost', '::1'].includes(db.host),
  });

// Every write transaction bumps the revision first. The row lock this takes makes writes run one at a time,
// so version and stock checks cannot race, and clients can tell cheaply whether anything changed.
export async function write<T>(pool: Pool, fn: (c: PoolConnection) => Promise<T>): Promise<T> {
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    await c.query("UPDATE meta SET v = v + 1 WHERE k = 'rev'");
    const result = await fn(c);
    await c.commit();
    return result;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;

export const hashPassword = (password: string, salt: string) => crypto.scryptSync(password, salt, 64).toString('hex');

export function passwordColumns(password: string) {
  const password_salt = crypto.randomBytes(16).toString('hex');
  return { password_salt, password_hash: hashPassword(password, password_salt), password_updated: new Date().toISOString() };
}

export const insertRecord = (c: PoolConnection | Pool, collection: Collection, doc: { id: string }) =>
  c.query('INSERT INTO records (collection, id, data) VALUES (?, ?, ?)', [collection, doc.id, JSON.stringify(doc)]);

// Creates tables, then loads the starting menu and stock list on a brand-new database (no bookings, guests or orders)
export async function initSchema(pool: Pool) {
  for (const sql of SCHEMA) await pool.query(sql);
  await addMissingColumns(pool);
  await renameTerminals(pool);
  await renameWings(pool);
  await menuForStockItems(pool);
  const [rows] = await pool.query<RowDataPacket[]>("SELECT v FROM meta WHERE k = 'rev'");
  if (rows.length > 0) return;
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    for (const item of INITIAL_POS_ITEMS) await insertRecord(c, 'posItems', item);
    // Stock starts at zero: the real quantities have to be counted and entered by the resort
    for (const item of [...INITIAL_INVENTORY].reverse()) {
      await insertRecord(c, 'inventory', { ...item, stock: 0, lastUpdated: new Date().toISOString() } as { id: string });
    }
    await c.query("INSERT INTO meta (k, v) VALUES ('rev', 1)");
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}

// Creates the first administrator, or resets that account's password if the email already exists
export async function upsertAdmin(pool: Pool, name: string, email: string, password: string) {
  const p = passwordColumns(password);
  await write(pool, async c => {
    await c.query(
      `INSERT INTO users (id, name, email, role, status, password_salt, password_hash, password_updated)
       VALUES (?, ?, ?, 'Admin', 'Active', ?, ?, ?)
       ON DUPLICATE KEY UPDATE role = 'Admin', status = 'Active', password_salt = VALUES(password_salt),
         password_hash = VALUES(password_hash), password_updated = VALUES(password_updated)`,
      [newId('USR'), name, email.toLowerCase(), p.password_salt, p.password_hash, p.password_updated],
    );
  });
}
