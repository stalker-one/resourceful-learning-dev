/**
 * Who may do what with worksheets, and how many a plan gets per calendar month.
 *
 * Quotas count generations the caller started this month (UTC), failed ones excluded; platform
 * and school admins are exempt. Limits come from `WORKSHEET_QUOTAS` (JSON by plan key) with the
 * defaults below. A free / non-subscribed account cannot generate at all (#887) — they are asked
 * to subscribe rather than spending a free allowance or hitting the model.
 *
 * Every paid plan gets 50 a month, per account (a school's teachers each get their own 50); the
 * team's Insider plan is unlimited (#966). A trial is the plan being trialled, so it gets that
 * plan's allowance. A paid plan missing from the table gets the paid allowance, never the free 0 —
 * that fallback is what left Teacher, School and Insider accounts with nothing.
 */

import type { EngineRole, EngineUserContext } from '../../core/engineGateway/index.js';
import { AppError } from '../../core/errors/index.js';
import { Worksheet, type WorksheetDoc } from './model.js';

/** What a paid plan gets when the table does not name it. */
export const PAID_DEFAULT_QUOTA = 50;

export const DEFAULT_QUOTAS: Record<string, number> = {
  free: 0,
  'one-subject': PAID_DEFAULT_QUOTA,
  'full-access': PAID_DEFAULT_QUOTA,
  'family-access': PAID_DEFAULT_QUOTA,
  'teacher-individual': PAID_DEFAULT_QUOTA,
  'school-pro-teacher': PAID_DEFAULT_QUOTA,
};

/** Plans with no monthly cap, unless `WORKSHEET_QUOTAS` gives them one. */
export const UNLIMITED_PLANS: ReadonlySet<string> = new Set(['insider']);

const SUBSCRIBE_MESSAGE = 'Please subscribe to a package to generate the worksheet.';

const EXEMPT_ROLES: ReadonlySet<EngineRole> = new Set<EngineRole>(['platform_admin', 'school_admin']);
const ASSIGNER_ROLES: ReadonlySet<EngineRole> = new Set<EngineRole>(['teacher', 'parent', 'school_admin', 'platform_admin']);

export type QuotaStatus = {
  limit: number | null;
  used: number;
  remaining: number | null;
  resetsAt: string;
  plan: string;
};

export function monthWindow(now = new Date()): { start: Date; end: Date } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start, end };
}

export function quotaLimit(user: EngineUserContext, overrides?: Record<string, number>): { limit: number | null; plan: string } {
  const plan = user.plan ?? 'free';
  if (EXEMPT_ROLES.has(user.role)) return { limit: null, plan };
  const table = { ...DEFAULT_QUOTAS, ...(overrides ?? {}) };
  if (table[plan] !== undefined) return { limit: table[plan], plan };
  if (UNLIMITED_PLANS.has(plan)) return { limit: null, plan };
  return { limit: plan === 'free' ? 0 : PAID_DEFAULT_QUOTA, plan };
}

export async function quotaStatus(user: EngineUserContext, overrides?: Record<string, number>, now = new Date()): Promise<QuotaStatus> {
  const { limit, plan } = quotaLimit(user, overrides);
  const { start, end } = monthWindow(now);
  const used = await Worksheet.countDocuments({
    ownerId: user.userId,
    status: { $ne: 'failed' },
    createdAt: { $gte: start, $lt: end },
  });
  return { limit, used, remaining: limit === null ? null : Math.max(0, limit - used), resetsAt: end.toISOString(), plan };
}

/**
 * Throws when this account may not generate: free / no package → 402 `PLAN_REQUIRED`;
 * a paid plan that has used this month's allowance → 429 `WORKSHEET_QUOTA_EXCEEDED`.
 */
export async function assertWithinQuota(user: EngineUserContext, overrides?: Record<string, number>): Promise<QuotaStatus> {
  const status = await quotaStatus(user, overrides);
  if (status.plan === 'free') {
    throw new AppError('PLAN_REQUIRED', 402, SUBSCRIBE_MESSAGE, {
      feature: 'worksheet-builder',
      plan: status.plan,
      plans: ['one-subject', 'family-access', 'teacher-individual', 'school-pro-teacher'],
    });
  }
  if (status.limit !== null && status.used >= status.limit) {
    throw new AppError('WORKSHEET_QUOTA_EXCEEDED', 429, `Monthly worksheet allowance reached (${status.limit} on the ${status.plan} plan)`, {
      limit: status.limit,
      used: status.used,
      resetsAt: status.resetsAt,
      plan: status.plan,
    });
  }
  return status;
}

export function isOwner(doc: WorksheetDoc, user: EngineUserContext): boolean {
  return doc.ownerId === user.userId || user.role === 'platform_admin';
}

export function isAssignee(doc: WorksheetDoc, user: EngineUserContext): boolean {
  return doc.assignments.some((a) => a.studentId === user.userId);
}

/** Owner and platform admins see everything; an assigned learner sees the worksheet (not answers). */
export function canRead(doc: WorksheetDoc, user: EngineUserContext): boolean {
  return isOwner(doc, user) || isAssignee(doc, user);
}

export function canReadAnswers(doc: WorksheetDoc, user: EngineUserContext): boolean {
  return isOwner(doc, user);
}

/**
 * Serialisation options that keep one learner from reading another's assignment (#634).
 *
 * Nothing for the owner and for a `platform_admin` — a teacher needs the whole class. For anyone
 * else who can read the worksheet, and that is only ever a learner it was set for, the row is
 * narrowed to their own, so a classmate's id, due date and the teacher's message to them stay
 * where they belong.
 */
export function assignmentView(
  doc: WorksheetDoc,
  user: EngineUserContext,
): { forStudentId?: string } {
  return isOwner(doc, user) ? {} : { forStudentId: user.userId };
}

export function canAssign(user: EngineUserContext): boolean {
  return ASSIGNER_ROLES.has(user.role);
}
