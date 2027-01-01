import crypto from 'node:crypto';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';
import { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { COLLECTIONS, Collection, hashPassword, insertRecord, newId, passwordColumns, write } from './db';
import { ALL_ROLES, canApproveDiscount, canAccess, canDeleteAccountRecords, canDeleteExpense, canDeleteInventory, canDeleteSupplier, canManageSuppliers, canIssueStock, canEditMenu, canUseTerminal, needsTerminal } from '../src/permissions';
import { IDLE_TIMEOUT_MS, passwordProblem } from '../src/auth';
import { COMPANY_FIELD_LIMITS, COMPANY_RATE_LIMITS, CompanyRateField, isValidRate } from '../src/company';
import { expenseChanges, expenseProblem } from '../src/expenses';
import { accountChanges, accountProblem, balanceOf, chargeProblem, paymentProblem } from '../src/customerAccounts';
import { lineTotal } from '../src/receiving';
import { hasSellingPrice, menuItemFor } from '../src/menuFromStock';
import { nameKey, nameTaken, namesOf, supplierChanges, supplierProblem } from '../src/suppliers';
import { discountSaved, staffDiscountProblem } from '../src/staffDiscount';
import { drinksPriceProblem } from '../src/drinksMarkup';
import { Requisition, RequisitionStage, RequisitionStep, STAGES, acquittalProblem, afterApproval, canAcquit, canCancel, canClarify, canDecide, approvedBy, canDisburse, canEdit, canFlag, canSee, changedFields, disbursementProblem, firstStatus, hasApproval, requisitionProblem, stageOf, statusOfStage, totalOf } from '../src/requisitions';
import { COUNT_LOCATIONS, canCountStock, countProblem, gram } from '../src/stockCounts';
import { closeProblem, issueFigures, issueProblem, tenths } from '../src/stockIssues';
import { AccountPayment, BillingInvoice, CustomerAccount, Expense, InventoryItem, OperationalRole, POSOrder, POSReturn, PosSession, StockCount, StockCountLocation, StockIssue, Supplier } from '../src/types';
import { closingCurrencies, currenciesProblem, knownCurrencies, tillCurrencies } from '../src/currencies';
import { buildZReport } from '../src/zReport';
import { DEFAULT_COMPANY } from '../src/company';
import { INITIAL_POS_ITEMS, currencyRates, isStockTracked } from '../src/data';
import { billedIn } from '../src/invoiceMoney';
import { effectiveVatRate, invoiceTotals, withoutAddedVat } from '../src/vat';
import { isWeighed } from '../src/saleMoney';
import { ARRIVALS, TERMINALS, currentTerminalName, isStayPayment, normalVehicleReg, returnValue, returnableQuantity, saleAmounts, terminalForDepartment, terminalOf, vehicleRegProblem } from '../src/sales';

interface SessionUser { id: string; name: string; email: string; role: OperationalRole; posTerminals: string[]; tokenHash: string }
type Req = Request & { user: SessionUser };

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const MAX_ATTEMPTS = 5;
const LOCK_MS = 30_000;
const AUDIT_LIMIT = 5000; // newest audit rows sent to the browser; older ones stay in the database

const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

const KITCHEN_FLOW: Record<string, string[]> = {
  Pending: ['Processing', 'Paused'],
  Processing: ['Ready for Collection', 'Paused'],
  'Ready for Collection': ['Completed', 'Processing'],
  Paused: ['Processing'],
};

const terminalList = (stored: string): string[] => stored ? JSON.parse(stored) : [];
const storedTerminals = (list: string[]) => list.length ? JSON.stringify(list) : '';

const publicUser = (r: RowDataPacket) => ({
  id: r.id, name: r.name, email: r.email, role: r.role, status: r.status, lastLogin: r.last_login, passwordUpdated: r.password_updated,
  posTerminals: terminalList(r.pos_terminals),
});

// The terminals sent by the administrator, in the usual order and without repeats
function chosenTerminals(input: unknown): string[] {
  const names = Array.isArray(input) ? input.map(t => currentTerminalName(String(t))) : [];
  if (!Array.isArray(input) || names.some(t => !TERMINALS.includes(t))) throw new HttpError(400, 'Unknown terminal.');
  return TERMINALS.filter(t => names.includes(t));
}

function requireTerminal(user: SessionUser, terminal: string) {
  if (!canUseTerminal(user, terminal)) throw new HttpError(403, `You are not assigned to the ${terminal} terminal. Ask an administrator.`);
}

async function audit(c: PoolConnection, actor: { id: string; name: string; role: string } | null, action: string, details: string, department = 'Security Admin') {
  await insertRecord(c, 'audits', {
    id: newId('AD'), timestamp: new Date().toISOString(), userId: actor?.id || 'system', userName: actor?.name || 'System',
    userRole: actor?.role || 'Receptionist', action, department, details,
  } as { id: string });
}

interface Op { type: 'insert' | 'update' | 'delete'; collection: Collection; id: string; data?: any; before?: any; version?: number }

// Takes a delivery into stock. The server adds the quantities itself, so a delivery and its stock
// movement are saved together or not at all.
async function receiveGoods(c: PoolConnection, user: SessionUser, doc: any) {
  if (!canAccess(user.role, 'receiving')) throw new HttpError(403, 'Your role cannot receive goods.');
  const text = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
  const valid = text(doc.grnNumber, 40) && text(doc.supplier, 120) && doc.supplier.trim() && text(doc.reference, 60) &&
    text(doc.notes, 300) && /^\d{4}-\d{2}-\d{2}$/.test(doc.receivedDate) &&
    Array.isArray(doc.items) && doc.items.length > 0 && doc.items.length <= 200 &&
    doc.items.every((l: any) => l && typeof l.inventoryId === 'string' && typeof l.quantity === 'number' && l.quantity > 0 && l.quantity <= 1e7 &&
      Math.abs(l.quantity * 10 - Math.round(l.quantity * 10)) < 1e-6 && typeof l.unitCostUSD === 'number' && l.unitCostUSD >= 0 && l.unitCostUSD <= 1e7);
  if (!valid) throw new HttpError(400, 'Check the delivery details.');

  const items = [];
  for (const line of doc.items) {
    const [rows] = await c.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'inventory' AND id = ?", [line.inventoryId]);
    if (!rows[0]) throw new HttpError(409, 'An item on this delivery is no longer in inventory.');
    const item = JSON.parse(rows[0].data);
    const next = {
      ...item,
      stock: Math.round((item.stock + line.quantity) * 10) / 10,
      unitCostUSD: line.unitCostUSD > 0 ? line.unitCostUSD : item.unitCostUSD, // latest purchase price
      lastUpdated: new Date().toISOString(),
    };
    await c.query("UPDATE records SET data = ?, version = version + 1 WHERE collection = 'inventory' AND id = ?", [JSON.stringify(next), item.id]);
    items.push({ inventoryId: item.id, name: item.name, sku: item.sku, unit: item.unit, quantity: line.quantity, unitCostUSD: line.unitCostUSD, totalCostUSD: lineTotal(line.quantity, line.unitCostUSD) });
  }
  const totalCostUSD = Math.round(items.reduce((s, l) => s + l.totalCostUSD, 0) * 100) / 100;
  return { ...doc, items, totalCostUSD, receivedBy: user.name, timestamp: new Date().toISOString() };
}

const isText = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;

function checkQuotation(q: any) {
  const valid = isText(q.customerName, 120) && q.customerName.trim() && isText(q.customerEmail, 190) && isText(q.customerPhone, 60) && isText(q.notes, 1000) &&
    /^\d{4}-\d{2}-\d{2}$/.test(q.validUntil) && ['Draft', 'Sent', 'Accepted', 'Declined'].includes(q.status) &&
    q.exchangeRate > 0 && q.vatRate >= 0 && q.totalUSD >= 0 &&
    Array.isArray(q.items) && q.items.length > 0 && q.items.length <= 200 &&
    q.items.every((i: any) => i && isText(i.description, 300) && i.description.trim() && i.quantity > 0 && i.unitPriceUSD >= 0);
  if (!valid) throw new HttpError(400, 'Check the quotation details.');
}

// Numbered here, where writes run one at a time, so two computers never issue the same number
async function nextQuoteNumber(c: PoolConnection): Promise<string> {
  const [[row]] = await c.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM records WHERE collection = 'quotations'");
  return `QUO-CRES-${new Date().getFullYear()}-${String(Number(row.n) + 1).padStart(4, '0')}`;
}

// Numbered from a counter that is never reused, so deleting an expense does not free its number for the next one
// The supplier register: names are unique, a rename carries over to the stock items, and a supplier with stock items or
// deliveries cannot be deleted (mark it Inactive instead).
async function suppliersOf(c: PoolConnection): Promise<Supplier[]> {
  const [rows] = await c.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'suppliers'");
  return rows.map(r => JSON.parse(r.data));
}

async function checkSupplierChange(c: PoolConnection, user: SessionUser, type: string, op: Op) {
  if (!canAccess(user.role, 'suppliers') || !canManageSuppliers(user.role)) throw new HttpError(403, 'Your role cannot change the supplier register.');
  if (type === 'delete') {
    if (!canDeleteSupplier(user.role)) throw new HttpError(403, 'Only an Admin or General Manager can delete a supplier.');
    const [rows] = await c.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'suppliers' AND id = ?", [op.id]);
    if (!rows[0]) return;
    const names = namesOf(JSON.parse(rows[0].data));
    const [used] = await c.query<RowDataPacket[]>(
      "SELECT collection, COUNT(*) AS n FROM records WHERE collection IN ('inventory', 'goodsReceived') AND LOWER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(data, '$.supplier')))) IN (?) GROUP BY collection", [names]);
    if (used.length) throw new HttpError(409, 'This supplier has stock items or deliveries on record. Mark it Inactive instead of deleting it.');
    return;
  }
  const problem = supplierProblem(op.data);
  if (problem) throw new HttpError(400, problem);
  if (nameTaken(await suppliersOf(c), op.data.name, type === 'update' ? op.id : undefined)) throw new HttpError(409, `A supplier called "${op.data.name.trim()}" is already registered.`);
}

// A stock item for a department with a terminal gets its menu entry when it first has a selling price, so it appears
// on that terminal. Done here, in the same step, so two computers cannot both create it.
async function menuFromInventory(c: PoolConnection, user: SessionUser, item: InventoryItem, before?: InventoryItem) {
  if (before && hasSellingPrice(before) && before.department === item.department) return;
  const [rows] = await c.query<RowDataPacket[]>("SELECT id, data FROM records WHERE collection = 'posItems'");
  const menu = rows.map(r => ({ id: r.id as string, stockId: JSON.parse(r.data).stockId as string | undefined }));
  const entry = menuItemFor(item, menu);
  if (!entry) return;
  try {
    await insertRecord(c, 'posItems', entry);
  } catch (e: any) {
    if (e.code === 'ER_DUP_ENTRY') return;
    throw e;
  }
  await audit(c, user, 'Add Menu Item', `${entry.name} (${item.sku}) added to the ${entry.department} terminal at USD ${entry.priceUSD.toFixed(2)}, linked to its stock item`, entry.department);
}

async function nextExpenseNumber(c: PoolConnection): Promise<string> {
  await c.query("INSERT INTO meta (k, v) VALUES ('expenseSeq', 1) ON DUPLICATE KEY UPDATE v = v + 1");
  const [[row]] = await c.query<RowDataPacket[]>("SELECT v FROM meta WHERE k = 'expenseSeq'");
  return `EXP-CRES-${String(Number(row.v)).padStart(5, '0')}`;
}

// Account numbers and payment receipts are numbered from counters that are never reused
async function nextCounted(c: PoolConnection, key: string, prefix: string): Promise<string> {
  await c.query('INSERT INTO meta (k, v) VALUES (?, 1) ON DUPLICATE KEY UPDATE v = v + 1', [key]);
  const [[row]] = await c.query<RowDataPacket[]>('SELECT v FROM meta WHERE k = ?', [key]);
  return `${prefix}${String(Number(row.v)).padStart(5, '0')}`;
}

// What a customer account owes right now, from its charges and payments
async function accountBalance(c: PoolConnection, accountId: string): Promise<number> {
  const [orderRows] = await c.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'orders'");
  const [payRows] = await c.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'accountPayments'");
  const orders = (orderRows.map(r => JSON.parse(r.data)) as POSOrder[]).filter(o => o.customerAccountId === accountId);
  return balanceOf(accountId, orders, (payRows.map(r => JSON.parse(r.data)) as AccountPayment[]));
}

// A till may charge only an Active account and never beyond its credit limit. The server decides, whatever the screen showed.
async function checkAccountCharge(c: PoolConnection, order: POSOrder): Promise<CustomerAccount> {
  if (order.guestBookingId) throw new HttpError(400, 'A sale is charged to a room or to a customer account, not both.');
  if (order.paymentMethod) throw new HttpError(400, 'A sale charged to a customer account is not paid at the till.');
  if (!(order.totalPriceUSD > 0)) throw new HttpError(400, 'There is nothing to charge to the account.');
  if (order.items.some(i => isStayPayment(i))) throw new HttpError(400, 'A stay payment cannot be charged to a customer account.');
  const account = await readRecord<CustomerAccount>(c, 'customerAccounts', order.customerAccountId!);
  const problem = chargeProblem(account, account ? await accountBalance(c, account.id) : 0, order.totalPriceUSD);
  if (problem) throw new HttpError(409, problem);
  return account!;
}

const accountLine = (a: CustomerAccount) => `${a.accountNumber} (${a.name}, ${a.kind}, limit ${a.creditLimitUSD > 0 ? `USD ${a.creditLimitUSD.toFixed(2)}` : 'none'}, ${a.paymentTerms}, ${a.status})`;

// The customer account register: names are unique, and an account with charges or payments is closed rather than deleted.
async function checkAccountChange(c: PoolConnection, user: SessionUser, type: Op['type'], op: Op) {
  if (!canAccess(user.role, 'accounts')) throw new HttpError(403, 'Your role cannot change customer accounts.');
  if (type === 'delete') {
    if (!canDeleteAccountRecords(user.role)) throw new HttpError(403, 'Only an Admin or General Manager can delete a customer account.');
    const [orders] = await c.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'orders'");
    const [pays] = await c.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'accountPayments'");
    if (orders.some(r => JSON.parse(r.data).customerAccountId === op.id) || pays.some(r => JSON.parse(r.data).accountId === op.id)) {
      throw new HttpError(409, 'This account has charges or payments, so it cannot be deleted. Set its status to Closed instead.');
    }
    return;
  }
  const problem = accountProblem(op.data);
  if (problem) throw new HttpError(400, problem);
  const key = nameKey(op.data.name);
  const [rows] = await c.query<RowDataPacket[]>("SELECT id, data FROM records WHERE collection = 'customerAccounts'");
  const clash = rows.find(r => r.id !== op.id && nameKey(JSON.parse(r.data).name) === key);
  if (clash) throw new HttpError(409, `There is already an account named "${JSON.parse(clash.data).name}".`);
}

async function checkAccountPayment(c: PoolConnection, user: SessionUser, type: Op['type'], op: Op) {
  if (!canAccess(user.role, 'accounts')) throw new HttpError(403, 'Your role cannot take payments on customer accounts.');
  if (type === 'update') throw new HttpError(403, 'A payment cannot be edited. Delete it (Admin or General Manager) and record it again.');
  if (type === 'delete') {
    if (!canDeleteAccountRecords(user.role)) throw new HttpError(403, 'Only an Admin or General Manager can delete a payment.');
    return;
  }
  const problem = paymentProblem(op.data, knownCurrencies({ ...DEFAULT_COMPANY, ...(await readRecord<object>(c, 'settings', 'company')) }));
  if (problem) throw new HttpError(400, problem);
  const account = await readRecord<CustomerAccount>(c, 'customerAccounts', op.data.accountId);
  if (!account) throw new HttpError(409, 'That customer account no longer exists.');
}

// Stock issued to the Kitchen or Cafe Bar. The server takes it off the shelf in the same step as it records the
// issue, so a number can never be issued twice and stock cannot go below zero.
async function nextIssueNumber(c: PoolConnection): Promise<string> {
  await c.query("INSERT INTO meta (k, v) VALUES ('issueSeq', 1) ON DUPLICATE KEY UPDATE v = v + 1");
  const [[row]] = await c.query<RowDataPacket[]>("SELECT v FROM meta WHERE k = 'issueSeq'");
  return `ISS-CRES-${String(Number(row.v)).padStart(5, '0')}`;
}

async function issueStock(c: PoolConnection, user: SessionUser, doc: any): Promise<StockIssue> {
  const problem = issueProblem(doc);
  if (problem) throw new HttpError(400, problem);
  const items: StockIssue['items'] = [];
  for (const line of doc.items) {
    const item = await readRecord<InventoryItem>(c, 'inventory', line.inventoryId);
    if (!item) throw new HttpError(409, 'An item on this issue is no longer in inventory.');
    if (!(item.stock >= line.quantity)) throw new HttpError(409, `Not enough ${item.name} in stock: ${item.stock} ${item.unit} left, ${line.quantity} requested.`);
    const next = { ...item, stock: tenths(item.stock - line.quantity), lastUpdated: new Date().toISOString() };
    await c.query("UPDATE records SET data = ?, version = version + 1 WHERE collection = 'inventory' AND id = ?", [JSON.stringify(next), item.id]);
    items.push({ inventoryId: item.id, name: item.name, sku: item.sku, unit: item.unit, quantity: line.quantity, unitCostUSD: item.unitCostUSD, returned: 0, wasted: 0 });
  }
  const issue: StockIssue = {
    id: doc.id, issueNumber: await nextIssueNumber(c), date: doc.date, destination: doc.destination, purpose: doc.purpose,
    collectedBy: doc.collectedBy.trim(), notes: (doc.notes || '').trim(), items, totalCostUSD: 0, status: 'Open', issuedBy: user.name, timestamp: new Date().toISOString(),
  };
  issue.totalCostUSD = issueFigures(issue).issuedUSD;
  await audit(c, user, 'Issue Stock', `${issue.issueNumber} to ${issue.destination} for ${issue.purpose.toLowerCase()}, collected by ${issue.collectedBy}: ${items.map(l => `${l.quantity} ${l.unit} ${l.name}`).join(', ')} (USD ${issue.totalCostUSD.toFixed(2)})`, 'Inventory');
  return issue;
}

// A daily stock count. The server reads the stock on record at this moment, works out each variance, and (when asked)
// sets the stock to what was counted, all in one step.
async function countStock(c: PoolConnection, user: SessionUser, doc: any) {
  const problem = countProblem(doc);
  if (problem) throw new HttpError(400, problem);
  if (!canCountStock(user.role, doc.location)) throw new HttpError(403, `Your role cannot count the ${doc.location} stock.`);
  const adjust = doc.adjust !== false;
  const items: StockCount['items'] = [];
  for (const line of doc.items) {
    const item = await readRecord<InventoryItem>(c, 'inventory', line.inventoryId);
    if (!item) throw new HttpError(409, 'An item on this count is no longer in inventory.');
    if (item.department !== COUNT_LOCATIONS[doc.location as StockCountLocation].department) throw new HttpError(400, `${item.name} is not ${doc.location} stock.`);
    const variance = gram(line.counted - item.stock);
    items.push({ inventoryId: item.id, name: item.name, sku: item.sku, unit: item.unit, system: item.stock, counted: line.counted, variance, unitCostUSD: item.unitCostUSD });
    if (adjust && variance !== 0) {
      const next = { ...item, stock: line.counted, lastUpdated: new Date().toISOString() };
      await c.query("UPDATE records SET data = ?, version = version + 1 WHERE collection = 'inventory' AND id = ?", [JSON.stringify(next), item.id]);
    }
  }
  const count: StockCount = {
    id: doc.id, countNumber: await nextCounted(c, 'stockCountSeq', 'SC-'), location: doc.location, date: doc.date, items, adjusted: adjust,
    notes: (doc.notes || '').trim(), countedBy: user.name, timestamp: new Date().toISOString(),
  };
  const off = items.filter(i => i.variance !== 0);
  const value = Math.round(items.reduce((s, i) => s + i.variance * i.unitCostUSD, 0) * 100) / 100;
  await audit(c, user, 'Stock Count', `${count.countNumber} ${count.location} ${count.date}: ${items.length} items counted, ${off.length} with a variance${off.length ? ` (${off.map(i => `${i.name} ${i.variance > 0 ? '+' : ''}${i.variance} ${i.unit}`).join(', ')}; USD ${value.toFixed(2)})` : ''}; stock ${adjust ? 'set to the count' : 'left as it was'}`, 'Inventory');
  return count;
}

// Closing an issue: what came back goes onto the shelf again, what was wasted is written off, the rest was used
async function closeIssue(c: PoolConnection, user: SessionUser, current: StockIssue, submitted: any): Promise<StockIssue> {
  if (current.status !== 'Open') throw new HttpError(409, 'This issue is already closed.');
  const lines = Array.isArray(submitted?.items) ? submitted.items : [];
  const problem = closeProblem(current, lines, submitted?.closeNotes);
  if (problem) throw new HttpError(400, problem);
  // Only the quantities returned and wasted can change; the item, quantity and cost stay as issued
  const items = current.items.map((l, n) => ({ ...l, returned: lines[n].returned, wasted: lines[n].wasted }));
  for (const l of items) {
    if (l.returned <= 0) continue;
    const item = await readRecord<InventoryItem>(c, 'inventory', l.inventoryId);
    if (!item) continue; // the item has since been deleted from inventory
    const next = { ...item, stock: tenths(item.stock + l.returned), lastUpdated: new Date().toISOString() };
    await c.query("UPDATE records SET data = ?, version = version + 1 WHERE collection = 'inventory' AND id = ?", [JSON.stringify(next), item.id]);
  }
  const closed: StockIssue = { ...current, items, status: 'Closed', closedAt: new Date().toISOString(), closedBy: user.name, closeNotes: String(submitted.closeNotes || '').trim() };
  const f = issueFigures(closed);
  await audit(c, user, 'Close Stock Issue', `${closed.issueNumber} (${closed.destination}): used USD ${f.usedUSD.toFixed(2)}, returned USD ${f.returnedUSD.toFixed(2)}, wasted USD ${f.wastedUSD.toFixed(2)}`, 'Inventory');
  return closed;
}

// A stock item's own fields, whoever saves them
function checkInventoryFields(d: any) {
  const price = d.sellingPriceUSD;
  const bad = typeof d.name !== 'string' || !d.name.trim() || d.name.length > 160 ||
    (price !== undefined && !(typeof price === 'number' && Number.isFinite(price) && price >= 0 && price <= 1e7)) ||
    (d.unitCostUSD !== undefined && !(typeof d.unitCostUSD === 'number' && d.unitCostUSD >= 0)) ||
    (d.minStockLevel !== undefined && !(typeof d.minStockLevel === 'number' && d.minStockLevel >= 0));
  if (bad) throw new HttpError(400, 'Check the item name, cost, selling price and alert level.');
}

const expenseLine = (e: Expense) => `${e.expenseNumber} (${e.payee}, ${e.category}, ${e.department}, ${e.currency} ${e.amount.toFixed(2)} = USD ${e.amountUSD.toFixed(2)}, ${e.status})`;

// ---- POS sessions ----
async function posSessions(c: PoolConnection): Promise<PosSession[]> {
  const [rows] = await c.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'posSessions'");
  return rows.map(r => JSON.parse(r.data));
}
const openSessionOn = async (c: PoolConnection, terminal: string) =>
  (await posSessions(c)).find(s => s.terminal === terminal && s.status === 'Open');

// One amount per till currency, each of which must be given (zero is fine)
async function tillCurrenciesNow(c: PoolConnection): Promise<string[]> {
  return tillCurrencies({ ...DEFAULT_COMPANY, ...(await readRecord<object>(c, 'settings', 'company')) });
}
function cashAmounts(input: any, message: string, currencies: string[]): Record<string, number> {
  return Object.fromEntries(currencies.map(code => {
    const value = input?.[code];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1e9) throw new HttpError(400, message);
    return [code, Math.round(value * 100) / 100];
  }));
}

