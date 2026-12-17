import { isSafeNext, landingFor } from '../../core/session';
import { needsLearnerOnboarding } from '../../utils/learnerCurriculum';
import type { LoginRole, SignupMode } from './types';

/** Hubs that belong to another role — never honour these as `?next=` for a student (#776). */
const NON_STUDENT_PREFIXES = ['/parent', '/teacher', '/school', '/admin'];

function onboardingPath(next: string): string {
  const params = new URLSearchParams();
  if (next) params.set('next', next);
  const qs = params.toString();
  return qs ? `/onboarding?${qs}` : '/onboarding';
}

/**
 * Same-origin `?next=` that fits this role. Students must not resume a parent/teacher/school/
 * admin URL left over from the previous session (e.g. `/login?next=/parent` → signup as student).
 */
export function nextForRole(role: LoginRole, next: string): string {
  if (!isSafeNext(next) || next === '/') return '';
  if (role === 'student' && NON_STUDENT_PREFIXES.some((prefix) => next === prefix || next.startsWith(`${prefix}/`))) {
    return '';
  }
  return next;
}

/** Admin → dashboard; learners → a safe in-app `?next=` when there is one, otherwise their role landing page. */
export function loginDestination(role: LoginRole, next: string): string {
  if (role === 'admin') return '/admin/dashboard';
  const safeNext = nextForRole(role, next);
  if (role === 'student' && needsLearnerOnboarding()) {
    return onboardingPath(safeNext);
  }
  if (safeNext) return safeNext;
  return landingFor(role);
}

export function parseLoginRole(value: string | null): LoginRole {
  if (value === 'admin' || value === 'teacher' || value === 'parent' || value === 'student' || value === 'school_admin') {
    return value;
  }
  if (value === 'school') return 'school_admin';
  return 'student';
}

export function parseSignupMode(value: string | null): SignupMode {
  return value === 'school' ? 'school' : 'individual';
}

export function withSearch(path: string, search: string): string {
  if (!search || search === '?') return path;
  return `${path}${search.startsWith('?') ? search : `?${search}`}`;
}
