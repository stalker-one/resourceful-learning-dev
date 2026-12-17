import { Router } from 'express';
import type { SortOrder } from 'mongoose';
import { z } from 'zod';
import { authOf, optionalAuth, requireAuth } from '../../core/auth/middleware.js';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { adminAuth } from '../../legacy/middleware/adminAuth.js';
import type { ModuleContext } from '../types.js';
import {
  guessCategory,
  titleFromBody,
  toPublic,
  ToolSuggestion,
  ToolSuggestionComment,
} from './suggestions-model.js';

export const FEATURE = 'tools-hub';

const DAILY_SUGGESTION_CAP = 5;
const DAILY_COMMENT_CAP = 20;
const PAGE_SIZE = 20;

const tabSchema = z.object({
  tab: z.enum(['popular', 'latest', 'mine']).default('popular'),
});

const mongoIdParams = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/i, 'not a valid id'),
});

const bodySchema = z.object({
  body: z.string().trim().min(1, 'Write your idea first.').max(300, 'Keep it under 300 characters.'),
});

const commentSchema = z.object({
  body: z.string().trim().min(1, 'Write a comment.').max(500, 'Keep comments shorter.'),
});

const moderateSchema = z
  .object({
    status: z.enum(['pending', 'under_review', 'in_development', 'launched', 'rejected']).optional(),
    moderated: z.boolean().optional(),
  })
  .strict();

const hideSchema = z.object({ hidden: z.boolean() });

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

function viewerId(res: Response) {
  try {
    return authOf(res).userId;
  } catch {
    return undefined;
  }
}

function startOfUtcDay() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

async function assertDailyCap(
  model: typeof ToolSuggestion | typeof ToolSuggestionComment,
  userId: string,
  cap: number,
  label: string,
) {
  const since = startOfUtcDay();
  const count = await model.countDocuments({ authorId: userId, createdAt: { $gte: since } }).exec();
  if (count >= cap) {
    throw new AppError('RATE_LIMIT', 429, `Daily ${label} limit reached. Try again tomorrow.`);
  }
}

async function loadModeratedSuggestion(id: string) {
  if (!/^[a-f0-9]{24}$/i.test(id)) throw AppError.notFound('Not found.');
  const doc = await ToolSuggestion.findById(id).exec();
  if (!doc || !doc.moderated) throw AppError.notFound('Not found.');
  return doc;
}

function commentFilter(suggestionId: unknown, viewer?: string) {
  const base = { suggestionId };
  if (viewer) {
    return { ...base, $or: [{ hidden: false }, { authorId: viewer, hidden: true }] };
  }
  return { ...base, hidden: false };
}

function toPublicComment(row: InstanceType<typeof ToolSuggestionComment>, viewer?: string) {
  const pending = Boolean(row.hidden) && viewer && String(row.authorId) === viewer;
  return {
    id: row._id.toString(),
    body: row.body,
    authorLabel: row.authorLabel,
    createdAt: row.createdAt.toISOString(),
    pending,
  };
}