async function openPosSession(c: PoolConnection, user: SessionUser, body: any) {
  const terminal = currentTerminalName(String(body?.terminal || ''));
  if (!TERMINALS.includes(terminal)) throw new HttpError(400, 'Unknown terminal.');
  requireTerminal(user, terminal);
  const till = await tillCurrenciesNow(c);
  const openingFloat = cashAmounts(body.openingFloat, 'Enter the opening cash for each currency (0 if none).', till);
  const open = await openSessionOn(c, terminal);
  if (open) throw new HttpError(409, `${terminal} already has a session open by ${open.openedBy}.`);
  const session: PosSession = {
    id: newId('PS'), terminal, status: 'Open', openedAt: new Date().toISOString(), openedBy: user.name, openedById: user.id, openingFloat,
  };
  await insertRecord(c, 'posSessions', session);
  await audit(c, user, 'Open POS Session', `Opened ${terminal} with float ${till.map(k => `${k} ${openingFloat[k].toFixed(2)}`).join(', ')}`, 'Sales');
}

async function closePosSession(c: PoolConnection, user: SessionUser, id: string, body: any) {
  const session = await readRecord<PosSession>(c, 'posSessions', id);
  if (!session) throw new HttpError(404, 'That session no longer exists.');
  if (session.status !== 'Open') throw new HttpError(409, 'This session is already closed.');
  if (session.openedById !== user.id && !canAccess(user.role, 'sales')) {
    throw new HttpError(403, `Only ${session.openedBy} or a manager can close this session.`);
  }
  const settings = { ...DEFAULT_COMPANY, ...(await readRecord<object>(c, 'settings', 'company')) };
  const rates = Object.fromEntries(currencyRates(settings).map(r => [r.code, r.rate]));
  const [orderRows] = await c.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'orders'");
  const orders: POSOrder[] = orderRows.map(r => JSON.parse(r.data));
  const counted = cashAmounts(body?.counted, 'Enter your cash count for every currency (0 if none) before closing.', closingCurrencies(settings, session, orders));
  const closedBefore = (await posSessions(c)).filter(s => s.status === 'Closed').length;
  const report = buildZReport(session, orders, {
    zNumber: `Z-${String(closedBefore + 1).padStart(5, '0')}`, closedAt: new Date().toISOString(), closedBy: user.name,
    notes: String(body.notes || '').trim().slice(0, 500), counted, rates,
  });
  await saveRecord(c, 'posSessions', { ...session, status: 'Closed', report } as PosSession);
  await audit(c, user, 'Close POS Session', `Closed ${session.terminal}, ${report.zNumber}: net USD ${report.totals.netUSD.toFixed(2)}, cash counted ${report.cash.map(x => `${x.currency} ${x.counted.toFixed(2)} (difference ${x.difference.toFixed(2)})`).join(', ')}`, 'Sales');
}

