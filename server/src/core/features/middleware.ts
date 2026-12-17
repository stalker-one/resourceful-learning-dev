import type { NextFunction, Request, Response } from 'express';
import type { FeatureUser } from '../../types/index.js';
import { featureVerdict, plansFor } from './index.js';

/**
 * Guard for feature API routes.
 *
 * A key that is switched off, or one this role may never use, looks like an unknown path — we do
 * not leak that the feature exists. A key the person's **plan** does not include is different:
 * they have an account, the tool is real, and buying a plan reaches it. Answering 404 there tells
 * them nothing and reads as a broken page, so a plan refusal says so plainly and names the plans
 * that would unlock it, which is what the client needs to offer an upgrade.
 */
export function requireFeature(key: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req.user ?? null) as FeatureUser | null;
    const verdict = featureVerdict(key, user);

    if (verdict === 'ok') {
      next();
      return;
    }

    if (verdict === 'plan') {
      res.status(402).json({
        code: 'PLAN_REQUIRED',
        message: 'Your plan does not include this tool',
        details: { feature: key, plans: plansFor(key) },
        requestId: req.requestId,
      });
      return;
    }

    res.status(404).json({ code: 'NOT_FOUND', message: 'API route not found', requestId: req.requestId });
  };
}