export function mountSuggestionRoutes(app: import('express').Express, ctx: ModuleContext) {
  const router = Router();
  const authed: RequestHandler = requireAuth({ config: ctx.config, cache: ctx.cache });
  const maybeAuth: RequestHandler = optionalAuth({ config: ctx.config, cache: ctx.cache });
  const feature: RequestHandler = requireFeature(FEATURE);

  router.use(feature);

  router.get(
    '/tool-suggestions',
    maybeAuth,
    validate({ query: tabSchema }),
    handle(async (req, res) => {
      const { tab } = req.query as z.infer<typeof tabSchema>;
      const uid = viewerId(res);
      const filter: Record<string, unknown> = { moderated: true };
      if (tab === 'mine') {
        if (!uid) throw AppError.unauthorized('Sign in to see your ideas.');
        filter.authorId = uid;
        delete filter.moderated;
      }
      // One declared shape, not a union of two: the narrower branch types `upvotes` as
      // `undefined`, which Mongoose's sort signature will not take.
      const sort: Record<string, SortOrder> =
        tab === 'popular' ? { upvotes: -1, createdAt: -1 } : { createdAt: -1 };
      const docs = await ToolSuggestion.find(filter).sort(sort).limit(PAGE_SIZE + 1).exec();
      const hasMore = docs.length > PAGE_SIZE;
      res.json({
        items: docs.slice(0, PAGE_SIZE).map((doc) => toPublic(doc, uid)),
        hasMore,
      });
    }),
  );

  router.post(
    '/tool-suggestions',
    authed,
    validate({ body: bodySchema }),
    handle(async (_req, res) => {
      const { userId } = authOf(res);
      await assertDailyCap(ToolSuggestion, userId, DAILY_SUGGESTION_CAP, 'suggestion');
      const { body } = _req.body as z.infer<typeof bodySchema>;
      const doc = await ToolSuggestion.create({
        title: titleFromBody(body),
        body,
        category: guessCategory(body),
        status: 'pending',
        moderated: false,
        authorId: userId,
        authorLabel: 'Learner',
      });
      res.status(201).json(toPublic(doc, userId));
    }),
  );

  router.post(
    '/tool-suggestions/:id/upvote',
    authed,
    validate({ params: mongoIdParams }),
    handle(async (req, res) => {
      const { userId } = authOf(res);
      const doc = await loadModeratedSuggestion(String(req.params.id));
      const voted = doc.votedBy.some((id: unknown) => String(id) === userId);
      if (voted) {
        doc.votedBy = doc.votedBy.filter((id: unknown) => String(id) !== userId);
        doc.upvotes = Math.max(0, doc.upvotes - 1);
      } else {
        doc.votedBy.push(userId as unknown as typeof doc.votedBy[number]);
        doc.upvotes += 1;
      }
      await doc.save();
      res.json(toPublic(doc, userId));
    }),
  );

  router.get(
    '/tool-suggestions/:id/comments',
    maybeAuth,
    validate({ params: mongoIdParams }),
    handle(async (req, res) => {
      const uid = viewerId(res);
      const doc = await loadModeratedSuggestion(String(req.params.id));
      const rows = await ToolSuggestionComment.find(commentFilter(doc._id, uid))
        .sort({ createdAt: 1 })
        .limit(50)
        .exec();
      res.json({
        items: rows.map((row) => toPublicComment(row, uid)),
      });
    }),
  );

  router.post(
    '/tool-suggestions/:id/comments',
    authed,
    validate({ params: mongoIdParams, body: commentSchema }),
    handle(async (req, res) => {
      const { userId } = authOf(res);
      await assertDailyCap(ToolSuggestionComment, userId, DAILY_COMMENT_CAP, 'comment');
      const doc = await loadModeratedSuggestion(String(req.params.id));
      const { body } = req.body as z.infer<typeof commentSchema>;
      const row = await ToolSuggestionComment.create({
        suggestionId: doc._id,
        authorId: userId,
        authorLabel: 'Learner',
        body,
        hidden: true,
      });
      res.status(201).json(toPublicComment(row, userId));
    }),
  );

  const adminRouter = Router();
  adminRouter.get(
    '/',
    handle(async (_req, res) => {
      const docs = await ToolSuggestion.find().sort({ createdAt: -1 }).limit(100).exec();
      res.json({
        items: docs.map((doc) => ({
          ...toPublic(doc),
          moderated: doc.moderated,
          authorId: doc.authorId.toString(),
        })),
      });
    }),
  );

  adminRouter.patch(
    '/comments/:id',
    validate({ params: z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i) }), body: hideSchema }),
    handle(async (req, res) => {
      const { hidden } = req.body as z.infer<typeof hideSchema>;
      const row = await ToolSuggestionComment.findById(req.params.id).exec();
      if (!row) throw AppError.notFound('Not found.');
      row.hidden = hidden;
      await row.save();
      if (hidden === false) {
        await ToolSuggestion.updateOne({ _id: row.suggestionId }, { $inc: { commentCount: 1 } }).exec();
      }
      res.json({
        id: row._id.toString(),
        body: row.body,
        authorLabel: row.authorLabel,
        createdAt: row.createdAt.toISOString(),
        hidden: row.hidden,
      });
    }),
  );

  adminRouter.patch(
    '/:id',
    validate({ params: mongoIdParams, body: moderateSchema }),
    handle(async (req, res) => {
      const patch = req.body as z.infer<typeof moderateSchema>;
      const doc = await ToolSuggestion.findById(req.params.id).exec();
      if (!doc) throw AppError.notFound('Not found.');
      if (patch.status) doc.status = patch.status;
      if (patch.moderated !== undefined) {
        doc.moderated = patch.moderated;
        if (patch.moderated && doc.status === 'pending') doc.status = 'under_review';
      }
      await doc.save();
      res.json({ ...toPublic(doc), moderated: doc.moderated, authorId: doc.authorId.toString() });
    }),
  );

  app.use('/api', router);
  app.use('/api/admin/tool-suggestions', adminAuth as unknown as RequestHandler, feature, adminRouter);
}