// A sale is only accepted while its terminal has a session open
// Cafe Bar drinks carry the weekend markup on Saturdays and Sundays only. The server holds the menu, so it decides what a
// Drinks line should cost on the day the till says the sale was rung up, and that day must be close to the server's own.
async function checkDrinksPricing(c: PoolConnection, order: POSOrder, offline: boolean) {
  const ids = [...new Set(order.items.map(i => i?.posItem?.id).filter((x): x is string => typeof x === 'string'))];
  const menu = new Map<string, any>();
  for (const id of ids) { const m = await readRecord<any>(c, 'posItems', id); if (m) menu.set(id, m); }
  const problem = drinksPriceProblem(order, id => menu.get(id));
  if (problem) throw new HttpError(409, problem);
  if (order.saleDay && order.items.some(i => menu.get(i.posItem.id)?.category === 'Drinks' && menu.get(i.posItem.id)?.department === 'Cafe')) {
    const apart = Math.abs(Date.parse(order.saleDay) - Date.parse(new Date().toISOString().slice(0, 10))) / 86_400_000;
    if (apart > 1 && !(offline && Date.parse(order.saleDay) < Date.now())) throw new HttpError(409, 'The sale day does not match the date on the server. Check the date on this computer.');
  }
}

// A Butchery staff purchase needs a manager's approval (given at the till, single use, for that staff member), and is then
// priced at the staff rate from the menu the server holds. The staff name, approver and amount saved are set here so a till
// cannot invent them.
const APPROVAL_LIFE_MS = 30 * 60_000;
async function checkStaffDiscount(c: PoolConnection, order: POSOrder): Promise<POSOrder> {
  if (!order.staffDiscount) return order;
  if (order.department !== 'Butchery') throw new HttpError(409, 'The staff discount applies to the Butchery terminal only.');
  const menu = new Map<string, any>();
  for (const id of new Set(order.items.map(i => i?.posItem?.id).filter((x): x is string => typeof x === 'string'))) { const m = await readRecord<any>(c, 'posItems', id); if (m) menu.set(id, m); }
  const staff = typeof order.staffDiscount.staffId === 'string' ? await readRecord<any>(c, 'staff', order.staffDiscount.staffId) : null;
  const problem = staffDiscountProblem(order, id => menu.get(id), () => !!staff);
  if (problem) throw new HttpError(409, problem);
  const [rows] = await c.query<RowDataPacket[]>('SELECT * FROM discount_approvals WHERE id = ? FOR UPDATE', [String(order.staffDiscount.approvalId || '')]);
  const approval = rows[0];
  if (!approval) throw new HttpError(409, "The staff discount needs a manager's approval.");
  if (approval.used) throw new HttpError(409, 'That approval has already been used. Ask a manager to approve the discount again.');
  if (approval.staff_id !== staff.id) throw new HttpError(409, 'That approval was given for a different staff member.');
  if (Date.now() - Number(approval.created_at) > APPROVAL_LIFE_MS) throw new HttpError(409, "The manager's approval has expired. Ask for it again.");
  await c.query('UPDATE discount_approvals SET used = 1 WHERE id = ?', [approval.id]);
  const items = order.items.map(i => ({ ...i, listPriceUSD: menu.get(i.posItem.id)?.priceUSD }));
  return { ...order, items, staffDiscount: { percent: order.staffDiscount.percent, staffId: staff.id, staffName: staff.staffName, savedUSD: discountSaved(order, id => menu.get(id)), approvalId: approval.id, approvedBy: approval.manager_name } };
}

async function checkSaleSession(c: PoolConnection, order: POSOrder) {
  const session = order.sessionId ? await readRecord<PosSession>(c, 'posSessions', order.sessionId) : null;
  const belongsTo = terminalOf({ ...order, terminal: undefined });
  if (!session || session.status !== 'Open' || session.terminal !== order.terminal || order.terminal !== belongsTo) {
    throw new HttpError(409, `Open a POS session on ${belongsTo} before selling. The sale was not recorded.`);
  }
  if (!order.guestBookingId && !order.customerAccountId && order.totalPriceUSD > 0 && !['Cash', 'Card', 'Mobile Pay'].includes(order.paymentMethod || '')) {
    throw new HttpError(400, 'Choose how the sale was paid.');
  }
}

// Entrance Gate sales say whether the visitors walked or drove in, and a drive-in carries its vehicle's
// registration number. Other terminals never record either. A sale without an arrival is still accepted,
// so a till that was open before an upgrade can keep selling.
function withArrival(order: POSOrder): POSOrder {
  if (order.department !== 'Entrance' || order.arrival === undefined) return { ...order, arrival: undefined, vehicleReg: undefined };
  if (!ARRIVALS.includes(order.arrival)) throw new HttpError(400, 'Choose whether the visitors walked in or drove in.');
  if (order.arrival === 'Walk-in') return { ...order, vehicleReg: undefined };
  const reg = typeof order.vehicleReg === 'string' ? order.vehicleReg : '';
  const problem = vehicleRegProblem(reg);
  if (problem) throw new HttpError(400, problem);
  return { ...order, vehicleReg: normalVehicleReg(reg) };
}

// Cash handed back has to come out of an open drawer, so that it shows on a Z-report
async function refundSession(c: PoolConnection, order: POSOrder): Promise<string | undefined> {
  const terminal = terminalOf(order);
  const open = await openSessionOn(c, terminal);
  if (!open && order.paymentMethod === 'Cash' && !order.guestBookingId) {
    throw new HttpError(409, `This was a cash sale. Open a POS session on ${terminal} first, so the refund comes out of its drawer.`);
  }
  return open?.id;
}

// ---- Voids and returns ----
async function readRecord<T>(c: PoolConnection, collection: Collection, id: string): Promise<T | null> {
  const [rows] = await c.query<RowDataPacket[]>('SELECT data FROM records WHERE collection = ? AND id = ?', [collection, id]);
  return rows[0] ? JSON.parse(rows[0].data) : null;
}
const saveRecord = (c: PoolConnection, collection: Collection, doc: { id: string }) =>
  c.query('UPDATE records SET data = ?, version = version + 1 WHERE collection = ? AND id = ?', [JSON.stringify(doc), collection, doc.id]);

async function putBackInStock(c: PoolConnection, order: POSOrder, items: { line: number; quantity: number }[]) {
  for (const { line, quantity } of items) {
    const sold = order.items[line].posItem;
    if (!isStockTracked(sold) || !sold.stockId) continue;
    const item = await readRecord<any>(c, 'inventory', sold.stockId);
    if (item) await saveRecord(c, 'inventory', { ...item, stock: Math.round((item.stock + quantity) * 1000) / 1000, lastUpdated: new Date().toISOString() });
  }
}

async function invoicesForBooking(c: PoolConnection, bookingId: string): Promise<BillingInvoice[]> {
  const [rows] = await c.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'invoices'");
  return rows.map(r => JSON.parse(r.data) as BillingInvoice).filter(i => i.guestBookingId === bookingId);
}

// A sale charged to a room sits on the guest's invoice: take the amount off it while it is still unpaid
async function creditRoomCharge(c: PoolConnection, order: POSOrder, amountUSD: number, description: string, mustBeUnpaid: boolean) {
  if (!order.guestBookingId) return;
  const holding = (await invoicesForBooking(c, order.guestBookingId))
    .filter(i => i.items.some(it => it.description.startsWith(`POS Order ${order.orderNumber} `)));
  const unpaid = holding.find(i => i.paymentStatus !== 'Fully Paid');
  if (!unpaid) {
    if (holding.length && mustBeUnpaid) throw new HttpError(409, `Invoice ${holding[0].invoiceNumber} with this charge is already paid, so the sale cannot be voided. Process a return instead.`);
    return;
  }
  const settings = { ...DEFAULT_COMPANY, ...(await readRecord<object>(c, 'settings', 'company')) };
  const invoice = withoutAddedVat(unpaid);
  const items = [...invoice.items, { description, amountUSD: -amountUSD, source: `POS ${order.department}` as BillingInvoice['items'][number]['source'] }];
  const totals = invoiceTotals(items.reduce((s, i) => s + i.amountUSD, 0), invoice.vatRate ?? effectiveVatRate(settings));
  await saveRecord(c, 'invoices', billedIn({ ...invoice, items, ...totals }, invoice.currencySelected, currencyRates(settings)));
}

// Voiding a suite payment taken at the till puts the amount back on the guest's stay
async function reverseStayPayments(c: PoolConnection, order: POSOrder) {
  for (const item of order.items.filter(isStayPayment)) {
    const booking = await readRecord<any>(c, 'bookings', item.posItem.id.replace('ACC-', ''));
    if (!booking) continue;
    const paid = (await invoicesForBooking(c, booking.id)).find(i => i.paymentStatus === 'Fully Paid');
    if (paid) throw new HttpError(409, `Invoice ${paid.invoiceNumber} for this stay is already marked paid, so this payment cannot be voided here.`);
    const payoutAmount = Math.max(0, Math.round(((booking.payoutAmount || 0) - item.posItem.priceUSD * item.quantity) * 100) / 100);
    const paidStatus = payoutAmount <= 0 ? 'Unpaid' : payoutAmount >= booking.totalPriceUSD ? 'Paid' : 'Partial';
    await saveRecord(c, 'bookings', { ...booking, payoutAmount, paidStatus });
  }
}

function reasonFrom(body: any): string {
  const reason = String(body?.reason || '').trim();
  if (!reason || reason.length > 300) throw new HttpError(400, 'Give a reason (up to 300 characters).');
  return reason;
}

async function findSale(c: PoolConnection, id: string): Promise<POSOrder> {
  const order = await readRecord<POSOrder>(c, 'orders', id);
  if (!order) throw new HttpError(404, 'That sale no longer exists.');
  if (order.voided) throw new HttpError(409, 'This sale has already been voided.');
  return order;
}

async function voidSale(c: PoolConnection, user: SessionUser, id: string, body: any) {
  const reason = reasonFrom(body);
  const order = await findSale(c, id);
  if (order.returns?.length) throw new HttpError(409, 'Items on this sale were already returned. Return the rest instead of voiding.');
  await creditRoomCharge(c, order, order.totalPriceUSD, `Void of POS Order ${order.orderNumber}`, true);
  await reverseStayPayments(c, order);
  if (body.restock !== false) await putBackInStock(c, order, order.items.map((i, line) => ({ line, quantity: i.quantity })));
  const refundSessionId = await refundSession(c, order);
  await saveRecord(c, 'orders', { ...order, voided: { at: new Date().toISOString(), by: user.name, reason, refundSessionId } } as POSOrder);
  await audit(c, user, 'Void Sale', `Voided ${order.orderNumber} (USD ${order.totalPriceUSD.toFixed(2)}): ${reason}`, order.department);
}

async function returnSale(c: PoolConnection, user: SessionUser, id: string, body: any) {
  const reason = reasonFrom(body);
  const order = await findSale(c, id);
  const items: POSReturn['items'] = Array.isArray(body.items) ? body.items.map((i: any) => ({ line: Number(i?.line), quantity: Number(i?.quantity) })) : [];
  const valid = items.length > 0 && new Set(items.map(i => i.line)).size === items.length &&
    items.every(i => order.items[i.line] && (isWeighed(order.items[i.line]) ? Math.abs(i.quantity * 1000 - Math.round(i.quantity * 1000)) < 1e-6 : Number.isInteger(i.quantity)) && i.quantity > 0 && i.quantity <= returnableQuantity(order, i.line));
  if (!valid) throw new HttpError(409, 'Check the quantities: they cannot be more than what is left on the sale.');
  const value = returnValue(order, items);
  await creditRoomCharge(c, order, value.amountUSD, `Return on POS Order ${order.orderNumber}`, false);
  const restocked = body.restock !== false;
  if (restocked) await putBackInStock(c, order, items);
  const entry: POSReturn = { id: newId('RET'), at: new Date().toISOString(), by: user.name, reason, items, restocked, ...value, refundSessionId: await refundSession(c, order) };
  await saveRecord(c, 'orders', { ...order, returns: [...(order.returns || []), entry] } as POSOrder);
  const what = items.map(i => `${i.quantity} x ${order.items[i.line].posItem.name}`).join(', ');
  await audit(c, user, 'Return Sale', `Return on ${order.orderNumber}: ${what}, refund ${saleAmounts(order).currency} ${value.amount.toFixed(2)}: ${reason}`, order.department);
}

