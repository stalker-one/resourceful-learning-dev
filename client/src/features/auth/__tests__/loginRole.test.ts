import { describe, expect, it } from 'vitest';
import { loginRoleQueryValue, persistLoginRole, readPersistedLoginRole } from '../loginRole';

describe('loginRole persistence', () => {
  it('reads role from the query string first', () => {
    expect(readPersistedLoginRole('parent')).toBe('parent');
    expect(readPersistedLoginRole('school')).toBe('school_admin');
  });

  it('falls back to session storage', () => {
    sessionStorage.clear();
    persistLoginRole('teacher');
    expect(readPersistedLoginRole(null)).toBe('teacher');
  });

  it('maps roles for URL params', () => {
    expect(loginRoleQueryValue('school_admin')).toBe('school');
    expect(loginRoleQueryValue('student')).toBeNull();
  });
});
