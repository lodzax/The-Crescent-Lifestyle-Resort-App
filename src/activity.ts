import { AppUser, AuditLog } from './types';

const REAL_USER_ID = /^USR-\d+$/;

// Entries are attributed by user id. Older log entries (written before sign-in existed) carry a placeholder id,
// so those fall back to matching the recorded name. Entries made as "<Role> Clearance" belong to no individual.
export const isActionOf = (log: AuditLog, user: AppUser): boolean =>
  log.userId === user.id || (!REAL_USER_ID.test(log.userId) && log.userName === user.name);

export const activityFor = (audits: AuditLog[], user: AppUser): AuditLog[] =>
  audits
    .filter(l => isActionOf(l, user))
    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