// A user limited to certain terminals may only change the menu of those
async function checkMenuChange(c: PoolConnection, user: SessionUser, op: Op) {
  if (!canEditMenu(user.role)) throw new HttpError(403, 'Your role cannot change the menu.');
  if (!needsTerminal(user.role)) return;
  const current = op.collection === 'posItems'
    ? await readRecord<{ department: string }>(c, 'posItems', op.id)
    : INITIAL_POS_ITEMS.find(i => i.id === op.id); // posDeleted holds the ids of removed built-in items
  const departments = [current?.department, op.collection === 'posItems' ? op.data?.department : undefined].filter(Boolean) as string[];
  if (!departments.length) throw new HttpError(403, 'Unknown menu item.');
  for (const department of departments) requireTerminal(user, terminalForDepartment(department));
}

// A cashier writes stock, invoices and stays only as part of ringing up a sale. The sale itself is checked
// separately, and the batch is saved as a whole or not at all.
async function checkCashierChange(c: PoolConnection, user: SessionUser, op: Op, withSale: boolean) {
  const { type, collection, id } = op;
  if (collection === 'audits' || collection === 'notifications' || (collection === 'orders' && type === 'insert')) return;
  const refused = new HttpError(403, 'Cashiers can only record sales.');
  // A cashier may count the stock of a terminal they are assigned to
  if (collection === 'stockCounts' && type === 'insert') { if (op.data?.location === 'Cafe Bar' || op.data?.location === 'Butchery') { requireTerminal(user, op.data.location); return; } throw refused; }
  if (!withSale) throw refused;
  if (collection === 'invoices') return;
  if (type !== 'update' || (collection !== 'inventory' && collection !== 'bookings')) throw refused;
  const current = await readRecord<any>(c, collection, id);
  if (!current) return; // reported as removed on another computer
  const before = collection === 'inventory' ? op.before : current;
  const allowed = collection === 'inventory' ? ['stock', 'lastUpdated'] : ['payoutAmount', 'chargesPaid', 'paidStatus'];
  if (!before || Object.keys({ ...before, ...op.data }).some(k => !allowed.includes(k) && JSON.stringify(before[k]) !== JSON.stringify(op.data[k]))) throw refused;
  if (collection === 'inventory' && !(op.data.stock <= before.stock)) throw refused;
  if (collection === 'bookings') {
    requireTerminal(user, 'Suite Room Rate');
    if (!((op.data.payoutAmount || 0) >= (current.payoutAmount || 0))) throw refused;
  }
}

// A stock item is removed only by a manager, and never while a menu item still sells from it
async function checkInventoryDelete(c: PoolConnection, user: SessionUser, id: string) {
  if (!canDeleteInventory(user.role)) throw new HttpError(403, 'Only an Admin or General Manager can delete a stock item.');
  const [rows] = await c.query<RowDataPacket[]>("SELECT id, data FROM records WHERE collection = 'posItems'");
  for (const row of rows) {
    const menuItem = JSON.parse(row.data);
    if ((menuItem.stockId || `INV-${row.id}`) === id) {
      throw new HttpError(409, `"${menuItem.name}" on the menu sells from this stock item. Remove it from the menu first.`);
    }
  }
}

// ---- Sales made on a client computer while the server could not be reached ----
// A customer has already paid, so the sale is always recorded. Whatever does not match the server's own rules
// is written on the sale for a manager to check, instead of refusing it.
interface OfflineEntry { batchId: string; kind: 'changes' | 'closeSession'; ops?: Op[]; sessionId?: string; body?: any }
interface OfflineResult { batchId: string; status: 'applied' | 'flagged' | 'rejected'; notes: string[] }

async function applyOfflineOp(c: PoolConnection, user: SessionUser & { status?: string }, deviceName: string, op: Op, notes: string[]) {
  if (typeof op?.id !== 'string' || !op.id || op.id.length > 64) throw new HttpError(400, 'Invalid change');
  if (op.collection === 'orders' && op.type === 'insert') {
    const doc = op.data;
    if (doc?.customerAccountId) throw new HttpError(403, 'Charging a customer account needs a connection to the server.');
    if (doc?.staffDiscount) throw new HttpError(403, "A staff discount needs a manager's approval, which needs a connection to the server.");
    if (!doc || doc.id !== op.id || typeof doc.orderNumber !== 'string' || !Array.isArray(doc.items) || !Number.isFinite(doc.totalPriceUSD) || typeof doc.department !== 'string') {
      throw new HttpError(400, 'This sale is not complete.');
    }
    const found: string[] = [];
    const session = doc.sessionId ? await readRecord<PosSession>(c, 'posSessions', doc.sessionId) : null;
    if (!session) found.push('Its POS session is not on the server.');
    else if (session.status !== 'Open') found.push(`Its ${session.terminal} session was already closed when the sale arrived, so the sale is not in that session's Z-report.`);
    else if (session.terminal !== doc.terminal) found.push('Its terminal does not match its session.');
    // A sale already made cannot be refused, so a Drinks price that breaks the weekend rule is flagged for a manager
    try { await checkDrinksPricing(c, doc, true); } catch (e) { if (e instanceof HttpError) found.push(e.message); else throw e; }
    if (user.status && user.status !== 'Active') found.push(`${user.name}'s account was suspended when the sale arrived.`);
    else if (!canAccess(user.role, 'pos') || !canUseTerminal(user, doc.terminal)) found.push(`${user.name} is not assigned to the ${doc.terminal} terminal.`);
    let next: POSOrder = doc;
    try { next = withArrival(doc); } catch (e) {
      found.push(`Arrival details were not valid and were dropped (${(e as Error).message})`);
      next = { ...doc, arrival: undefined, vehicleReg: undefined };
    }
    notes.push(...found);
    try {
      await insertRecord(c, 'orders', {
        ...next, voided: undefined, returns: undefined, soldBy: user.name,
        recordedOffline: true, syncedAt: new Date().toISOString(), deviceName, offlineNotes: found.length ? found : undefined,
      } as { id: string });
    } catch (e: any) {
      if (e.code !== 'ER_DUP_ENTRY') throw e;
      notes.push(`Sale ${doc.orderNumber} was already on the server.`);
    }
    return;
  }
  if (op.collection === 'inventory' && op.type === 'update') {
    const before = op.before, data = op.data;
    const stockOnly = before && data && Object.keys({ ...before, ...data }).every(k => k === 'stock' || k === 'lastUpdated' || JSON.stringify(before[k]) === JSON.stringify(data[k]));
    if (!stockOnly || !Number.isFinite(before.stock) || !Number.isFinite(data.stock) || data.stock > before.stock) throw new HttpError(403, 'Only stock sold can be sent from a client computer that was offline.');
    const current = await readRecord<any>(c, 'inventory', op.id);
    if (!current) { notes.push(`Stock item ${op.id} no longer exists, so its stock was not changed.`); return; }
    let stock = Math.round((current.stock + (data.stock - before.stock)) * 1000) / 1000;
    if (stock < 0) { notes.push(`"${current.name}" ran out before this sale arrived (short by ${-stock} ${current.unit}); stock was set to 0. Count it.`); stock = 0; }
    await saveRecord(c, 'inventory', { ...current, stock, lastUpdated: new Date().toISOString() });
    return;
  }
  if ((op.collection === 'audits' || op.collection === 'notifications') && op.type === 'insert') {
    await applyOp(c, user, op, true);
    return;
  }
  throw new HttpError(403, 'That change needs a connection to the server.');
}

