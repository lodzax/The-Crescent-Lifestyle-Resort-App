import { getLastActivity, readStoredToken } from './auth';

// Thin wrapper around the server API. status 0 means the server could not be reached.
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// The client agent (the Crescent client installed on this computer) says in every answer whether the server is
// reachable. Without it, from the server's own address, there is nothing to report.
export interface AgentState { mode: 'online' | 'offline' | 'syncing' | null; queued: number }
let agent: AgentState = { mode: null, queued: 0 };
const listeners = new Set<() => void>();
export const getAgentState = () => agent;
export const subscribeAgent = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function noteAgent(res: Response) {
  const mode = res.headers.get('x-crescent-mode');
  if (!mode) return;
  const next: AgentState = { mode: mode as AgentState['mode'], queued: Number(res.headers.get('x-crescent-queued')) || 0 };
  if (next.mode !== agent.mode || next.queued !== agent.queued) { agent = next; listeners.forEach(fn => fn()); }
}

export async function api<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const token = readStoredToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const last = getLastActivity();
  if (last) headers['X-Idle-Ms'] = String(Math.max(0, Date.now() - last));
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(`/api${url}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check the network connection.');
  }
  noteAgent(res);
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    // 502-504 come from a proxy in front of a stopped server
    const status = res.status >= 502 && res.status <= 504 ? 0 : res.status;
    throw new ApiError(status, data?.error || 'Cannot reach the server. Check the network connection.');
  }
  return data as T;
}

// Runs a request and returns its error message, or null on success (what the forms want)
export const attempt = (p: Promise<unknown>): Promise<string | null> => p.then(() => null, (e: Error) => e.message);
