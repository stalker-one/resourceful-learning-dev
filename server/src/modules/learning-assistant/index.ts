/**
 * `/api/assistant` — the RL Learning Assistant (#1254, docs/tools/learning-assistant.md).
 *
 *   POST /api/assistant/chat              anyone: a friendly reply and cards for real content
 *   POST /api/assistant/requests          anyone: "Request this topic" when nothing was found
 *   GET  /api/admin/assistant/requests    admins: what people asked for and did not find
 *   PATCH /api/admin/assistant/requests/:id  admins: mark one done
 *
 * Open to signed-out visitors too, since finding things is how people start. Chat is rate limited
 * per address, model replies have a daily allowance per visitor (`visitor.ts`), and a first
 * message's answer is cached briefly (`chat.ts`), so the model is asked as little as possible.
 */

import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { optionalAuth } from '../../core/auth/middleware.js';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { rateLimit } from '../../core/http/rateLimit.js';
import { validate } from '../../core/validation/index.js';
import { adminAuth } from '../../legacy/middleware/adminAuth.js';
import type { ServerModule } from '../types.js';
import { answer } from './chat.js';
import { AssistantTopicRequest } from './model.js';
import { mayUseModel, visitorOf } from './visitor.js';

export const FEATURE = 'learning-assistant';

const text = (max: number) => z.string().trim().max(max);

export const chatSchema = z.object({
  message: text(500).min(1, 'Type a message'),
  category: z.enum(['all', 'topics', 'resources', 'tools', 'help']).default('all'),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: text(600) }))
    .max(12)
    .default([]),
  yearGroup: text(40).nullish(),
  style: z.enum(['young', 'older']).nullish(),
  // The tools switched on for this visitor, from the client's own catalogue. Only ever linked
  // back to the same visitor, and only to a path on this site: one that is not (another site, a
  // route pattern) is dropped in `siteTools`, so a single odd card never breaks the chat.
  tools: z
    .array(
      z.object({
        key: z.string().regex(/^[a-z0-9-]{1,40}$/),
        title: text(80).min(1),
        blurb: text(200).default(''),
        path: z.string().max(200),
        tags: z.array(text(40)).max(8).default([]),
      }),
    )
    .max(30)
    .default([]),
});

export const requestSchema = z.object({
  text: text(300).min(2, 'Tell us what you were looking for'),
  query: text(500).default(''),
  yearGroup: text(40).default(''),
  page: text(300).default(''),
});

const statusSchema = z.object({ status: z.enum(['new', 'done']) });

const SITE_PATH = /^\/[A-Za-z0-9/_-]{0,80}$/;

/** The tools that link to a page on this site; `/lesson-studio/*` (a route pattern) opens the tool. */
export function siteTools(tools: z.infer<typeof chatSchema>['tools']): z.infer<typeof chatSchema>['tools'] {
  return tools
    .map((tool) => ({ ...tool, path: tool.path.replace(/\/\*$/, '') || '/' }))
    .filter((tool) => SITE_PATH.test(tool.path) && !tool.path.startsWith('//'));
}

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

export const learningAssistantModule: ServerModule = {
  key: 'learning-assistant',
  feature: FEATURE,
  mount(app, ctx) {
    const router = Router();
    router.use(requireFeature(FEATURE), optionalAuth({ config: ctx.config, cache: ctx.cache }));

    router.post(
      '/chat',
      rateLimit(
        { cache: ctx.cache },
        { name: 'assistant-chat', limit: 30, windowSeconds: 60, message: "You're asking quickly! Give me a moment and try again." },
      ),
      validate({ body: chatSchema }),
      handle(async (req, res) => {
        const body = req.body as z.infer<typeof chatSchema>;
        const visitor = await visitorOf(req, res, ctx.config.jwtSecret);
        res.json(
          await answer(
            ctx.engine,
            visitor.user,
            {
              message: body.message,
              category: body.category,
              history: body.history,
              yearGroup: body.yearGroup ?? null,
              style: body.style ?? null,
              tools: siteTools(body.tools),
            },
            { cache: ctx.cache, mayUseModel: () => mayUseModel(ctx.cache, visitor) },
          ),
        );
      }),
    );

    router.post(
      '/requests',
      rateLimit({ cache: ctx.cache }, { name: 'assistant-request', limit: 5, windowSeconds: 600 }),
      validate({ body: requestSchema }),
      handle(async (req, res) => {
        const body = req.body as z.infer<typeof requestSchema>;
        const visitor = await visitorOf(req, res, ctx.config.jwtSecret);
        await AssistantTopicRequest.create({
          ...body,
          userId: visitor.accountId,
          role: visitor.signedIn ? visitor.user.role : '',
        });
        res.status(201).json({ ok: true });
      }),
    );

    app.use('/api/assistant', router);

    const admin = Router();
    admin.get(
      '/',
      handle(async (_req, res) => {
        const rows = await AssistantTopicRequest.find({}).sort({ status: -1, createdAt: -1 }).limit(500).lean();
        res.json({
          requests: rows.map((r) => ({
            id: String(r._id),
            text: r.text,
            query: r.query,
            role: r.role,
            yearGroup: r.yearGroup,
            page: r.page,
            status: r.status,
            createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : null,
          })),
        });
      }),
    );
    admin.patch(
      '/:id',
      validate({ body: statusSchema }),
      handle(async (req, res) => {
        const id = String(req.params.id);
        if (!isValidObjectId(id)) throw AppError.notFound('Request not found');
        const { status } = req.body as z.infer<typeof statusSchema>;
        const row = await AssistantTopicRequest.findByIdAndUpdate(id, { $set: { status } }, { returnDocument: 'after' });
        if (!row) throw AppError.notFound('Request not found');
        res.json({ id, status: row.status });
      }),
    );
    app.use('/api/admin/assistant/requests', adminAuth as unknown as RequestHandler, requireFeature(FEATURE), admin);
  },
};
