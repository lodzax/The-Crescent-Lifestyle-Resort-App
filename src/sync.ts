import { api, ApiError } from './api';
import { AppUser, PasswordResetRequest } from './types';
import { uid } from './utils';

// Keeps the browser in step with the server database.
// Local changes are sent as one atomic batch per user action; other computers' changes arrive by polling.

export type Collection = 'bookings' | 'inventory' | 'posItems' | 'posDeleted' | 'orders' | 'staff' | 'invoices' | 'notifications' | 'audits' | 'settings' | 'goodsReceived' | 'quotations' | 'posSessions' | 'expenses' | 'stockIssues' | 'suppliers' | 'customerAccounts' | 'accountPayments' | 'stockCounts' | 'requisitions';

export interface Snapshot {
  rev: string;
  me: string;
  users: AppUser[];
  resetRequests: PasswordResetRequest[];
  collections: Record<Collection, any[]>;
  versions: Record<string, number>;
}

interface Op { type: 'insert' | 'update' | 'delete'; collection: Collection; id: string; data?: any; before?: any }

interface Handlers {
  onSnapshot: (s: Snapshot) => void;
  onConnection: (connected: boolean) => void;
  onRejected: (message: string) => void; // the server refused a change; the screen is then reloaded from it
  onSignedOut: () => void;
}

const DELETABLE: Collection[] = ['posItems', 'posDeleted'];
const NEWEST_FIRST: Collection[] = ['bookings', 'inventory', 'orders', 'staff', 'invoices', 'notifications', 'audits', 'goodsReceived', 'quotations', 'expenses', 'requisitions', 'stockIssues', 'suppliers', 'customerAccounts', 'accountPayments', 'stockCounts'];

export function createSync(handlers: Handlers) {
  let known = new Map<string, any>(); // "collection/id" -> record as the server (or our queued change) has it
  let versions: Record<string, number> = {};
  let rev = '';
  let pending = new Map<string, Op>();
  let batch: { batchId: string; ops: Op[] } | null = null; // being sent (or waiting to be retried)
  let sending = false;
  let scheduled = false;
  let generation = 0; // bumps on every local change so a stale poll response is thrown away
  let stopped = false;

  const busy = () => pending.size > 0 || batch !== null;

  const queue = (op: Op) => {
    const key = `${op.collection}/${op.id}`;
    const earlier = pending.get(key);
    if (earlier?.type === 'insert' && op.type === 'update') pending.set(key, { ...earlier, data: op.data });
    else if (earlier?.type === 'insert' && op.type === 'delete') pending.delete(key);
    else if (earlier?.type === 'update' && op.type === 'update') pending.set(key, { ...op, before: earlier.before });
    else pending.set(key, op);
    if (op.type === 'delete') known.delete(key); else known.set(key, op.data);
    generation++;
    if (!scheduled) { scheduled = true; queueMicrotask(() => { scheduled = false; void flush(); }); }
  };

  async function flush(): Promise<void> {
    if (sending || stopped) return;
    if (!batch) {
      if (pending.size === 0) return;
      batch = { batchId: uid('BT'), ops: [...pending.values()] };
      pending = new Map();
    }
    sending = true;
    try {
      const ops = batch.ops.map(o => ({ ...o, version: versions[`${o.collection}/${o.id}`] }));
      const res = await api<{ versions: Record<string, number> }>('POST', '/changes', { batchId: batch.batchId, ops });
      Object.assign(versions, res.versions);
      batch = null;
      sending = false;
      handlers.onConnection(true);
      if (pending.size) return flush();
      await refresh(true);
    } catch (e) {
      sending = false;
      const status = e instanceof ApiError ? e.status : 0;
      if (status === 401) return handlers.onSignedOut();
      if (status === 0 || status >= 500) {
        handlers.onConnection(false);
        setTimeout(() => void flush(), 3000); // same batchId, so a retry is never applied twice
        return;
      }
      batch = null;
      pending = new Map();
      handlers.onRejected((e as Error).message);
      await refresh(true);
    }
  }

  async function refresh(force = false): Promise<void> {
    if (stopped || busy()) return;
    const startedAt = generation;
    try {
      const s = await api<Snapshot | { rev: string }>('GET', `/state?since=${force ? '' : encodeURIComponent(rev)}`);
      handlers.onConnection(true);
      if (stopped || busy() || generation !== startedAt || !('collections' in s)) return;
      rev = s.rev;
      versions = s.versions;
      known = new Map();
      for (const [name, list] of Object.entries(s.collections)) for (const doc of list) known.set(`${name}/${doc.id}`, doc);
      handlers.onSnapshot(s);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) handlers.onSignedOut();
      else handlers.onConnection(false);
    }
  }

  return {
    refresh,
    // Records whatever differs between a collection's new contents and what the server has
    save(collection: Collection, list: any[]) {
      const ordered = NEWEST_FIRST.includes(collection) ? [...list].reverse() : list;
      for (const doc of ordered) {
        const key = `${collection}/${doc.id}`;
        const before = known.get(key);
        if (before === undefined) queue({ type: 'insert', collection, id: doc.id, data: doc });
        else if (JSON.stringify(before) !== JSON.stringify(doc)) queue({ type: 'update', collection, id: doc.id, data: doc, before });
      }
      // Only menu entries are ever deleted; elsewhere a missing record is just an out-of-date list
      if (!DELETABLE.includes(collection)) return;
      const ids = new Set(list.map(d => d.id));
      for (const key of [...known.keys()]) {
        const [name, id] = [key.slice(0, key.indexOf('/')), key.slice(key.indexOf('/') + 1)];
        if (name === collection && !ids.has(id)) queue({ type: 'delete', collection, id });
      }
    },
    // An explicit delete, for the few records that may be removed one at a time
    remove(collection: Collection, id: string) {
      queue({ type: 'delete', collection, id });
    },
    add(collection: Collection, doc: { id: string }) {
      queue({ type: 'insert', collection, id: doc.id, data: doc });
    },
    hasUnsaved: busy,
    stop() { stopped = true; },
  };
}

export type Sync = ReturnType<typeof createSync>;
