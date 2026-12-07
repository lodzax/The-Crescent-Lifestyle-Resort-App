// Browser-side session helpers. Passwords are checked and hashed only by the server
// (browsers on a plain-HTTP LAN address do not offer the crypto APIs anyway).

export const MIN_PASSWORD_LENGTH = 8;
const SESSION_KEY = 'crescent_session';
const EXPIRED_KEY = 'crescent_session_expired';

export const passwordProblem = (pw: string): string =>
  pw.length < MIN_PASSWORD_LENGTH ? `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` : '';

// Returns the saved session token, or null when there is none or it sat idle past the timeout (e.g. closed laptop, reload)
export const loadSessionToken = (): string | null => {
  try {
    const token = sessionStorage.getItem(SESSION_KEY);
    if (!token) return null;
    const last = getLastActivity();
    if (!last || Date.now() - last >= IDLE_TIMEOUT_MS) {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.setItem(EXPIRED_KEY, '1');
      return null;
    }
    return token;
  } catch { return null; }
};
export const readStoredToken = (): string | null => {
  try { return sessionStorage.getItem(SESSION_KEY); } catch { return null; }
};
export const consumeExpiredNotice = (): boolean => {
  try { const v = sessionStorage.getItem(EXPIRED_KEY) === '1'; sessionStorage.removeItem(EXPIRED_KEY); return v; } catch { return false; }
};
export const saveSessionToken = (token: string | null) => {
  try { token ? sessionStorage.setItem(SESSION_KEY, token) : sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
};

// ---- Inactivity timeout ----
export const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // sign out after 15 minutes without activity
export const IDLE_WARNING_MS = 60 * 1000;      // warn during the final minute
const ACTIVITY_KEY = 'crescent_last_activity';

export const getLastActivity = (): number => {
  try { return parseInt(sessionStorage.getItem(ACTIVITY_KEY) || '', 10) || 0; } catch { return 0; }
};
export const touchActivity = (at = Date.now()) => {
  try { sessionStorage.setItem(ACTIVITY_KEY, String(at)); } catch { /* ignore */ }
};
export const clearActivity = () => {
  try { sessionStorage.removeItem(ACTIVITY_KEY); } catch { /* ignore */ }
};
