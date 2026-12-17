/**
 * `/api/leaderboard` — Student Leaderboards with per-category privacy (#544).
 */

import { Router } from 'express';
import { z } from 'zod';
import { authOf, requireAuth, requireRole } from '../../core/auth/middleware.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import type { ServerModule } from '../types.js';
import { boardQuerySchema, friendsBodySchema, privacyBodySchema } from './schemas.js';
import { asViewerRole, getBoard, saveFriends, savePrivacy } from './service.js';

export const FEATURE = 'leaderboard';

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

export const leaderboardModule: ServerModule = {
  key: 'leaderboard',
  feature: FEATURE,
  mount(app, ctx) {
    const router = Router();
    const authed: RequestHandler = requireAuth({ config: ctx.config, cache: ctx.cache });
    const viewers: RequestHandler = requireRole('student', 'parent', 'teacher');
    const students: RequestHandler = requireRole('student');
    const featureOn: RequestHandler = requireFeature(FEATURE);

    router.use(authed, viewers, featureOn);

    router.get(
      '/',
      validate({ query: boardQuerySchema }),
      handle(async (req, res) => {
        const { userId, role } = authOf(res);
        const query = req.query as z.infer<typeof boardQuerySchema>;
        const board = await getBoard({
          viewerId: userId,
          viewerRole: asViewerRole(role),
          scope: query.scope,
          childId: query.childId,
        });
        res.json(board);
      }),
    );

    router.patch(
      '/privacy',
      students,
      validate({ body: privacyBodySchema }),
      handle(async (req, res) => {
        const { userId } = authOf(res);
        const body = req.body as z.infer<typeof privacyBodySchema>;
        const privacy = await savePrivacy(userId, body);
        res.json({ privacy });
      }),
    );

    router.put(
      '/friends',
      students,
      validate({ body: friendsBodySchema }),
      handle(async (req, res) => {
        const { userId } = authOf(res);
        const body = req.body as z.infer<typeof friendsBodySchema>;
        const friendIds = await saveFriends(userId, body.friendIds);
        res.json({ friendIds });
      }),
    );

    app.use('/api/leaderboard', router);
  },
};
