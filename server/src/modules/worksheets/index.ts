/**
 * `/api/worksheets` — the Worksheet Builder's server module (spec: docs/tools/worksheet-builder.md).
 *
 *   POST   /api/worksheets              create + start generating (202 `{ id, jobId, status }`)
 *   GET    /api/worksheets              My Worksheets (`scope=mine|assigned`, filters, paging)
 *   GET    /api/worksheets/quota        this month's allowance
 *   GET    /api/worksheets/:id          the record, with the document once ready
 *   GET    /api/worksheets/:id/events   progress as SSE (relayed from the engine job)
 *   GET    /api/worksheets/:id/pdf      the PDF (`answers=true` for the answer sheet)
 *   DELETE /api/worksheets/:id          remove (cancels a running generation)
 *   POST   /api/worksheets/:id/assign   teacher / parent → learners
 *
 * Creating, deleting and assigning need the `worksheet-builder` feature for the caller's role
 * (teachers and admins by default, `FEATURE_DEFAULTS`); reading needs the flag on and either
 * ownership or an assignment, so an assigned learner can open and print their sheet.
 */

import { Readable } from 'node:stream';
import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { formatSse, relaySse, requireEngine, writeSseHeaders, type EngineUserContext, type SseEvent } from '../../core/engineGateway/index.js';
import { engineUserFor } from '../../core/engineGateway/requestUser.js';
import { AppError } from '../../core/errors/index.js';
import { assertSubjectAllowed } from '../../core/entitlements/subjects.js';
import { isFeatureOn } from '../../core/features/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { ToolJob } from '../../core/jobs/index.js';
import { validate } from '../../core/validation/index.js';
import { studentAuth } from '../../legacy/middleware/studentAuth.js';
import type { ModuleContext, ServerModule } from '../types.js';
import { serializeWorksheet, Worksheet, type WorksheetDoc } from './model.js';
import { assignmentView, canAssign, canRead, canReadAnswers, isOwner, quotaStatus } from './policies.js';
import { assignBodySchema, htmlQuerySchema, idParamsSchema, listQuerySchema, pdfQuerySchema, renameBodySchema, worksheetInputSchema, type ListQuery } from './schemas.js';
import { applyEvent, asOwner, assignWorksheet, createWorksheet, deleteWorksheet, FEATURE, reconcile } from './service.js';

/** The legacy learner cookie, then the engine-style user context (role, plan) for policies. */
const learner: RequestHandler[] = [
  studentAuth as unknown as RequestHandler,
  (req: Request, res: Response, next: NextFunction) => {
    engineUserFor(req)
      .then((user) => {
        if (!user) throw AppError.unauthorized();
        req.user = { role: user.role, plan: user.plan };
        res.locals.engineUser = user;
        next();
      })
      .catch(next);
  },
];

function userOf(res: Response): EngineUserContext {
  return res.locals.engineUser as EngineUserContext;
}

/** Reads only need the flag to be on; role limits apply to creating and managing. */
function featureOn(ctx: ModuleContext): RequestHandler {
  return (req, res, next) => {
    if (!isFeatureOn(FEATURE, ctx.config.featuresEnabled)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'API route not found', requestId: req.requestId });
      return;
    }
    next();
  };
}

async function loadReadable(req: Request, res: Response): Promise<WorksheetDoc> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw AppError.notFound('Worksheet not found');
  const worksheet = await Worksheet.findById(id);
  if (!worksheet || !canRead(worksheet, userOf(res))) throw AppError.notFound('Worksheet not found');
  return worksheet;
}

async function loadOwned(req: Request, res: Response): Promise<WorksheetDoc> {
  const worksheet = await loadReadable(req, res);
  if (!isOwner(worksheet, userOf(res))) throw AppError.forbidden('Only the owner can do that');
  return worksheet;
}

const handle = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => {
  fn(req, res).catch(next);
};

