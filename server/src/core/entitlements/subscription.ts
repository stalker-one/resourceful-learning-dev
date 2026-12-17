/**
 * The paywall, for requests rather than pages.
 *
 * `SubscriptionGuard` and `RequireSubscription` keep an account with no plan out of the paid
 * pages, and `requireFeature` keeps it out of the tools. Between them sat the legacy content
 * reads — a Skill Quest topic, a quiz, a study pack — which only ever asked whether *someone*
 * was signed in. A free account that called them directly was served the paid content, which is
 * the "enforced only in the UI" case #564 ruled out (#588). Past Papers stays public on purpose
 * as a free funnel (#885).
 *
 * This is deliberately about having a plan at all. Which subject that plan covers is
 * `refuseWrongSubject`'s question, and which tool it includes is the feature catalogue's; a route
 * that needs both uses both.
 */

import type { NextFunction, Request, Response } from 'express';
import User from '../../legacy/models/User.js';
import { resolveSubscriptionAccess } from '../../legacy/utils/complimentaryAccess.js';
import { logger } from '../logger/index.js';

/** The plans that open paid content. A one-subject plan is in: it is still a plan. */
export const CONTENT_PLANS = ['one-subject', 'full-access', 'family-access', 'school-pro-teacher'];

/**
 * Does this request come from someone whose subscription is live?
 *
 * Admins, owners, complimentary testers and children on a parent's family plan all resolve
 * through `resolveSubscriptionAccess`, which is the same answer `/api/subscription/status` gives
 * the client — so the page and the API cannot disagree about who has paid.
 */
export async function hasActiveSubscription(req: Request): Promise<boolean> {
  const id = (req as Request & { student?: { id?: string } }).student?.id;
  if (!id) return false;
  const user = await User.findById(id).lean();
  if (!user) return false;
  const access = await resolveSubscriptionAccess(user, { User });
  return Boolean(access.hasActiveSubscription);
}

/**
 * Express middleware: paid content, for people who have paid.
 *
 * Answers 402 `PLAN_REQUIRED` in the shape the client already understands, so a page that meets
 * it can offer the upgrade rather than show a broken state. Put `studentAuth` in front of it —
 * being signed in is a separate question from having a plan, and a 401 and a 402 mean different
 * things to the caller.
 */
export function requireSubscription() {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (await hasActiveSubscription(req)) {
        next();
        return;
      }
      res.status(402).json({
        code: 'PLAN_REQUIRED',
        message: 'This is part of a plan. Choose one to unlock it.',
        details: { plans: CONTENT_PLANS },
      });
    } catch (error) {
      // A lookup that failed is not a reason to hand out paid content, but it is worth knowing.
      logger.error({ err: error }, 'subscription check failed');
      res.status(503).json({ code: 'SERVICE_UNAVAILABLE', message: 'Could not check your plan. Please try again.' });
    }
  };
}
