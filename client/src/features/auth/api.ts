import { announceAuthChange } from '../../core/session';
import { resetLearnerCurriculum } from '../../utils/learnerCurriculum';
import { authLogin, authRegister } from '../../utils/api.js';
import type { FieldError, LearnerRole, LoginRole } from './types';

type ValidationIssue = { path?: string; message?: string };

function errorDetails(err: unknown): { issues?: ValidationIssue[] } | undefined {
  if (!err || typeof err !== 'object' || !('details' in err)) return undefined;
  const details = (err as { details?: unknown }).details;
  if (!details || typeof details !== 'object') return undefined;
  return details as { issues?: ValidationIssue[] };
}

/** Map `body.password` (and friends) from `VALIDATION_ERROR` into form field errors (#776). */
export function validationFieldErrors(err: unknown): FieldError[] {
  const issues = errorDetails(err)?.issues;
  if (!Array.isArray(issues)) return [];
  return issues
    .filter((issue) => issue && typeof issue.message === 'string' && issue.message.trim())
    .map((issue) => {
      const parts = String(issue.path || '').split('.').filter(Boolean);
      const field = parts[parts.length - 1] || '';
      return { field, message: String(issue.message).trim() };
    });
}

export function errorMessage(err: unknown, fallback: string): string {
  const fields = validationFieldErrors(err);
  if (fields.length === 1) return fields[0].message;
  if (fields.length > 1) return 'Please fix the highlighted fields.';
  if (err instanceof Error && err.message && err.message !== 'Request validation failed') {
    return err.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function errorCode(err: unknown): string {
  if (!err || typeof err !== 'object' || !('code' in err)) return '';
  return String((err as { code?: unknown }).code || '');
}

function errorStatus(err: unknown): number {
  if (!err || typeof err !== 'object' || !('status' in err)) return 0;
  return Number((err as { status?: unknown }).status) || 0;
}

/**
 * Split API failures into field highlights vs account-level messages so the form can paint the
 * broken control red and stop dressing rate limits up as “fix the following” (#778).
 */
export function classifySignupError(err: unknown): { fields: FieldError[]; formError: string } {
  const validation = validationFieldErrors(err);
  if (validation.length) return { fields: validation, formError: '' };

  const code = errorCode(err);
  const message = errorMessage(err, 'Signup failed');
  const status = errorStatus(err);

  if (code === 'EMAIL_IN_USE') {
    return { fields: [{ field: 'email', message }], formError: '' };
  }
  if (code === 'DISPLAY_NAME_IN_USE' || code === 'DISPLAY_NAME_INVALID') {
    return { fields: [{ field: 'displayName', message }], formError: '' };
  }
  if (code === 'TOO_MANY_REQUESTS' || status === 429) {
    return {
      fields: [],
      formError:
        message ||
        'Too many accounts have been created from this network. Please try again in about an hour.',
    };
  }
  return { fields: [], formError: message };
}

/**
 * One sign-in for every role (ADR-0004). The admin console used to have its own endpoint; the
 * session it needs now comes from the same login, so the only difference left is the page the
 * learner lands on afterwards.
 */
export async function loginWithCurrentApi(email: string, password: string, role: LoginRole): Promise<void> {
  await authLogin(email, password, role === 'admin' ? undefined : role);
  // Wait until /api/auth/me has landed in SessionProvider before the page navigates.
  await announceAuthChange();
}

/** Current individual register payload — name, email, password, role only. */
export async function registerWithCurrentApi(
  name: string,
  email: string,
  password: string,
  role: LearnerRole | 'school_admin',
  extras: { schoolName?: string; displayName?: string; ref?: string; aff?: string } | string = {},
): Promise<void> {
  const payload = typeof extras === 'string' ? { displayName: extras } : extras;
  await authRegister(name, email, password, role, payload);
  // A previous child's year in this browser must not skip onboarding for a brand-new student (#776).
  if (role === 'student') resetLearnerCurriculum();
  await announceAuthChange();
}

// `forgot-password` and `reset-password` are gone from this list: both screens talk to the
// server now (#883), and leaving them here is an invitation to wire a real page to a stub again.
export type PendingAuthAction = 'school-signup' | 'verify-email' | 'google' | 'apple' | 'microsoft';

/** Screens that land in Sprint 2 — no current endpoint is called. */
export function pendingSprint2(action: PendingAuthAction): { pending: true } {
  void action;
  return { pending: true };
}