export const worksheetsModule: ServerModule = {
  key: 'worksheets',
  feature: FEATURE,
  mount(app, ctx) {
    const router = Router();
    const quotas = ctx.config.quotas.worksheets;

    router.post(
      '/worksheets',
      ...learner,
      requireFeature(FEATURE),
      validate({ body: worksheetInputSchema }),
      handle(async (req, res) => {
        const engine = requireEngine(ctx.engine);
        const input = req.body as { curriculum?: { subjectId?: number } };
        // A One Subject plan is bought for a subject; generation is where that has to hold (#562).
        await assertSubjectAllowed(userOf(res), input.curriculum?.subjectId, {
          engine: ctx.engine,
          cache: ctx.cache,
        });
        const worksheet = await createWorksheet({ engine, quotas }, userOf(res), req.body);
        res.status(202).json({ id: worksheet._id.toString(), jobId: worksheet.jobId, status: worksheet.status });
      }),
    );

    router.get(
      '/worksheets/quota',
      ...learner,
      featureOn(ctx),
      handle(async (_req, res) => {
        res.json(await quotaStatus(userOf(res), quotas));
      }),
    );

    router.get(
      '/worksheets',
      ...learner,
      featureOn(ctx),
      validate({ query: listQuerySchema }),
      handle(async (req, res) => {
        const query = req.query as unknown as ListQuery;
        const user = userOf(res);
        const filter: Record<string, unknown> =
          query.scope === 'assigned' ? { 'assignments.studentId': user.userId, status: 'ready' } : { ownerId: user.userId };
        if (query.status) filter.status = query.status;
        if (query.subjectId) filter.subjectId = query.subjectId;
        if (query.keyStage) filter.keyStage = query.keyStage;
        if (query.yearGroup) filter.yearGroup = query.yearGroup;
        if (query.q) {
          // A teacher searches for what the sheet is about as often as for what they called it.
          const like = { $regex: escapeRegex(query.q), $options: 'i' };
          filter.$or = [{ title: like }, { 'meta.topic': like }];
        }
        const [items, total] = await Promise.all([
          Worksheet.find(filter)
            .sort({ createdAt: -1 })
            .skip((query.page - 1) * query.limit)
            .limit(query.limit),
          Worksheet.countDocuments(filter),
        ]);
        res.json({
          items: items.map((doc) => serializeWorksheet(doc, assignmentView(doc, user))),
          page: query.page,
          limit: query.limit,
          total,
        });
      }),
    );

    router.get(
      '/worksheets/:id',
      ...learner,
      featureOn(ctx),
      validate({ params: idParamsSchema }),
      handle(async (req, res) => {
        const worksheet = await reconcile(ctx.engine, await loadReadable(req, res), userOf(res));
        res.json(serializeWorksheet(worksheet, { withDocument: true, ...assignmentView(worksheet, userOf(res)) }));
      }),
    );

    router.get(
      '/worksheets/:id/events',
      ...learner,
      featureOn(ctx),
      validate({ params: idParamsSchema }),
      handle(async (req, res) => {
        const worksheet = await loadReadable(req, res);
        if (worksheet.status === 'ready' || worksheet.status === 'failed' || !worksheet.engineJobId) {
          // Finished (or never started): one terminal event says where it ended, then close.
          writeSseHeaders(res);
          res.write(
            formatSse({
              event: worksheet.status,
              data: JSON.stringify(serializeWorksheet(worksheet, assignmentView(worksheet, userOf(res)))),
            }),
          );
          res.end();
          return;
        }
        const engine = requireEngine(ctx.engine);
        const job = worksheet.jobId ? await ToolJob.findById(worksheet.jobId) : null;
        const lastEventId = req.get('Last-Event-ID');
        const upstream = engine.stream(`/jobs/${encodeURIComponent(worksheet.engineJobId)}/events`, {
          user: asOwner(worksheet, userOf(res)),
          headers: lastEventId ? { 'Last-Event-ID': lastEventId } : undefined,
        });
        const worksheetId = worksheet._id.toString();
        // The relay also stores the outcome, so a browser tab is enough to finish a worksheet
        // whose background follower is gone (server restart between start and done).
        const events = (async function* tapped(): AsyncGenerator<SseEvent> {
          for await (const event of upstream) {
            if (job) await applyEvent(worksheetId, job, event, engine);
            if (event.event === 'done') {
              const stored = await Worksheet.findById(worksheetId);
              yield {
                ...event,
                event: 'ready',
                data: JSON.stringify(
                  stored ? serializeWorksheet(stored, { withDocument: true, ...assignmentView(stored, userOf(res)) }) : {},
                ),
              };
            } else if (event.event === 'error' || event.event === 'cancelled') {
              const stored = await Worksheet.findById(worksheetId);
              yield {
                ...event,
                event: 'failed',
                data: JSON.stringify(stored ? serializeWorksheet(stored, assignmentView(stored, userOf(res))) : {}),
              };
            } else {
              yield event;
            }
          }
        })();
        await relaySse(req, res, events);
      }),
    );

    // The printed page as HTML, for the preview. Same document, same stylesheet and same
    // template as the PDF, so what is on screen is what comes out of the printer.
    router.get(
      '/worksheets/:id/html',
      ...learner,
      featureOn(ctx),
      validate({ params: idParamsSchema, query: htmlQuerySchema }),
      handle(async (req, res) => {
        const worksheet = await loadReadable(req, res);
        const query = req.query as unknown as { answers: boolean; theme?: string };
        const user = userOf(res);
        if (query.answers && !canReadAnswers(worksheet, user)) throw AppError.forbidden('The answer sheet is for the worksheet owner');
        if (worksheet.status !== 'ready' || !worksheet.engineDocumentId) {
          throw new AppError('WORKSHEET_NOT_READY', 409, 'The worksheet is not ready yet', { status: worksheet.status });
        }
        const engine = requireEngine(ctx.engine);
        const upstream = await engine.fetchRaw(`/tools/worksheet-builder/${encodeURIComponent(worksheet.engineDocumentId)}/html`, {
          query: { answers: query.answers, theme: query.theme },
          user: asOwner(worksheet, user),
        });
        res.status(200);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'private, max-age=300');
        // How many pages this rendering prints as, straight from the renderer that paginated it:
        // the preview shows HTML, which a browser lays out as one strip, so the number of sheets
        // is something it has to be told rather than something it can see (#298).
        const pages = upstream.headers.get('x-page-count');
        if (pages) res.setHeader('X-Page-Count', pages);
        res.send(await upstream.text());
      }),
    );

    router.get(
      '/worksheets/:id/pdf',
      ...learner,
      featureOn(ctx),
      validate({ params: idParamsSchema, query: pdfQuerySchema }),
      handle(async (req, res) => {
        const worksheet = await loadReadable(req, res);
        const query = req.query as unknown as { answers: boolean; theme?: string; download: boolean };
        const user = userOf(res);
        if (query.answers && !canReadAnswers(worksheet, user)) throw AppError.forbidden('The answer sheet is for the worksheet owner');
        if (worksheet.status !== 'ready' || !worksheet.engineDocumentId) {
          throw new AppError('WORKSHEET_NOT_READY', 409, 'The worksheet is not ready yet', { status: worksheet.status });
        }
        const engine = requireEngine(ctx.engine);
        const upstream = await engine.fetchRaw(`/tools/worksheet-builder/${encodeURIComponent(worksheet.engineDocumentId)}/pdf`, {
          query: { answers: query.answers, theme: query.theme, download: query.download },
          user: asOwner(worksheet, user),
        });
        res.status(200);
        for (const name of ['content-type', 'content-length', 'content-disposition', 'x-cache']) {
          const value = upstream.headers.get(name);
          if (value) res.setHeader(name, value);
        }
        res.setHeader('Cache-Control', 'private, max-age=3600');
        if (!upstream.body) {
          res.end();
          return;
        }
        await new Promise<void>((resolve, reject) => {
          const stream = Readable.fromWeb(upstream.body as import('node:stream/web').ReadableStream);
          stream.on('error', reject);
          res.on('finish', resolve);
          res.on('close', resolve);
          stream.pipe(res);
        });
      }),
    );

    router.patch(
      '/worksheets/:id',
      ...learner,
      requireFeature(FEATURE),
      validate({ params: idParamsSchema, body: renameBodySchema }),
      handle(async (req, res) => {
        const worksheet = await loadOwned(req, res);
        worksheet.title = (req.body as { title: string }).title;
        await worksheet.save();
        res.json(serializeWorksheet(worksheet));
      }),
    );

    router.delete(
      '/worksheets/:id',
      ...learner,
      requireFeature(FEATURE),
      validate({ params: idParamsSchema }),
      handle(async (req, res) => {
        const worksheet = await loadOwned(req, res);
        await deleteWorksheet(ctx.engine, worksheet, userOf(res));
        res.status(204).end();
      }),
    );

    router.post(
      '/worksheets/:id/assign',
      ...learner,
      requireFeature(FEATURE),
      validate({ params: idParamsSchema, body: assignBodySchema }),
      handle(async (req, res) => {
        const user = userOf(res);
        if (!canAssign(user)) throw AppError.forbidden('Only teachers and parents can assign worksheets');
        const worksheet = await assignWorksheet(await loadOwned(req, res), user, req.body);
        res.json({ assigned: worksheet.assignments.length, assignments: serializeWorksheet(worksheet).assignments });
      }),
    );

    app.use('/api', router);
  },
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
