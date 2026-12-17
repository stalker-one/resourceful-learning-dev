import type { Request } from 'express';
import User from '../../legacy/models/User.js';
import { resolveSubscriptionAccess } from '../../legacy/utils/complimentaryAccess.js';
import type { EngineRole, EngineUserContext } from './types.js';

/**
 * The engine user context for the signed-in learner, or undefined when nobody is signed in.
 *
 * The legacy `student_token` only carries `{ id, email }`, so role and plan come from the User
 * document (one lookup, memoised on the request). School scoping lands with #30; until then
 * every user belongs to the default school. The unified session (#28) replaces this helper.
 */
export async function engineUserFor(req: Request): Promise<EngineUserContext | undefined> {
  const student = req.student;
  if (!student?.id) return undefined;
  const memo = req as Request & { engineUser?: EngineUserContext | null };
  if (memo.engineUser !== undefined) return memo.engineUser ?? undefined;

  const user = await User.findById(student.id)
    .select('email role isOwner familyOwnerId hasActiveSubscription subscriptionPlan subscriptionSubject subscriptionExpiresAt')
    .lean();
  if (!user) {
    memo.engineUser = null;
    return undefined;
  }
  const access = await resolveSubscriptionAccess(user, { User });
  const context: EngineUserContext = {
    userId: student.id,
    role: engineRole((user as { role?: string }).role),
    schoolId: 'default',
    ...(access.hasActiveSubscription && access.plan ? { plan: access.plan } : {}),
    ...(access.hasActiveSubscription && access.subject ? { subject: access.subject } : {}),
  };
  memo.engineUser = context;
  return context;
}

/** Legacy `User.role` values → the engine's role vocabulary. */
export function engineRole(role: string | undefined): EngineRole {
  switch (role) {
    case 'teacher':
    case 'parent':
    case 'school_admin':
    case 'platform_admin':
      return role;
    case 'admin':
      return 'platform_admin';
    default:
      return 'student';
  }
}
