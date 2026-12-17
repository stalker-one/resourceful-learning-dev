/**
 * `/api/rewards` + `/api/admin/rewards` — Rewards Centre (docs/tools/rewards-centre.md, #438).
 */

import { Router } from 'express';
import { z } from 'zod';
import { authOf, requireAuth, requireRole } from '../../core/auth/middleware.js';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { adminAuth } from '../../legacy/middleware/adminAuth.js';
import type { ServerModule } from '../types.js';
import {
  centreFor,
  claimReward,
  listAudit,
  listDefinitions,
  saveDefinition,
  unlockExample,
} from './service.js';

export const FEATURE = 'rewards-centre';

const rewardBodySchema = z.object({
  id: z.string().trim().min(1).max(80).optional(),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(500),
  type: z.enum([
    'tuition_discount',
    'free_prize',
    'profile_item',
    'profile_theme',
    'digital',
    'gift_card',
    'free_session',
  ]),
  requiredXp: z.coerce.number().int().min(0).max(1_000_000),
  enabled: z.boolean(),
  featured: z.boolean().optional(),
  discountPercent: z.coerce.number().min(0).max(100).optional(),
  expiryDays: z.coerce.number().int().min(1).max(3650).optional(),
  dailyLimit: z.coerce.number().int().min(1).max(10_000).optional(),
  servicePath: z.string().trim().max(200).optional(),
  eligibility: z
    .object({
      firstTopic: z.boolean().optional(),
      perfectQuizzes: z.coerce.number().int().min(1).optional(),
      guardianApproval: z.boolean().optional(),
      eligibleServices: z.array(z.string()).optional(),
      minAccountAgeDays: z.coerce.number().int().min(0).optional(),
      stackable: z.boolean().optional(),
    })
    .optional()
    .default({}),
});

const idParamsSchema = z.object({ id: z.string().trim().min(1).max(80) });

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

export const rewardsCentreModule: ServerModule = {
  key: 'rewards-centre',
  feature: FEATURE,
  mount(app, ctx) {
    void ctx;
    const learner = Router();
    const admin = Router();
    const authed: RequestHandler = requireAuth({ config: ctx.config, cache: ctx.cache });
    const studentOnly: RequestHandler = requireRole('student');
    const featureOn: RequestHandler = requireFeature(FEATURE);
    const adminGate: RequestHandler[] = [adminAuth as unknown as RequestHandler, featureOn];

    learner.get(
      '/',
      authed,
      studentOnly,
      featureOn,
      handle(async (_req, res) => {
        const { userId } = authOf(res);
        res.json(await centreFor(userId));
      }),
    );

    learner.post(
      '/:id/claim',
      authed,
      studentOnly,
      featureOn,
      validate({ params: idParamsSchema }),
      handle(async (req, res) => {
        const { userId } = authOf(res);
        res.json(await claimReward(userId, String(req.params.id)));
      }),
    );

    admin.get(
      '/',
      ...adminGate,
      handle(async (_req, res) => {
        const [rewards, audit] = await Promise.all([listDefinitions(), listAudit()]);
        res.json({ rewards, audit, unlockExample: unlockExample() });
      }),
    );

    admin.put(
      '/:id',
      ...adminGate,
      validate({ params: idParamsSchema, body: rewardBodySchema }),
      handle(async (req, res) => {
        const id = String(req.params.id);
        const body = req.body as z.infer<typeof rewardBodySchema>;
        const adminId = (req as { admin?: { id?: string; _id?: { toString: () => string } } }).admin?.id
          || (req as { admin?: { _id?: { toString: () => string } } }).admin?._id?.toString();
        if (body.id && body.id !== id) {
          throw new AppError('REWARDS_ID_MISMATCH', 400, 'Reward id in the path and body must match.');
        }
        const saved = await saveDefinition(
          id,
          {
            id,
            title: body.title,
            description: body.description,
            type: body.type,
            requiredXp: body.requiredXp,
            enabled: body.enabled,
            featured: body.featured,
            discountPercent: body.discountPercent,
            expiryDays: body.expiryDays,
            dailyLimit: body.dailyLimit,
            servicePath: body.servicePath,
            eligibility: body.eligibility ?? {},
          },
          adminId,
        );
        res.json(saved);
      }),
    );

    app.use('/api/rewards', learner);
    app.use('/api/admin/rewards', admin);
  },
};
