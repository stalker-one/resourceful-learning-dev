import type { LoginRole } from './types';
import { parseLoginRole } from './redirect';

const STORAGE_KEY = 'rl.loginRole';

export function readPersistedLoginRole(queryRole: string | null): LoginRole {
  const fromQuery = parseLoginRole(queryRole);
  if (queryRole) return fromQuery;
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (stored) return parseLoginRole(stored);
  } catch {
    /* ignore */
  }
  return 'student';
}

export function persistLoginRole(role: LoginRole): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, role);
  } catch {
    /* ignore */
  }
}

export function loginRoleQueryValue(role: LoginRole): string | null {
  if (role === 'student' || role === 'admin') return null;
  if (role === 'school_admin') return 'school';
  return role;
}