// Applies one browser change inside the batch transaction, enforcing the rules the UI also follows
async function applyOp(c: PoolConnection, user: SessionUser, op: Op, withSale: boolean): Promise<void> {
  const { type, collection, id } = op;
  if (!Object.prototype.hasOwnProperty.call(COLLECTIONS, collection) || typeof id !== 'string' || !id || id.length > 64) {
    throw new HttpError(400, 'Invalid change');
  }
  if (type !== 'delete' && (!op.data || typeof op.data !== 'object' || op.data.id !== id)) throw new HttpError(400, 'Invalid record');
  if (collection === 'settings') {
    if (!canAccess(user.role, 'settings')) throw new HttpError(403, 'Only an administrator can change the company settings.');
    const valid = type !== 'delete' && id === 'company' &&
      Object.entries(COMPANY_FIELD_LIMITS).every(([k, max]) => typeof op.data[k] === 'string' && op.data[k].length <= max) &&
      (Object.keys(COMPANY_RATE_LIMITS) as CompanyRateField[]).every(k => isValidRate(k, op.data[k])) &&
      typeof op.data.pricesIncludeVat === 'boolean';
    if (!valid) throw new HttpError(400, 'Check the company details and rates.');
    const problem = currenciesProblem(op.data.currencies);
    if (problem) throw new HttpError(400, problem);
  }
  if (collection === 'staff' && !canAccess(user.role, 'scheduling')) throw new HttpError(403, 'Your role cannot change the staff roster.');
  if (collection === 'quotations') {
    if (!canAccess(user.role, 'quotations')) throw new HttpError(403, 'Your role cannot change quotations.');
    if (type !== 'delete') checkQuotation(op.data);
  }
  if (collection === 'expenses') {
    if (!canAccess(user.role, 'expenses')) throw new HttpError(403, 'Your role cannot change expenses.');
    if (type === 'delete' && !canDeleteExpense(user.role)) throw new HttpError(403, 'Only an Admin or General Manager can delete an expense.');
    if (type !== 'delete') {
      const problem = expenseProblem(op.data, knownCurrencies({ ...DEFAULT_COMPANY, ...(await readRecord<object>(c, 'settings', 'company')) }));
      if (problem) throw new HttpError(400, problem);
    }
  }
  if (collection === 'suppliers') await checkSupplierChange(c, user, type, op);
  if (collection === 'customerAccounts') await checkAccountChange(c, user, type, op);
  if (collection === 'accountPayments') await checkAccountPayment(c, user, type, op);
  if (collection === 'requisitions') throw new HttpError(403, 'Requisitions are submitted and approved from the Requisitions page.');
  if (collection === 'stockCounts' && type !== 'insert') throw new HttpError(403, 'A stock count is history and cannot be changed.');
  if (collection === 'stockIssues' && !canIssueStock(user.role)) throw new HttpError(403, 'Your role cannot issue stock.');
  if (collection === 'inventory' && type !== 'delete') checkInventoryFields(op.data);
  if (collection === 'posSessions') throw new HttpError(403, 'POS sessions are opened and closed from the Point of Sale.');
  if (type === 'delete' && collection !== 'posItems' && collection !== 'posDeleted' && collection !== 'inventory' && collection !== 'expenses' && collection !== 'suppliers' && collection !== 'customerAccounts' && collection !== 'accountPayments') throw new HttpError(403, 'These records cannot be deleted.');
  if (type === 'delete' && collection === 'inventory') await checkInventoryDelete(c, user, id);
  if (type === 'update' && (collection === 'audits' || collection === 'notifications' || collection === 'goodsReceived' || collection === 'accountPayments')) throw new HttpError(403, 'History records cannot be edited.');
  if (collection === 'posItems' || collection === 'posDeleted') await checkMenuChange(c, user, op);
  if (user.role === 'Cashier') await checkCashierChange(c, user, op, withSale);

  if (type === 'insert') {
    let doc = op.data;
    // The server decides who did what and when, so audit entries cannot be forged
    if (collection === 'audits') {
      doc = { ...doc, timestamp: new Date().toISOString(), userId: user.id, userName: user.name, userRole: user.role };
    }
    if (collection === 'goodsReceived') doc = await receiveGoods(c, user, doc);
    // A new sale cannot arrive already voided or returned, and records who rang it up
    if (collection === 'orders') {
      if (doc.terminal) doc = { ...doc, terminal: currentTerminalName(doc.terminal) }; // a screen or offline outbox from before the rename
      await checkSaleSession(c, doc);
      await checkDrinksPricing(c, doc, false);
      doc = await checkStaffDiscount(c, doc);
      requireTerminal(user, doc.terminal);
      doc = { ...withArrival(doc), voided: undefined, returns: undefined, soldBy: user.name, customerAccountName: undefined };
      if (doc.customerAccountId) {
        const account = await checkAccountCharge(c, doc);
        doc = { ...doc, customerAccountName: account.name, customerName: doc.customerName || account.name };
      }
    }
    if (collection === 'quotations') doc = { ...doc, quoteNumber: await nextQuoteNumber(c), createdBy: user.name, timestamp: new Date().toISOString() };
    if (collection === 'stockIssues') doc = await issueStock(c, user, doc);
    if (collection === 'stockCounts') doc = await countStock(c, user, doc);
    if (collection === 'suppliers') doc = { ...doc, name: doc.name.trim(), formerNames: undefined, createdBy: user.name, timestamp: new Date().toISOString(), updatedBy: undefined, updatedAt: undefined };
    if (collection === 'customerAccounts') doc = { ...doc, name: doc.name.trim(), accountNumber: await nextCounted(c, 'accountSeq', 'CA-'), createdBy: user.name, timestamp: new Date().toISOString(), updatedBy: undefined, updatedAt: undefined };
    if (collection === 'accountPayments') doc = { ...doc, receiptNumber: await nextCounted(c, 'accountReceiptSeq', 'AR-'), receivedBy: user.name, timestamp: new Date().toISOString() };
    if (collection === 'expenses') {
      doc = { ...doc, expenseNumber: await nextExpenseNumber(c), capturedBy: user.name, timestamp: new Date().toISOString(), updatedBy: undefined, updatedAt: undefined };
    }
    if (collection === 'inventory' && !(Number(doc.stock) >= 0)) throw new HttpError(400, 'Stock cannot be negative.');
    try {
      await insertRecord(c, collection, doc);
    } catch (e: any) {
      if (e.code !== 'ER_DUP_ENTRY') throw e;
      if (collection === 'posDeleted') return;
      throw new HttpError(409, 'A record with the same reference was just created on another computer.');
    }
    if (collection === 'suppliers') await audit(c, user, 'Create Supplier', `Registered ${doc.name} (${doc.category}, ${doc.paymentTerms}, ${doc.status})`, 'Procurement');
    if (collection === 'inventory') await menuFromInventory(c, user, doc as InventoryItem);
    if (collection === 'expenses') await audit(c, user, 'Create Expense', `Captured ${expenseLine(doc)}`, 'Finance');
    if (collection === 'customerAccounts') await audit(c, user, 'Create Customer Account', `Opened ${accountLine(doc as CustomerAccount)}`, 'Finance');
    if (collection === 'accountPayments') {
      const account = await readRecord<CustomerAccount>(c, 'customerAccounts', doc.accountId);
      const left = await accountBalance(c, doc.accountId);
      await audit(c, user, 'Account Payment', `${doc.receiptNumber}: received ${doc.currency} ${doc.amount.toFixed(2)} (USD ${doc.amountUSD.toFixed(2)}) by ${doc.method} on ${account?.accountNumber} ${account?.name}; balance now USD ${left.toFixed(2)}`, 'Finance');
    }
    if (collection === 'orders' && doc.staffDiscount) await audit(c, user, 'Staff Discount', `${doc.orderNumber}: ${doc.staffDiscount.percent}% staff discount for ${doc.staffDiscount.staffName} at the ${doc.terminal || doc.department} terminal, USD ${doc.staffDiscount.savedUSD.toFixed(2)} off (sale USD ${doc.totalPriceUSD.toFixed(2)})`, doc.department);
    if (collection === 'orders' && doc.customerAccountId) await audit(c, user, 'Account Charge', `${doc.orderNumber} charged to ${doc.customerAccountName}: USD ${doc.totalPriceUSD.toFixed(2)} (${doc.terminal})`, doc.department);
    return;
  }

  const [rows] = await c.query<RowDataPacket[]>('SELECT data, version FROM records WHERE collection = ? AND id = ?', [collection, id]);
  const row = rows[0];
  if (type === 'delete') {
    await c.query('DELETE FROM records WHERE collection = ? AND id = ?', [collection, id]);
    if (collection === 'suppliers' && row) await audit(c, user, 'Delete Supplier', `Deleted ${JSON.parse(row.data).name}`, 'Procurement');
    if (collection === 'expenses' && row) await audit(c, user, 'Delete Expense', `Deleted ${expenseLine(JSON.parse(row.data))}`, 'Finance');
    if (collection === 'customerAccounts' && row) await audit(c, user, 'Delete Customer Account', `Deleted ${accountLine(JSON.parse(row.data))}`, 'Finance');
    if (collection === 'accountPayments' && row) {
      const p = JSON.parse(row.data) as AccountPayment;
      const account = await readRecord<CustomerAccount>(c, 'customerAccounts', p.accountId);
      await audit(c, user, 'Delete Account Payment', `${p.receiptNumber}: removed ${p.currency} ${p.amount.toFixed(2)} (USD ${p.amountUSD.toFixed(2)}) received ${p.date} on ${account?.accountNumber} ${account?.name}`, 'Finance');
    }
    return;
  }
  if (!row) throw new HttpError(409, 'This record was removed on another computer.');
  const current = JSON.parse(row.data);
  let next = op.data;

  // Stock movements are applied as differences, so two tills selling the same item both count
  const stockOnly = collection === 'inventory' && op.before &&
    Object.keys({ ...op.before, ...next }).every(k => k === 'stock' || k === 'lastUpdated' || JSON.stringify(op.before[k]) === JSON.stringify(next[k]));
  if (stockOnly) {
    const stock = Math.round((current.stock + (next.stock - op.before.stock)) * 1000) / 1000;
    if (!(stock >= 0)) throw new HttpError(409, `Not enough stock left for "${current.name}". Another sale used it first.`);
    next = { ...current, stock, lastUpdated: new Date().toISOString() };
  } else if (row.version !== op.version) {
    throw new HttpError(409, 'Someone else changed this record first.');
  }

  if (collection === 'orders') {
    if (current.voided) throw new HttpError(409, 'This order was voided.');
    const changed = Object.keys({ ...current, ...next }).filter(k => JSON.stringify(current[k]) !== JSON.stringify(next[k]));
    const onlyStatus = changed.every(k => ['status', 'statusUpdatedAt', 'statusUpdatedBy'].includes(k));
    if (user.role !== 'Chef/Kitchen' || current.department !== 'Restaurant' || !onlyStatus || !KITCHEN_FLOW[current.status]?.includes(next.status)) {
      throw new HttpError(403, 'Only kitchen staff can move a dining-room order to that status.');
    }
    next = { ...next, statusUpdatedAt: new Date().toISOString(), statusUpdatedBy: user.name };
  }
  if (collection === 'quotations') next = { ...next, quoteNumber: current.quoteNumber, createdBy: current.createdBy, timestamp: current.timestamp };
  if (collection === 'inventory' && !(Number(next.stock) >= 0)) throw new HttpError(400, 'Stock cannot be negative.');
  if (collection === 'stockIssues') next = await closeIssue(c, user, current, next);
  // A screen from before currencies existed saves the settings without them: they stay as they are
  if (collection === 'settings' && next.currencies === undefined && current.currencies) next = { ...next, currencies: current.currencies };
  if (collection === 'suppliers') {
    const name = next.name.trim();
    const renamed = nameKey(name) !== nameKey(current.name) || name !== current.name;
    const former: string[] = Array.from(new Set([...(current.formerNames || []), ...(renamed ? [current.name] : [])])).filter((n: string) => nameKey(n) !== nameKey(name));
    next = { ...next, name, formerNames: former.length ? former : undefined, createdBy: current.createdBy, timestamp: current.timestamp, updatedBy: user.name, updatedAt: new Date().toISOString() };
    if (renamed) {
      // Stock items name their supplier as text, so they follow the new name
      const [items] = await c.query<RowDataPacket[]>("SELECT id, data FROM records WHERE collection = 'inventory'");
      const old = new Set(namesOf(current));
      for (const item of items) {
        const doc = JSON.parse(item.data);
        if (old.has(nameKey(doc.supplier))) await c.query("UPDATE records SET data = ?, version = version + 1 WHERE collection = 'inventory' AND id = ?", [JSON.stringify({ ...doc, supplier: name }), item.id]);
      }
    }
  }
  if (collection === 'customerAccounts') next = { ...next, name: next.name.trim(), accountNumber: current.accountNumber, createdBy: current.createdBy, timestamp: current.timestamp, updatedBy: user.name, updatedAt: new Date().toISOString() };
  if (collection === 'expenses') next = { ...next, expenseNumber: current.expenseNumber, capturedBy: current.capturedBy, timestamp: current.timestamp, updatedBy: user.name, updatedAt: new Date().toISOString() };

  await c.query('UPDATE records SET data = ?, version = version + 1 WHERE collection = ? AND id = ?', [JSON.stringify(next), collection, id]);
  if (collection === 'inventory' && !stockOnly) await menuFromInventory(c, user, next as InventoryItem, current as InventoryItem);
  if (collection === 'suppliers') {
    const changes = supplierChanges(current, next);
    await audit(c, user, 'Update Supplier', `${current.name}: ${changes.length ? changes.join('; ') : 'no field changed'}`, 'Procurement');
  }
  if (collection === 'customerAccounts') {
    const changes = accountChanges(current, next);
    await audit(c, user, 'Update Customer Account', `${current.accountNumber} (${current.name}): ${changes.length ? changes.join('; ') : 'no field changed'}`, 'Finance');
  }
  if (collection === 'expenses') {
    const changes = expenseChanges(current, next);
    await audit(c, user, 'Update Expense', `${current.expenseNumber} (${current.payee}): ${changes.length ? changes.join('; ') : 'no field changed'}`, 'Finance');
  }
}

