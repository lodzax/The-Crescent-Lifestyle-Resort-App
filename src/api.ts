import { getLastActivity, readStoredToken } from './auth';

// Thin wrapper around the server API. status 0 means the server could not be reached.
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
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
