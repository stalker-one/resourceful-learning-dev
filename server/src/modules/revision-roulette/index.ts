/**
 * `/api/roulette` — Revision Roulette (spec: docs/tools/revision-roulette.md).
 *
 *   POST /api/roulette/spin              spin: one topic, one task that fits the time
 *   POST /api/roulette/spins/:id/complete the learner did it → XP and an activity entry
 *   GET  /api/roulette/history            what they have spun lately
 *
 * The wheel is weighted by what the learning profile knows, so the server hands the engine the
 * learner's weak topics (in the signed user context) and the topics they have practised this
 * week. Nothing here calls a model: the engine answers a spin from PostgreSQL alone.
 */

import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { requireEngine, type EngineUserContext } from '../../core/engineGateway/index.js';
import { engineUserFor } from '../../core/engineGateway/requestUser.js';
import { AppError } from '../../core/errors/index.js';
import { assertSubjectsAllowed } from '../../core/entitlements/subjects.js';
import { isFeatureOn } from '../../core/features/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { getProfileSignals, recordActivity, type ProfileSignals } from '../../core/learningProfile/index.js';
import { logger } from '../../core/logger/index.js';
import { validate } from '../../core/validation/index.js';
import { studentAuth } from '../../legacy/middleware/studentAuth.js';
import type { ServerModule } from '../types.js';
import { RouletteSpin, toClient, type RouletteSpinDoc, type SpinTask } from './model.js';

export const FEATURE = 'revision-roulette';
const ENGINE_TOOL = '/tools/revision-roulette';

/** A minute of revision is a point of XP — a spin is worth what it asks of the learner. */
export const XP_PER_MINUTE = 1;

/** How long the learner's weak/recent topics are reused for; a sitting is several spins. */
const SIGNALS_TTL_SECONDS = 60;

const spinSchema = z.object({
  subjectIds: z.array(z.coerce.number().int().positive()).min(1).max(12),
  /** The wheel the learner built: 3-8 segments (#198). Empty means "surprise me". */
  unitIds: z.array(z.coerce.number().int().positive()).max(8).default([]),
  minutes: z.union([z.literal(5), z.literal(10), z.literal(20)]).default(10),
  keyStage: z.string().trim().min(2).max(8).default('KS3'),
  yearGroup: z.string().trim().max(32).default(''),
  /** Topics already spun in this sitting — "spin again" should move on. */
  excludeTopicIds: z.array(z.coerce.number().int().positive()).max(100).default([]),
});

const idParams = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, 'not a spin id') });

type EngineSpin = {
  subjectId: number;
  subjectName: string;
  unitId: number;
  unitName: string;
  topicId: number;
  topic: string;
  task: SpinTask;
  didYouKnow: string;
  reason: string;
};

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

const userOf = (res: Response): EngineUserContext => res.locals.engineUser as EngineUserContext;

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

async function ownSpin(req: Request, res: Response): Promise<RouletteSpinDoc> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw AppError.notFound('Spin not found');
  const spin = await RouletteSpin.findById(id);
  if (!spin || spin.userId !== userOf(res).userId) throw AppError.notFound('Spin not found');
  return spin;
}

export const revisionRouletteModule: ServerModule = {
  key: 'revision-roulette',
  feature: FEATURE,
  mount(app, ctx) {
    const router = Router();

    const featureOn: RequestHandler = (req, res, next) => {
      if (!isFeatureOn(FEATURE, ctx.config.featuresEnabled)) {
        res.status(404).json({ code: 'NOT_FOUND', message: 'API route not found', requestId: req.requestId });
        return;
      }
      next();
    };

    router.post(
      '/roulette/spin',
      ...learner,
      requireFeature(FEATURE),
      validate({ body: spinSchema }),
      handle(async (req, res) => {
        const engine = requireEngine(ctx.engine);
        const user = userOf(res);
        const body = req.body as z.infer<typeof spinSchema>;
        // One subject the plan does not cover is enough to make the wheel a way around it (#562).
        await assertSubjectsAllowed(user, body.subjectIds, { engine: ctx.engine, cache: ctx.cache });

        // One read of the learner's mastery rows answers both questions the wheel asks, and a
        // sitting is several spins, so the answer is held briefly rather than read each time.
        const signalsKey = `roulette:signals:${user.userId}`;
        let signals = await ctx.cache.get<ProfileSignals>(signalsKey).catch(() => undefined);
        if (!signals) {
          signals = await getProfileSignals(user.userId);
          await ctx.cache.set(signalsKey, signals, SIGNALS_TTL_SECONDS).catch(() => undefined);
        }
        const { weakTopicIds, recentTopicIds } = signals;

        const result = await engine.post<EngineSpin>(`${ENGINE_TOOL}/spin`, {
          body: {
            subjectIds: body.subjectIds,
            unitIds: body.unitIds,
            minutes: body.minutes,
            keyStage: body.keyStage,
            yearGroup: body.yearGroup,
            excludeTopicIds: body.excludeTopicIds,
            recentTopicIds,
          },
          user: { ...user, weakTopicIds },
        });

        const spin = await RouletteSpin.create({
          userId: user.userId,
          schoolId: user.schoolId,
          subjectIds: body.subjectIds,
          unitIds: body.unitIds,
          minutes: body.minutes,
          keyStage: body.keyStage,
          yearGroup: body.yearGroup,
          subjectId: result.subjectId,
          subjectName: result.subjectName,
          unitId: result.unitId,
          unitName: result.unitName,
          topicId: result.topicId,
          topic: result.topic,
          task: result.task,
          didYouKnow: result.didYouKnow,
          reason: result.reason,
          status: 'spun',
        });
        res.status(201).json(toClient(spin));
      }),
    );

    router.post(
      '/roulette/spins/:id/complete',
      ...learner,
      featureOn,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const spin = await ownSpin(req, res);
        if (spin.status === 'completed') {
          res.json({ id: spin.id, status: spin.status, xpEarned: spin.xpEarned });
          return;
        }

        spin.status = 'completed';
        spin.completedAt = new Date();
        spin.xpEarned = spin.minutes * XP_PER_MINUTE;
        await spin.save();

        // The task itself is marked where it happens (a test marks answers); a completed spin is
        // time spent on a topic, so it goes in the activity log rather than the mastery counters.
        await recordActivity({
          userId: spin.userId,
          feature: FEATURE,
          kind: 'challenge.completed',
          ref: spin.id,
          minutes: spin.minutes,
          meta: {
            topicId: spin.topicId,
            topic: spin.topic,
            subjectId: spin.subjectId,
            kind: spin.task.kind,
            xp: spin.xpEarned,
          },
        }).catch((error: unknown) => {
          logger.warn({ spinId: spin.id, reason: String(error) }, 'spin activity not recorded');
        });

        res.json({ id: spin.id, status: spin.status, xpEarned: spin.xpEarned });
      }),
    );

    router.get(
      '/roulette/history',
      ...learner,
      featureOn,
      validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(50).default(10) }) }),
      handle(async (req, res) => {
        const { limit } = req.query as unknown as { limit: number };
        const rows = await RouletteSpin.find({ userId: userOf(res).userId })
          .sort({ createdAt: -1 })
          .limit(limit);
        res.json({ items: rows.map((row) => toClient(row)) });
      }),
    );

    app.use('/api', router);
  },
};