// ---- Digital signatures on requisition approvals ----
// Each approval carries a code made with a key only this server holds, over the requisition's content, the step and the approver.
// The QR on the page and the PDF opens /verify/..., which recomputes the code: a changed requisition or a made-up code fails.
let signingKeyCache: Buffer | null = null;
async function signingKey(pool: Pool): Promise<Buffer> {
  if (signingKeyCache) return signingKeyCache;
  await pool.query("INSERT IGNORE INTO app_secrets (k, v) VALUES ('requisition-signing', ?)", [crypto.randomBytes(32).toString('hex')]);
  const [rows] = await pool.query<RowDataPacket[]>("SELECT v FROM app_secrets WHERE k = 'requisition-signing'");
  signingKeyCache = Buffer.from(String(rows[0].v), 'hex');
  return signingKeyCache;
}
function signatureFor(key: Buffer, r: Requisition, stage: RequisitionStage, byId: string, at: string): string {
  const content = crypto.createHash('sha256').update(JSON.stringify([r.number, r.title, r.department, r.neededBy, r.justification, r.items, r.requestedBy.id])).digest('hex');
  return crypto.createHmac('sha256', key).update(['REQSIG', r.id, r.number, r.totalUSD.toFixed(2), content, stage, byId, at].join('|')).digest('hex').slice(0, 32);
}
const esc = (t: unknown) => String(t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
function verifyPage(ok: boolean, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Signature check</title></head>
<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem;color:#0f172a">
<div style="border:2px solid ${ok ? '#059669' : '#e11d48'};border-radius:12px;padding:1.25rem">
<h1 style="margin:0 0 .5rem;font-size:1.25rem;color:${ok ? '#047857' : '#be123c'}">${ok ? 'Valid signature' : 'Signature NOT valid'}</h1>${body}</div>
<p style="font-size:.75rem;color:#64748b">The Crescent Lifestyle Resort. This check is made against the server's own records.</p></body></html>`;
}

export function createApp(pool: Pool, staticDir: string) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'no-referrer' });
    next();
  });
  app.use('/api', express.json({ limit: '5mb' }), (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  const route = (fn: (req: Req, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => {
    fn(req as Req, res).then(body => { if (!res.headersSent) res.json(body ?? { ok: true }); }).catch(next);
  };

  // Sessions expire after the same idle period the browser warns about. Background polling does not count as
  // activity: the browser reports how long the person has been idle.
  const auth = (req: Request, res: Response, next: NextFunction) => {
    (async () => {
      const token = (req.get('authorization') || '').replace(/^Bearer /, '');
      if (!token) throw new HttpError(401, 'Please sign in.');
      const tokenHash = sha256(token);
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT u.id, u.name, u.email, u.role, u.status, u.pos_terminals, s.last_active FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
        [tokenHash],
      );
      const s = rows[0];
      const now = Date.now();
      // A little grace beyond the browser's own timer so the browser signs out first and shows why
      if (!s || s.status !== 'Active' || now - Number(s.last_active) > IDLE_TIMEOUT_MS + 60_000) {
        if (s) await pool.query('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
        throw new HttpError(401, 'Your session has ended. Please sign in again.');
      }
      const idle = Math.max(0, Number(req.get('x-idle-ms')) || 0);
      const lastActive = Math.max(Number(s.last_active), now - idle);
      if (lastActive - Number(s.last_active) > 5000) {
        await pool.query('UPDATE sessions SET last_active = ? WHERE token_hash = ?', [lastActive, tokenHash]);
      }
      (req as Req).user = { id: s.id, name: s.name, email: s.email, role: s.role, posTerminals: terminalList(s.pos_terminals), tokenHash };
    })().then(() => next(), next);
  };
  const adminOnly = (req: Request, _res: Response, next: NextFunction) =>
    next((req as Req).user.role === 'Admin' ? undefined : new HttpError(403, 'Only an administrator can do that.'));

  const failures = new Map<string, { count: number; until: number }>();

  app.get('/api/health', route(async () => { await pool.query('SELECT 1'); return { ok: true }; }));

  app.post('/api/login', route(async req => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const key = `${req.ip}|${email}`;
    const f = failures.get(key) || { count: 0, until: 0 };
    if (f.until > Date.now()) throw new HttpError(429, `Too many failed attempts. Try again in ${Math.ceil((f.until - Date.now()) / 1000)}s.`);

    const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM users WHERE email = ?', [email]);
    const u = rows[0];
    // Hash even for unknown emails so response time does not reveal which accounts exist
    const hash = hashPassword(password, u?.password_salt || 'x');
    if (!u || !crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(u.password_hash))) {
      f.count += 1;
      if (f.count >= MAX_ATTEMPTS) { f.count = 0; f.until = Date.now() + LOCK_MS; }
      if (failures.size > 10_000) failures.clear();
      failures.set(key, f);
      throw new HttpError(400, f.until > Date.now() ? `Too many failed attempts. Try again in ${LOCK_MS / 1000}s.` : 'Invalid email or password.');
    }
    if (u.status !== 'Active') throw new HttpError(400, 'This account is suspended. Contact an administrator.');
    failures.delete(key);

    const token = crypto.randomBytes(32).toString('hex');
    await write(pool, async c => {
      await c.query('DELETE FROM sessions WHERE last_active < ?', [Date.now() - 2 * IDLE_TIMEOUT_MS]);
      await c.query('INSERT INTO sessions (token_hash, user_id, last_active) VALUES (?, ?, ?)', [sha256(token), u.id, Date.now()]);
      await c.query('UPDATE users SET last_login = ? WHERE id = ?', [new Date().toLocaleString(), u.id]);
      await audit(c, u as any, 'User Login', `${u.name} signed in`);
    });
    return { token };
  }));

  // A manager approves a staff discount at the till by typing their own email and password. The approval is for one staff
  // member, single use and short lived; a cashier cannot approve their own request.
  app.post('/api/staff-discount/approve', auth, route(async req => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const staffId = String(req.body?.staffId || '');
    const key = `${req.ip}|${email}`;
    const f = failures.get(key) || { count: 0, until: 0 };
    if (f.until > Date.now()) throw new HttpError(429, `Too many failed attempts. Try again in ${Math.ceil((f.until - Date.now()) / 1000)}s.`);
    const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM users WHERE email = ?', [email]);
    const u = rows[0];
    const hash = hashPassword(password, u?.password_salt || 'x');
    if (!u || !crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(u.password_hash))) {
      f.count += 1;
      if (f.count >= MAX_ATTEMPTS) { f.count = 0; f.until = Date.now() + LOCK_MS; }
      failures.set(key, f);
      throw new HttpError(400, f.until > Date.now() ? `Too many failed attempts. Try again in ${LOCK_MS / 1000}s.` : "That is not a manager's email and password.");
    }
    failures.delete(key);
    if (u.status !== 'Active' || !canApproveDiscount(u.role)) throw new HttpError(403, 'Only an active Admin or General Manager can approve a staff discount.');
    if (u.id === (req as Req).user!.id) throw new HttpError(403, 'A manager cannot approve their own sale. Ask another manager.');
    const [staffRows] = await pool.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'staff' AND id = ?", [staffId]);
    const staff = staffRows[0] ? JSON.parse(staffRows[0].data) : null;
    if (!staff) throw new HttpError(400, 'Choose the staff member who is buying.');
    const id = newId('DA');
    await write(pool, async c => {
      await c.query('INSERT INTO discount_approvals (id, manager_id, manager_name, requested_by, staff_id, created_at) VALUES (?, ?, ?, ?, ?, ?)', [id, u.id, u.name, (req as Req).user!.id, staff.id, Date.now()]);
      await audit(c, u as any, 'Staff Discount Approved', `${u.name} approved a 50% staff discount for ${staff.staffName} at ${(req as Req).user!.name}'s till`, 'Butchery');
    });
    return { approvalId: id, approvedBy: u.name, staffId: staff.id, staffName: staff.staffName, expiresInMinutes: APPROVAL_LIFE_MS / 60_000 };
  }));

  app.post('/api/forgot', route(async req => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const [rows] = await pool.query<RowDataPacket[]>('SELECT id, name, email FROM users WHERE email = ?', [email]);
    const u = rows[0];
    if (u) {
      await write(pool, async c => {
        const [r] = await c.query<ResultSetHeader>('INSERT IGNORE INTO reset_requests (user_id, email, requested_at) VALUES (?, ?, ?)', [u.id, u.email, new Date().toISOString()]);
        if (r.affectedRows) await audit(c, null, 'Password Reset Requested', `Password reset requested for ${u.name} from the login page`);
      });
    }
    return { ok: true }; // same answer whether or not the account exists
  }));

  app.post('/api/logout', auth, route(async req => {
    await write(pool, async c => {
      await c.query('DELETE FROM sessions WHERE token_hash = ?', [req.user.tokenHash]);
      if (req.body?.reason === 'timeout') await audit(c, req.user, 'Session Timeout', `${req.user.name} was signed out after inactivity`);
      else await audit(c, req.user, 'User Logout', `${req.user.name} signed out`);
    });
  }));

  app.post('/api/password', auth, route(async req => {
    const current = String(req.body?.current || '');
    const next = String(req.body?.next || '');
    const problem = passwordProblem(next);
    if (problem) throw new HttpError(400, problem);
    const [rows] = await pool.query<RowDataPacket[]>('SELECT password_salt, password_hash FROM users WHERE id = ?', [req.user.id]);
    if (hashPassword(current, rows[0].password_salt) !== rows[0].password_hash) throw new HttpError(400, 'Your current password is incorrect.');
    const p = passwordColumns(next);
    await write(pool, async c => {
      await c.query('UPDATE users SET password_salt = ?, password_hash = ?, password_updated = ? WHERE id = ?', [p.password_salt, p.password_hash, p.password_updated, req.user.id]);
      await c.query('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [req.user.id, req.user.tokenHash]);
      await audit(c, req.user, 'Change Password', `${req.user.name} changed their own password`);
    });
  }));

  // ---- User management (administrators) ----
  app.post('/api/users', auth, adminOnly, route(async req => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const role = req.body?.role as OperationalRole;
    const password = String(req.body?.password || '');
    if (!name || name.length > 120 || !/^\S+@\S+\.\S+$/.test(email) || email.length > 190 || !ALL_ROLES.includes(role)) throw new HttpError(400, 'Check the name, email and role.');
    const problem = passwordProblem(password);
    if (problem) throw new HttpError(400, problem);
    const terminals = needsTerminal(role) ? chosenTerminals(req.body.posTerminals ?? []) : [];
    const p = passwordColumns(password);
    try {
      await write(pool, async c => {
        await c.query(
          `INSERT INTO users (id, name, email, role, status, pos_terminals, password_salt, password_hash, password_updated) VALUES (?, ?, ?, ?, 'Active', ?, ?, ?, ?)`,
          [newId('USR'), name, email, role, storedTerminals(terminals), p.password_salt, p.password_hash, p.password_updated],
        );
        await audit(c, req.user, 'Create User', `Created account for ${name} with role ${role}${terminals.length ? ` on ${terminals.join(', ')}` : ''}`);
      });
    } catch (e: any) {
      if (e.code === 'ER_DUP_ENTRY') throw new HttpError(400, 'A user with this email already exists.');
      throw e;
    }
  }));

  app.patch('/api/users/:id', auth, adminOnly, route(async req => {
    const id = req.params.id;
    const { role, status, password, posTerminals } = req.body || {};
    const terminals = posTerminals === undefined ? undefined : chosenTerminals(posTerminals);
    if (role !== undefined && !ALL_ROLES.includes(role)) throw new HttpError(400, 'Unknown role.');
    if (status !== undefined && status !== 'Active' && status !== 'Suspended') throw new HttpError(400, 'Unknown status.');
    if (id === req.user.id && (status === 'Suspended' || (role && role !== 'Admin'))) throw new HttpError(400, 'You cannot lock yourself out.');
    if (password !== undefined && passwordProblem(String(password))) throw new HttpError(400, passwordProblem(String(password)));
    await write(pool, async c => {
      const [rows] = await c.query<RowDataPacket[]>('SELECT name, role, pos_terminals FROM users WHERE id = ?', [id]);
      if (!rows[0]) throw new HttpError(404, 'That account no longer exists.');
      const changes: string[] = [];
      if (role !== undefined || terminals !== undefined) {
        const before = { role: rows[0].role as OperationalRole, posTerminals: terminalList(rows[0].pos_terminals) };
        const newRole: OperationalRole = role ?? before.role;
        if (terminals?.length && !needsTerminal(newRole)) throw new HttpError(400, 'Terminals are only assigned to a Cashier or Receptionist.');
        const after = { role: newRole, posTerminals: needsTerminal(newRole) ? terminals ?? before.posTerminals : [] };
        // Taking a terminal away mid-session would leave its drawer with nobody to count it
        const stranded = (await posSessions(c)).find(s => s.status === 'Open' && s.openedById === id &&
          canUseTerminal(before, s.terminal) && !canUseTerminal(after, s.terminal));
        if (stranded) throw new HttpError(409, `${rows[0].name} has a session open on ${stranded.terminal}. Close it first.`);
        await c.query('UPDATE users SET pos_terminals = ? WHERE id = ?', [storedTerminals(after.posTerminals), id]);
        if (terminals !== undefined) changes.push(`terminals=${after.posTerminals.join(', ') || 'none'}`);
      }
      if (role !== undefined) { await c.query('UPDATE users SET role = ? WHERE id = ?', [role, id]); changes.push(`role=${role}`); }
      if (status !== undefined) { await c.query('UPDATE users SET status = ? WHERE id = ?', [status, id]); changes.push(`status=${status}`); }
      if (password !== undefined) {
        const p = passwordColumns(String(password));
        await c.query('UPDATE users SET password_salt = ?, password_hash = ?, password_updated = ? WHERE id = ?', [p.password_salt, p.password_hash, p.password_updated, id]);
        await c.query('DELETE FROM reset_requests WHERE user_id = ?', [id]);
        if (id !== req.user.id) await c.query('DELETE FROM sessions WHERE user_id = ?', [id]);
        changes.push('password reset');
      }
      await audit(c, req.user, 'Modify User', `Updated ${rows[0].name}: ${changes.join(', ')}`);
    });
  }));

  app.delete('/api/users/:id', auth, adminOnly, route(async req => {
    const id = req.params.id;
    if (id === req.user.id) throw new HttpError(400, 'You cannot delete the account you are signed in with.');
    await write(pool, async c => {
      const [rows] = await c.query<RowDataPacket[]>('SELECT name FROM users WHERE id = ?', [id]);
      if (!rows[0]) return;
      await c.query('DELETE FROM users WHERE id = ?', [id]);
      await c.query('DELETE FROM sessions WHERE user_id = ?', [id]);
      await c.query('DELETE FROM reset_requests WHERE user_id = ?', [id]);
      await audit(c, req.user, 'Delete User', `Removed account for ${rows[0].name}`);
    });
  }));

  app.delete('/api/reset-requests/:userId', auth, adminOnly, route(async req => {
    await write(pool, async c => { await c.query('DELETE FROM reset_requests WHERE user_id = ?', [req.params.userId]); });
  }));

  // ---- POS sessions ----
  const tillStaff = (req: Request, _res: Response, next: NextFunction) =>
    next(canAccess((req as Req).user.role, 'pos') ? undefined : new HttpError(403, 'Your role cannot use the Point of Sale.'));

  app.post('/api/pos-sessions', auth, tillStaff, route(async req => {
    await write(pool, c => openPosSession(c, req.user, req.body));
  }));

  app.post('/api/pos-sessions/:id/close', auth, tillStaff, route(async req => {
    await write(pool, c => closePosSession(c, req.user, req.params.id, req.body));
  }));

  // ---- Voids and returns (management) ----
  const managersOnly = (req: Request, _res: Response, next: NextFunction) =>
    next(canAccess((req as Req).user.role, 'sales') ? undefined : new HttpError(403, 'Only management can void or return sales.'));

  app.post('/api/sales/:id/void', auth, managersOnly, route(async req => {
    await write(pool, c => voidSale(c, req.user, req.params.id, req.body));
  }));

  app.post('/api/sales/:id/return', auth, managersOnly, route(async req => {
    await write(pool, c => returnSale(c, req.user, req.params.id, req.body));
  }));

  // ---- Requisitions: General Manager, then Finance, then an Accountant or a Director ----
  const lockRequisition = async (c: PoolConnection, id: string) => {
    const [rows] = await c.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'requisitions' AND id = ? FOR UPDATE", [id]);
    if (!rows[0]) throw new HttpError(404, 'That requisition no longer exists.');
    return JSON.parse(rows[0].data) as Requisition;
  };
  const saveRequisition = async (c: PoolConnection, r: Requisition) => {
    await c.query("UPDATE records SET data = ?, version = version + 1 WHERE collection = 'requisitions' AND id = ?", [JSON.stringify(r), r.id]);
  };

  app.post('/api/requisitions', auth, route(async req => {
    const u = (req as Req).user!;
    const b = req.body || {};
    const problem = requisitionProblem(b);
    if (problem) throw new HttpError(400, problem);
    const now = new Date().toISOString();
    const items = b.items.map((l: any) => ({ description: l.description.trim(), quantity: l.quantity, unit: l.unit.trim(), unitCostUSD: l.unitCostUSD }));
    const status = firstStatus(u.role);
    const steps: RequisitionStep[] = status === 'Awaiting Finance'
      ? [{ stage: 'gm', decision: 'Not needed', byId: u.id, byName: u.name, byRole: u.role, note: 'Raised by the General Manager', at: now }] : [];
    await write(pool, async c => {
      const doc: Requisition = {
        id: typeof b.id === 'string' && b.id && b.id.length <= 64 ? b.id : newId('RQ'),
        number: await nextCounted(c, 'requisitionSeq', 'REQ-'), title: b.title.trim(), department: b.department.trim(), neededBy: b.neededBy, priority: b.priority,
        justification: b.justification.trim(), items, totalUSD: totalOf(items), requestedBy: { id: u.id, name: u.name, role: u.role }, createdAt: now, status, steps, updatedAt: now,
      };
      try { await insertRecord(c, 'requisitions', doc); } catch (e: any) { if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'That requisition was already submitted.'); throw e; }
      await audit(c, u, 'Submit Requisition', `${doc.number} "${doc.title}" for ${doc.department}: USD ${doc.totalUSD.toFixed(2)}, ${doc.priority}; now ${doc.status.toLowerCase()}`, 'Procurement');
    });
  }));

  app.post('/api/requisitions/:id/decision', auth, route(async req => {
    const u = (req as Req).user!;
    const decision = req.body?.decision;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (decision !== 'approve' && decision !== 'reject') throw new HttpError(400, 'Choose Approve or Reject.');
    if (note.length > 500) throw new HttpError(400, 'The note is too long.');
    if (decision === 'reject' && !note) throw new HttpError(400, 'Say why the requisition is rejected.');
    await write(pool, async c => {
      const r = await lockRequisition(c, req.params.id);
      // A screen that is behind must not decide a step that has already moved on
      if (req.body?.status && req.body.status !== r.status) throw new HttpError(409, `This requisition is now "${r.status}". Refresh and look again.`);
      const stage = stageOf(r.status);
      if (!stage) throw new HttpError(409, r.status === 'Flagged for clarification' ? 'This requisition is flagged and waiting for the requester to answer.' : `This requisition is already ${r.status.toLowerCase()}.`);
      if (r.requestedBy.id === u.id) throw new HttpError(403, 'You cannot approve your own requisition. Another person must.');
      if (!canDecide(u, r)) throw new HttpError(403, `This step is for the ${stage.label}.`);
      const now = new Date().toISOString();
      const step: RequisitionStep = { stage: stage.stage, decision: decision === 'approve' ? 'Approved' : 'Rejected', byId: u.id, byName: u.name, byRole: u.role, note, at: now };
      if (decision === 'approve') step.signature = signatureFor(await signingKey(pool), r, stage.stage, u.id, now);
      const next: Requisition = { ...r, steps: [...r.steps, step], status: decision === 'approve' ? afterApproval(r.status) : 'Rejected', updatedAt: now };
      await saveRequisition(c, next);
      await audit(c, u, decision === 'approve' ? 'Approve Requisition' : 'Reject Requisition', `${r.number} "${r.title}" (USD ${r.totalUSD.toFixed(2)}) ${decision === 'approve' ? 'approved' : 'rejected'} as ${stage.label}${note ? `: ${note}` : ''}; now ${next.status.toLowerCase()}`, 'Procurement');
    });
  }));

  // An approver flags a requisition to ask the requester something; it waits until the requester answers
  app.post('/api/requisitions/:id/flag', auth, route(async req => {
    const u = (req as Req).user!;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (!note) throw new HttpError(400, 'Write the question for the requester.');
    if (note.length > 500) throw new HttpError(400, 'The question is too long.');
    await write(pool, async c => {
      const r = await lockRequisition(c, req.params.id);
      if (req.body?.status && req.body.status !== r.status) throw new HttpError(409, `This requisition is now "${r.status}". Refresh and look again.`);
      const stage = stageOf(r.status);
      if (!stage) throw new HttpError(409, r.status === 'Flagged for clarification' ? 'This requisition is already flagged.' : `This requisition is already ${r.status.toLowerCase()}.`);
      if (r.requestedBy.id === u.id) throw new HttpError(403, 'You cannot flag your own requisition.');
      if (!canFlag(u, r)) throw new HttpError(403, `This step is for the ${stage.label}.`);
      const now = new Date().toISOString();
      const step: RequisitionStep = { stage: stage.stage, decision: 'Flagged', byId: u.id, byName: u.name, byRole: u.role, note, at: now };
      await saveRequisition(c, { ...r, steps: [...r.steps, step], status: 'Flagged for clarification', flaggedAt: stage.stage, updatedAt: now });
      await audit(c, u, 'Flag Requisition', `${r.number} "${r.title}" flagged by ${u.name} (${stage.label}) for ${r.requestedBy.name}: ${note}`, 'Procurement');
    });
  }));

  const cleanItems = (b: any) => b.items.map((l: any) => ({ description: l.description.trim(), quantity: l.quantity, unit: l.unit.trim(), unitCostUSD: l.unitCostUSD }));
  const withDetails = (r: Requisition, b: any): Requisition => ({
    ...r, title: b.title.trim(), department: b.department.trim(), neededBy: b.neededBy, priority: b.priority, justification: b.justification.trim(),
    items: cleanItems(b), totalUSD: totalOf(cleanItems(b)),
  });

  // The requester changes a requisition that no approver has approved yet
  app.post('/api/requisitions/:id/update', auth, route(async req => {
    const u = (req as Req).user!;
    const problem = requisitionProblem(req.body);
    if (problem) throw new HttpError(400, problem);
    await write(pool, async c => {
      const r = await lockRequisition(c, req.params.id);
      if (r.requestedBy.id !== u.id) throw new HttpError(403, 'Only the person who raised the requisition can change it.');
      if (!canEdit(u, r)) throw new HttpError(409, hasApproval(r) ? 'An approver has already approved it, so it can only be changed if it is flagged.' : `This requisition is ${r.status.toLowerCase()} and can no longer be changed.`);
      const changes = changedFields(r, req.body);
      if (!changes.length) throw new HttpError(400, 'Nothing was changed.');
      const now = new Date().toISOString();
      const next = withDetails(r, req.body);
      const step: RequisitionStep = { stage: stageOf(r.status)!.stage, decision: 'Edited', byId: u.id, byName: u.name, byRole: u.role, note: `Changed ${changes.join(', ')}`, at: now };
      await saveRequisition(c, { ...next, steps: [...r.steps, step], updatedAt: now });
      await audit(c, u, 'Edit Requisition', `${r.number} "${next.title}" changed by ${u.name} before approval: ${changes.join(', ')} (USD ${r.totalUSD.toFixed(2)} to ${next.totalUSD.toFixed(2)})`, 'Procurement');
    });
  }));

  // The requester answers the flag, and may change the requisition with the answer. A change voids the approvals given so far,
  // because those approvers approved something else; it then starts again from the first approver. Otherwise it goes back
  // to the step that asked, which approves or rejects.
  app.post('/api/requisitions/:id/clarify', auth, route(async req => {
    const u = (req as Req).user!;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (!note) throw new HttpError(400, 'Write your answer.');
    if (note.length > 500) throw new HttpError(400, 'The answer is too long.');
    const edits = req.body?.details;
    if (edits) { const problem = requisitionProblem(edits); if (problem) throw new HttpError(400, problem); }
    await write(pool, async c => {
      let r = await lockRequisition(c, req.params.id);
      if (r.status !== 'Flagged for clarification' || !r.flaggedAt) throw new HttpError(409, 'This requisition is not waiting for an answer.');
      if (!canClarify(u, r)) throw new HttpError(403, 'Only the person who raised the requisition can answer.');
      const asked = r.flaggedAt;
      const now = new Date().toISOString();
      const steps: RequisitionStep[] = [...r.steps];
      const changes = edits ? changedFields(r, edits) : [];
      let status = statusOfStage(asked);
      let restarted = false;
      if (changes.length) {
        r = withDetails(r, edits);
        steps.push({ stage: asked, decision: 'Edited', byId: u.id, byName: u.name, byRole: u.role, note: `Changed ${changes.join(', ')}`, at: now });
        if (hasApproval({ steps })) {
          for (let i = 0; i < steps.length; i++) if (steps[i].decision === 'Approved' && !steps[i].voided) steps[i] = { ...steps[i], voided: true };
          status = firstStatus(r.requestedBy.role); restarted = true;
        }
      }
      steps.push({ stage: asked, decision: 'Clarified', byId: u.id, byName: u.name, byRole: u.role, note, at: now });
      await saveRequisition(c, { ...r, steps, status, flaggedAt: undefined, updatedAt: now });
      await audit(c, u, 'Clarify Requisition', `${r.number} "${r.title}" answered by ${u.name}${changes.length ? ` with changes to ${changes.join(', ')}` : ''}; ${restarted ? 'earlier approvals voided, back to the start' : `back with the ${STAGES.find(x => x.stage === asked)!.label}`}: ${note}`, 'Procurement');
    });
  }));

  // Paying out an approved requisition: the Treasurer or Finance Manager records what was paid, how, and the reference
  app.post('/api/requisitions/:id/disburse', auth, route(async req => {
    const u = (req as Req).user!;
    await write(pool, async c => {
      const r = await lockRequisition(c, req.params.id);
      if (r.status !== 'Approved') throw new HttpError(409, r.status === 'Disbursed' || r.status === 'Acquitted' ? 'This requisition has already been paid out.' : 'Only an approved requisition can be paid out.');
      if (r.requestedBy.id === u.id) throw new HttpError(403, 'You cannot pay out your own requisition. Another person must.');
      if (approvedBy(u, r)) throw new HttpError(403, 'You approved this requisition, so someone else must pay it out.');
      if (!canDisburse(u, r)) throw new HttpError(403, 'Only the Treasurer or the Finance Manager can pay out a requisition.');
      const b = req.body || {};
      const problem = disbursementProblem(b, r.totalUSD);
      if (problem) throw new HttpError(400, problem);
      const now = new Date().toISOString();
      const disbursement = { amountUSD: b.amountUSD, method: b.method, reference: (b.reference || '').trim(), date: b.date, note: (b.note || '').trim(), byId: u.id, byName: u.name, byRole: u.role, at: now };
      await saveRequisition(c, { ...r, disbursement, status: 'Disbursed', updatedAt: now });
      await audit(c, u, 'Disburse Requisition', `${r.number} "${r.title}": USD ${disbursement.amountUSD.toFixed(2)} of the approved ${r.totalUSD.toFixed(2)} paid to ${r.requestedBy.name} by ${disbursement.method}${disbursement.reference ? ` (${disbursement.reference})` : ''} on ${disbursement.date}`, 'Procurement');
    });
  }));

  // Accounting for it: what was spent (with the receipts) and what was returned must add up to what was paid out
  app.post('/api/requisitions/:id/acquit', auth, route(async req => {
    const u = (req as Req).user!;
    await write(pool, async c => {
      const r = await lockRequisition(c, req.params.id);
      if (r.status !== 'Disbursed' || !r.disbursement) throw new HttpError(409, r.status === 'Acquitted' ? 'This requisition has already been acquitted.' : 'Only a requisition that has been paid out can be acquitted.');
      if (r.requestedBy.id === u.id) throw new HttpError(403, 'You cannot acquit your own requisition. Another person must.');
      if (!canAcquit(u, r)) throw new HttpError(403, 'Only the Treasurer or the Finance Manager can acquit a requisition.');
      const b = req.body || {};
      const problem = acquittalProblem(b, r.disbursement.amountUSD);
      if (problem) throw new HttpError(400, problem);
      const now = new Date().toISOString();
      const acquittal = { spentUSD: b.spentUSD, returnedUSD: b.returnedUSD, receipts: (b.receipts || '').trim(), note: (b.note || '').trim(), byId: u.id, byName: u.name, byRole: u.role, at: now };
      await saveRequisition(c, { ...r, acquittal, status: 'Acquitted', updatedAt: now });
      await audit(c, u, 'Acquit Requisition', `${r.number} "${r.title}": USD ${acquittal.spentUSD.toFixed(2)} spent, USD ${acquittal.returnedUSD.toFixed(2)} returned, of USD ${r.disbursement.amountUSD.toFixed(2)} paid out${acquittal.receipts ? `; receipts: ${acquittal.receipts}` : ''}`, 'Procurement');
    });
  }));

  app.post('/api/requisitions/:id/cancel', auth, route(async req => {
    const u = (req as Req).user!;
    await write(pool, async c => {
      const r = await lockRequisition(c, req.params.id);
      if (!canCancel(u, r)) throw new HttpError(403, r.status === 'Approved' || r.status === 'Rejected' || r.status === 'Cancelled' ? `This requisition is already ${r.status.toLowerCase()}.` : 'Only the person who raised a requisition can cancel it.');
      await saveRequisition(c, { ...r, status: 'Cancelled', updatedAt: new Date().toISOString() });
      await audit(c, u, 'Cancel Requisition', `${r.number} "${r.title}" cancelled by ${u.name}`, 'Procurement');
    });
  }));

  // ---- Shared data ----
  app.get('/api/state', auth, route(async req => {
    const c = await pool.getConnection();
    try {
      await c.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');
      const [[meta]] = await c.query<RowDataPacket[]>("SELECT v FROM meta WHERE k = 'rev'");
      // The role is part of the tag, so a role change also refreshes what the browser can see
      const rev = `${meta.v}:${req.user.role}`;
      if (req.query.since === rev) return { rev };

      const isAdmin = req.user.role === 'Admin';
      const [userRows] = await c.query<RowDataPacket[]>(isAdmin ? 'SELECT * FROM users ORDER BY name' : 'SELECT * FROM users WHERE id = ?', isAdmin ? [] : [req.user.id]);
      const [rows] = await c.query<RowDataPacket[]>("SELECT collection, id, data, version FROM records WHERE collection <> 'audits' ORDER BY seq");
      const [auditRows] = await c.query<RowDataPacket[]>("SELECT collection, id, data, version FROM records WHERE collection = 'audits' ORDER BY seq DESC LIMIT ?", [AUDIT_LIMIT]);

      const collections: Record<string, any[]> = {};
      const versions: Record<string, number> = {};
      for (const name of Object.keys(COLLECTIONS)) collections[name] = [];
      for (const r of [...rows, ...auditRows.reverse()]) {
        const doc = JSON.parse(r.data);
        // Only managers see everyone's audit trail; others see their own activity
        if (r.collection === 'audits' && !canAccess(req.user.role, 'auditlogs') && doc.userId !== req.user.id) continue;
        if (r.collection === 'expenses' && !canAccess(req.user.role, 'expenses')) continue;
        if (r.collection === 'requisitions' && !canSee(req.user, doc)) continue;
        if (r.collection === 'suppliers' && !canAccess(req.user.role, 'suppliers')) continue;
        if (r.collection === 'accountPayments' && !canAccess(req.user.role, 'accounts')) continue;
        // The tills need only the names to charge; contact details, credit limits and notes stay with management
        if (r.collection === 'customerAccounts' && !canAccess(req.user.role, 'accounts')) {
          if (!canAccess(req.user.role, 'pos')) continue;
          collections[r.collection].push({ id: doc.id, accountNumber: doc.accountNumber, name: doc.name, kind: doc.kind, status: doc.status, creditLimitUSD: 0, contactPerson: '', phone: '', email: '', address: '', taxNumber: '', paymentTerms: '', notes: '', createdBy: '', timestamp: doc.timestamp });
          versions[`${r.collection}/${r.id}`] = r.version;
          continue;
        }
        collections[r.collection].push(doc);
        versions[`${r.collection}/${r.id}`] = r.version;
      }
      for (const [name, cfg] of Object.entries(COLLECTIONS)) if (cfg.newestFirst) collections[name].reverse();

      const [resets] = isAdmin
        ? await c.query<RowDataPacket[]>('SELECT user_id AS userId, email, requested_at AS requestedAt FROM reset_requests ORDER BY requested_at DESC')
        : [[] as RowDataPacket[]];
      return { rev, me: req.user.id, users: userRows.map(publicUser), resetRequests: resets, collections, versions };
    } finally {
      await c.query('COMMIT');
      c.release();
    }
  }));

  app.post('/api/changes', auth, route(async req => {
    const { batchId, ops } = req.body || {};
    if (typeof batchId !== 'string' || batchId.length > 64 || !Array.isArray(ops) || ops.length > 3000) throw new HttpError(400, 'Invalid request');
    const versions = await write(pool, async c => {
      const [seen] = await c.query<RowDataPacket[]>('SELECT 1 FROM applied_batches WHERE batch_id = ?', [batchId]);
      if (!seen.length) {
        const withSale = (ops as Op[]).some(o => o.collection === 'orders' && o.type === 'insert');
        for (const op of ops as Op[]) await applyOp(c, req.user, op, withSale);
        await c.query('DELETE FROM applied_batches WHERE applied_at < ?', [Date.now() - 86_400_000]);
        await c.query('INSERT INTO applied_batches (batch_id, applied_at) VALUES (?, ?)', [batchId, Date.now()]);
      }
      const out: Record<string, number> = {};
      for (const op of ops as Op[]) {
        const [r] = await c.query<RowDataPacket[]>('SELECT version FROM records WHERE collection = ? AND id = ?', [op.collection, op.id]);
        if (r[0]) out[`${op.collection}/${op.id}`] = r[0].version;
      }
      return out;
    });
    return { versions };
  }));

  // ---- Client computers (they keep selling when the server cannot be reached, then send the sales here) ----
  app.post('/api/devices', auth, route(async req => {
    const name = String(req.body?.name || '').trim().slice(0, 120);
    if (!name) throw new HttpError(400, 'A computer name is needed.');
    const id = newId('DV');
    const secret = crypto.randomBytes(32).toString('hex');
    await write(pool, async c => {
      await c.query('INSERT INTO devices (id, name, secret_hash, enrolled_by, enrolled_at) VALUES (?, ?, ?, ?, ?)', [id, name, sha256(secret), req.user.name, new Date().toLocaleString()]);
      await audit(c, req.user, 'Enrol Client Computer', `${name} can now send sales recorded offline (signed in as ${req.user.name})`);
    });
    return { id, secret };
  }));

  // A till asks before it rings up a charge, so the cashier learns about a credit limit or a held account before the receipt prints.
  // The sale is checked again when it is saved.
  app.post('/api/accounts/:id/check', auth, route(async req => {
    if (!canAccess(req.user.role, 'pos')) throw new HttpError(403, 'Your role cannot use the Point of Sale.');
    const amount = Number(req.body?.amountUSD);
    if (!(amount > 0) || !Number.isFinite(amount)) throw new HttpError(400, 'There is nothing to charge to the account.');
    await write(pool, async c => {
      const account = await readRecord<CustomerAccount>(c, 'customerAccounts', String(req.params.id));
      const problem = chargeProblem(account, account ? await accountBalance(c, account.id) : 0, amount);
      if (problem) throw new HttpError(409, problem);
    });
  }));

  app.get('/api/devices', auth, adminOnly, route(async () => {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT id, name, enrolled_by AS enrolledBy, enrolled_at AS enrolledAt, last_seen AS lastSeen FROM devices ORDER BY enrolled_at DESC');
    return { devices: rows };
  }));

  app.delete('/api/devices/:id', auth, adminOnly, route(async req => {
    await write(pool, async c => {
      const [rows] = await c.query<RowDataPacket[]>('SELECT name FROM devices WHERE id = ?', [req.params.id]);
      if (!rows[0]) throw new HttpError(404, 'That computer is not enrolled.');
      await c.query('DELETE FROM devices WHERE id = ?', [req.params.id]);
      await audit(c, req.user, 'Remove Client Computer', `${rows[0].name} can no longer send offline sales`);
    });
  }));

  // The client computer proves who it is with its own secret, and says which signed-in person made each change
  app.post('/api/offline/sync', route(async req => {
    const deviceId = String(req.get('x-device-id') || ''), secret = String(req.get('x-device-secret') || '');
    const [devs] = await pool.query<RowDataPacket[]>('SELECT name, secret_hash FROM devices WHERE id = ?', [deviceId]);
    const given = Buffer.from(sha256(secret));
    if (!devs[0] || !crypto.timingSafeEqual(given, Buffer.from(devs[0].secret_hash))) throw new HttpError(401, 'This computer is not enrolled. Sign in once while connected.');
    const deviceName: string = devs[0].name;
    const { userId, entries } = req.body || {};
    if (typeof userId !== 'string' || !Array.isArray(entries) || entries.length > 200) throw new HttpError(400, 'Invalid request');
    const [urows] = await pool.query<RowDataPacket[]>('SELECT * FROM users WHERE id = ?', [userId]);
    if (!urows[0]) throw new HttpError(400, 'That person no longer exists.');
    const user: SessionUser & { status: string } = {
      id: urows[0].id, name: urows[0].name, email: urows[0].email, role: urows[0].role, status: urows[0].status,
      posTerminals: terminalList(urows[0].pos_terminals), tokenHash: '',
    };
    await pool.query('UPDATE devices SET last_seen = ? WHERE id = ?', [new Date().toLocaleString(), deviceId]);

    const results: OfflineResult[] = [];
    for (const entry of entries as OfflineEntry[]) {
      const notes: string[] = [];
      try {
        if (typeof entry?.batchId !== 'string' || entry.batchId.length > 64) throw new HttpError(400, 'Invalid request');
        await write(pool, async c => {
          const [seen] = await c.query<RowDataPacket[]>('SELECT 1 FROM applied_batches WHERE batch_id = ?', [entry.batchId]);
          if (seen.length) return;
          if (entry.kind === 'changes' && Array.isArray(entry.ops) && entry.ops.length <= 500) {
            for (const op of entry.ops) await applyOfflineOp(c, user, deviceName, op, notes);
            const sales = entry.ops.filter(o => o.collection === 'orders' && o.type === 'insert').length;
            if (sales) await audit(c, user, 'Offline Sales Synced', `${sales} sale(s) recorded offline on ${deviceName} reached the server${notes.length ? `; ${notes.length} to check: ${notes.join(' ')}` : ''}`, 'Sales');
          } else if (entry.kind === 'closeSession' && typeof entry.sessionId === 'string') {
            try { await closePosSession(c, user, entry.sessionId, entry.body); } catch (e) {
              if (!(e instanceof HttpError)) throw e;
              notes.push(`The till was closed offline on ${deviceName} but the server could not close it: ${e.message}`);
              await audit(c, user, 'Offline Close Not Applied', notes[notes.length - 1], 'Sales');
            }
          } else throw new HttpError(400, 'Invalid request');
          await c.query('DELETE FROM applied_batches WHERE applied_at < ?', [Date.now() - 86_400_000]);
          await c.query('INSERT INTO applied_batches (batch_id, applied_at) VALUES (?, ?)', [entry.batchId, Date.now()]);
        });
        results.push({ batchId: entry.batchId, status: notes.length ? 'flagged' : 'applied', notes });
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        results.push({ batchId: String(entry?.batchId), status: 'rejected', notes: [e.message] });
      }
    }
    return { results };
  }));

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));
  // What a QR on a requisition opens. No sign-in: anyone holding the printout can check it.
  app.get('/verify/:id/:stage/:code', route(async (req, res) => {
    const { id, stage, code } = req.params;
    const [rows] = await pool.query<RowDataPacket[]>("SELECT data FROM records WHERE collection = 'requisitions' AND id = ?", [id]);
    const r = rows[0] ? (JSON.parse(rows[0].data) as Requisition) : null;
    const same = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
    // An approval given before the requester changed the requisition is still genuine, but it no longer stands
    const step = r?.steps.find(x => x.stage === stage && x.decision === 'Approved' && !!x.signature && same(x.signature, code));
    const expected = r && step && !step.voided ? signatureFor(await signingKey(pool), r, step.stage, step.byId, step.at) : '';
    const ok = !!r && !!step && (!!step.voided || same(code, expected));
    const who = step ? `Approved as <b>${esc(STAGES.find(x => x.stage === step.stage)!.label)}</b> by <b>${esc(step.byName)}</b> (${esc(step.byRole)})</p><p style="margin:.25rem 0">on ${esc(new Date(step.at).toUTCString())}` : '';
    if (!ok || !r || !step) { res.status(404).type('html').send(verifyPage(false, '<p>This code does not match any approval on record. Do not rely on the document it came from.</p>')); return; }
    res.status(200).type('html').send(step.voided
      ? verifyPage(false, `<p style="margin:.25rem 0"><b>Superseded.</b> The signature is genuine, but the requisition ${esc(r.number)} was changed afterwards and this approval no longer stands.</p><p style="margin:.25rem 0">${who}</p>`)
      : verifyPage(true, `<p style="margin:.25rem 0">Requisition <b>${esc(r.number)}</b>, USD ${esc(r.totalUSD.toFixed(2))}</p><p style="margin:.25rem 0">${who}</p><p style="margin:.25rem 0;font-size:.8rem;color:#64748b">Requisition status now: ${esc(r.status)}. Signature ${esc(step.signature!)}</p>`));
  }));

  app.use(express.static(staticDir));
  app.get('*', (_req, res) => res.sendFile(path.join(staticDir, 'index.html')));

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err instanceof HttpError ? err.status : err.status || 500;
    if (status >= 500) console.error(new Date().toISOString(), err);
    res.status(status).json({ error: status >= 500 ? 'The server could not complete the request.' : err.message });
  });

  return app;
}
