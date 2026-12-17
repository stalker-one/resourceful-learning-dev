/**
 * The legacy routes' half of the one-subject rule.
 *
 * The tools go through `assertSubjectAllowed`, which has an `EngineUserContext` and the hub's
 * numeric subject ids to work with. The legacy Skill Quest and quiz routes have neither: they
 * have a Mongo subject key and the raw `student_token`. This is the same decision for them, in
 * one place, so a route cannot quietly disagree with the tools about who may read what (#562).
 */

import type { Request, Response } from 'express';
import User from '../../legacy/models/User.js';
import { canonicalQuizSubject } from '../../legacy/utils/canonicalSubject.js';
import { resolveSubscriptionAccess } from '../../legacy/utils/complimentaryAccess.js';
import { subjectVerdict } from './subjects.js';

/** The plans that lift the restriction, for the client to offer. */
export const UNLOCKING_PLANS = ['full-access', 'family-access'];

/**
 * Refuse a read the learner's plan does not cover, and say so in the shape the plan gate uses.
 *
 * Returns `true` when it has answered the request, so the caller stops. Science covers Physics,
 * Chemistry and Biology, which is why the key is canonicalised before it is compared, and an
 * unknown subject is let through — the server has nothing to hide behind a subject it cannot
 * name, and the page will fail for its own reasons a moment later.
 */
export async function refuseWrongSubject(
  req: Request,
  res: Response,
  subjectKey: string | undefined,
): Promise<boolean> {
  const id = (req as Request & { student?: { id?: string } }).student?.id;
  if (!id) return false;
  const user = await User.findById(id).lean();
  if (!user) return false;

  const access = await resolveSubscriptionAccess(user, { User });
  if (subjectVerdict(access.plan, access.subject, subjectKey) !== 'wrong-subject') return false;

  res.status(402).json({
    code: 'PLAN_REQUIRED',
    message: `Your plan only includes ${access.subject}. Upgrade to Full Access to unlock all subjects.`,
    details: {
      subject: canonicalQuizSubject(subjectKey ?? ''),
      allowed: access.subject,
      plans: UNLOCKING_PLANS,
    },
  });
  return true;
}
