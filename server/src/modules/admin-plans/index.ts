/**
 * `/api/admin/plans` — a plan, given by hand (#598).
 *
 * Plans arrive one way today: somebody pays Stripe. That leaves nothing for the teacher on a
 * licence agreed over email, the school's staff accounts, the goodwill month after a support
 * case, or the payment that half-landed. This is that way, for `platform_admin` only, and every
 * action is written down.
 *
 * It does not touch Stripe. An admin grant is not a subscription — no invoice, no renewal,
 * nothing to cancel — so where Stripe is paying, Stripe stays the source of truth and the
 * console says so rather than letting an admin overwrite it quietly.
 */

import { Router } from 'express';
import { z } from 'zod';
import { adminAuth } from '../../legacy/middleware/adminAuth.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import type { ServerModule } from '../types.js';
import { trialDayOptions } from '../billing/trial.js';
import {
  GRANTABLE_PLANS,
  GRANTABLE_SUBJECTS,
  grantPlan,
  planFor,
  recentGrants,
  revokePlan,
  type GrantablePlan,
} from './service.js';

const grantSchema = z
  .object({
    plan: z.enum(GRANTABLE_PLANS),
    subject: z.enum(GRANTABLE_SUBJECTS).optional(),
    /** An ISO date. Absent means open-ended, which is right for staff and wrong for a trial. */
    expiresAt: z.string().datetime().optional(),
    reason: z.string().trim().max(300).optional(),
    /**
     * Free trial length in days (#899). `0` / omitted = no trial. Allowed values come from
     * `TRIAL_DAYS_OPTIONS` (default 7, 14 and 30). When set, `expiresAt` is derived from the length.
     */
    trialDays: z.number().int().nonnegative().optional(),
  })
  .refine((body) => body.plan !== 'one-subject' || Boolean(body.subject), {
    message: 'One Subject is bought for a subject, so a grant of it has to name one',
    path: ['subject'],
  })
  .refine(
    (body) => body.trialDays == null || body.trialDays === 0 || trialDayOptions().includes(body.trialDays),
    {
      message: `trialDays must be 0 or one of: ${trialDayOptions().join(', ')}`,
      path: ['trialDays'],
    },
  );

const revokeSchema = z.object({ reason: z.string().trim().max(300).optional() });

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

/** Who is doing this, for the record. */
function actorOf(req: Request) {
  const admin = (req as Request & { admin?: { id?: string; email?: string } }).admin;
  return { id: admin?.id, email: admin?.email };
}

export const adminPlansModule: ServerModule = {
  key: 'admin-plans',
  mount(app) {
    const router = Router();
    const admins = adminAuth as unknown as RequestHandler;

    router.use(admins);

    router.get(
      '/grants',
      handle(async (_req, res) => {
        res.json({ grants: await recentGrants() });
      }),
    );

    router.get(
      '/users/:id',
      handle(async (req, res) => {
        const plan = await planFor(req.params.id as string);
        if (!plan) {
          res.status(404).json({ code: 'NOT_FOUND', message: 'User not found' });
          return;
        }
        res.json(plan);
      }),
    );

    router.put(
      '/users/:id',
      validate({ body: grantSchema }),
      handle(async (req, res) => {
        const body = req.body as z.infer<typeof grantSchema>;
        try {
          const plan = await grantPlan(
            req.params.id as string,
            {
              plan: body.plan as GrantablePlan,
              subject: body.subject ?? null,
              expiresAt: body.expiresAt ?? null,
              reason: body.reason,
              trialDays: body.trialDays ?? null,
            },
            actorOf(req),
          );
          res.json(plan);
        } catch {
          res.status(404).json({ code: 'NOT_FOUND', message: 'User not found' });
        }
      }),
    );

    router.delete(
      '/users/:id',
      validate({ body: revokeSchema }),
      handle(async (req, res) => {
        const body = req.body as z.infer<typeof revokeSchema>;
        try {
          res.json(await revokePlan(req.params.id as string, body.reason ?? '', actorOf(req)));
        } catch {
          res.status(404).json({ code: 'NOT_FOUND', message: 'User not found' });
        }
      }),
    );

    app.use('/api/admin/plans', router);
  },
};
