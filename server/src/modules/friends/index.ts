/**
 * `/api/friends` — student identity, lookup, requests and blocks (#538).
 *
 * Public payloads never include real names, emails, schools or internal user IDs.
 * Relationships always key off `User._id`.
 */

import { Router } from 'express';
import { z } from 'zod';
import { authOf, requireAuth, requireRole } from '../../core/auth/middleware.js';
import { AppError } from '../../core/errors/index.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import type { ServerModule } from '../types.js';
import { displayNameSchema, lookupQuerySchema, privacySchema, sendRequestSchema } from './schemas.js';
import {
  acceptRequest,
  blockFriend,
  declineRequest,
  graphFor,
  hitRateLimit,
  identityFor,
  listChildFriendsForParent,
  lookupPeer,
  regenerateCode,
  removeFriend,
  sendRequest,
  setDisplayName,
  setRequestEnabled,
} from './service.js';

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch((err: unknown) => {
      if (err && typeof err === 'object' && 'code' in err && err instanceof Error) {
        const code = String((err as { code?: string }).code || '');
        if (code.startsWith('DISPLAY_NAME_') || code === 'FRIEND_CODE_COLLISION') {
          next(new AppError(code, code === 'DISPLAY_NAME_IN_USE' ? 409 : 400, err.message));
          return;
        }
      }
      next(err);
    });
  };

export const friendsModule: ServerModule = {
  key: 'friends',
  mount(app, ctx) {
    const router = Router();
    const authed: RequestHandler = requireAuth({ config: ctx.config, cache: ctx.cache });
    const studentOnly: RequestHandler = requireRole('student');
    const parentOnly: RequestHandler = requireRole('parent');

    router.use(authed);

    router.get(
      '/',
      studentOnly,
      handle(async (_req, res) => {
        res.json(await graphFor(authOf(res).userId));
      }),
    );

    router.get(
      '/me',
      studentOnly,
      handle(async (_req, res) => {
        res.json(await identityFor(authOf(res).userId));
      }),
    );

    router.get(
      '/lookup',
      studentOnly,
      validate({ query: lookupQuerySchema }),
      handle(async (req, res) => {
        const { userId } = authOf(res);
        await hitRateLimit(ctx.cache, userId, 'lookup');
        const { q } = req.query as z.infer<typeof lookupQuerySchema>;
        res.json(await lookupPeer(userId, q));
      }),
    );

    router.post(
      '/requests',
      studentOnly,
      validate({ body: sendRequestSchema }),
      handle(async (req, res) => {
        const { userId } = authOf(res);
        await hitRateLimit(ctx.cache, userId, 'request');
        const { query } = req.body as z.infer<typeof sendRequestSchema>;
        res.status(201).json(await sendRequest(userId, query));
      }),
    );

    router.post(
      '/requests/:id/accept',
      studentOnly,
      handle(async (req, res) => {
        res.json(await acceptRequest(authOf(res).userId, String(req.params.id)));
      }),
    );

    router.post(
      '/requests/:id/decline',
      studentOnly,
      handle(async (req, res) => {
        res.json(await declineRequest(authOf(res).userId, String(req.params.id)));
      }),
    );

    router.post(
      '/code/regenerate',
      studentOnly,
      handle(async (_req, res) => {
        res.json(await regenerateCode(authOf(res).userId));
      }),
    );

    router.delete(
      '/:id',
      studentOnly,
      handle(async (req, res) => {
        res.json(await removeFriend(authOf(res).userId, String(req.params.id)));
      }),
    );

    router.post(
      '/:id/block',
      studentOnly,
      handle(async (req, res) => {
        res.json(await blockFriend(authOf(res).userId, String(req.params.id)));
      }),
    );

    router.patch(
      '/profile',
      studentOnly,
      validate({ body: displayNameSchema }),
      handle(async (req, res) => {
        const { displayName } = req.body as z.infer<typeof displayNameSchema>;
        res.json(await setDisplayName(authOf(res).userId, displayName));
      }),
    );

    router.patch(
      '/privacy',
      studentOnly,
      validate({ body: privacySchema }),
      handle(async (req, res) => {
        const { friendRequestsEnabled } = req.body as z.infer<typeof privacySchema>;
        res.json(await setRequestEnabled(authOf(res).userId, friendRequestsEnabled));
      }),
    );

    router.get(
      '/child/:id',
      parentOnly,
      handle(async (req, res) => {
        res.json(await listChildFriendsForParent(authOf(res).userId, String(req.params.id)));
      }),
    );

    app.use('/api/friends', router);
  },
};
