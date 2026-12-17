/**
 * `/api/test-me` — Test Me in 5 (spec: docs/tools/test-me-in-5.md).
 *
 *   POST /api/test-me/sessions              start a test (five questions, answers withheld)
 *   GET  /api/test-me/sessions/:id          resume one
 *   POST /api/test-me/sessions/:id/answers  mark one answer and give feedback
 *   GET  /api/test-me/sessions/:id/results  score, XP, per-question explanations, what next
 *   GET  /api/test-me/weaknesses            topics the learner keeps getting wrong
 *   GET  /api/test-me/history               recent tests
 *
 * Marking is deterministic here (`marking.ts`); only genuinely ambiguous short text is sent to
 * the engine's judge. Finishing a test folds the answers into the learning profile, tells the
 * engine how its questions performed, and recommends the weakest topic to revisit.
 */

import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { requireEngine, type EngineUserContext } from '../../core/engineGateway/index.js';
import { engineUserFor } from '../../core/engineGateway/requestUser.js';
import { AppError } from '../../core/errors/index.js';
import { assertSubjectAllowed } from '../../core/entitlements/subjects.js';
import { isFeatureOn } from '../../core/features/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import {
  getWeakTopicIds,
  getWeakTopics,
  LearningMastery,
  recordActivity,
  recordAttempt,
} from '../../core/learningProfile/index.js';
import { logger } from '../../core/logger/index.js';
import { validate } from '../../core/validation/index.js';
import { studentAuth } from '../../legacy/middleware/studentAuth.js';
import type { ServerModule } from '../types.js';
import { mark as markDeterministically } from './marking.js';
import { seconds, TestMeSession, toClient, type StoredQuestion, type TestMeSessionDoc } from './model.js';

export const FEATURE = 'test-me';
const ENGINE_TOOL = '/tools/test-me';

const curriculumSchema = z.object({
  keyStage: z.string().trim().min(2).max(8),
  yearGroup: z.string().trim().min(1).max(32),
  subjectId: z.coerce.number().int().positive(),
  unitId: z.coerce.number().int().positive().optional(),
  /** Absent when the test covers a whole unit (#1109); `unitId` then says which. */
  topicId: z.coerce.number().int().positive().optional(),
});

const startSchema = z
  .object({
    mode: z.enum(['topic', 'weaknesses']).default('topic'),
    // Partial, because weakness mode sends no curriculum at all. Topic mode is checked below
    // against what the engine actually requires (#282).
    curriculum: curriculumSchema.partial().optional(),
    labels: z.record(z.string(), z.string()).optional(),
    count: z.coerce.number().int().min(3).max(10).default(5),
    // The engine has always taken a band; until #288 nothing asked the learner for one, so every
    // test was mixed whatever they wanted.
    difficulty: z.enum(['foundation', 'mixed', 'higher']).default('mixed'),
  })
  .superRefine((value, ctx) => {
    if (value.mode === 'weaknesses') return;
    // A topic, or the whole unit (#1109) — picking one sixth of fractions to be tested on
    // fractions was the old rule, and revising a whole unit is the normal case at the end of a
    // half term.
    if (!value.curriculum?.topicId && !value.curriculum?.unitId) {
      ctx.addIssue({
        code: 'custom',
        path: ['curriculum'],
        message: 'Choose a topic or a unit, or test your weaknesses',
      });
      return;
    }
    // The engine needs the key stage and subject to place the topic; it resolves the year group
    // from the mirror itself. Letting a shorter request through meant the learner saw "Request
    // failed validation" and the only clue was a 422 in the engine's log (#282).
    const missing = (['keyStage', 'subjectId'] as const).filter(
      (field) => !value.curriculum?.[field],
    );
    if (missing.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['curriculum'],
        message: `A test needs the whole curriculum position; missing: ${missing.join(', ')}`,
      });
    }
  });

const answerSchema = z.object({
  questionId: z.string().trim().min(1).max(64),
  answer: z.string().trim().max(500),
  seconds: z.coerce.number().int().min(0).max(3600).optional(),
});

const idParams = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, 'not a session id') });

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

const handle = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => {
  fn(req, res).catch(next);
};

async function ownSession(req: Request, res: Response): Promise<TestMeSessionDoc> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw AppError.notFound('Test not found');
  const session = await TestMeSession.findById(id);
  if (!session || session.userId !== userOf(res).userId) throw AppError.notFound('Test not found');
  return session;
}

type EngineQuestion = StoredQuestion & { correctIndex?: number; explanation?: string };

export const testMeModule: ServerModule = {
  key: 'test-me',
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
      '/test-me/sessions',
      ...learner,
      requireFeature(FEATURE),
      validate({ body: startSchema }),
      handle(async (req, res) => {
        const engine = requireEngine(ctx.engine);
        const user = userOf(res);
        const body = req.body as z.infer<typeof startSchema>;
        // Weakness mode sends no curriculum, so there is nothing to scope there (#562).
        await assertSubjectAllowed(user, body.curriculum?.subjectId, {
          engine: ctx.engine,
          cache: ctx.cache,
        });

        // Weakness mode needs the learner's weakest topics; the engine only sees ids.
        const context: EngineUserContext =
          body.mode === 'weaknesses'
            ? { ...user, weakTopicIds: await getWeakTopicIds(user.userId, { limit: 3 }) }
            : user;

        const generated = await engine.post<{ mode: string; questions: EngineQuestion[] }>(
          `${ENGINE_TOOL}/generate`,
          {
            body: {
              curriculum: body.curriculum,
              mode: body.mode,
              count: body.count,
              difficulty: body.difficulty,
              // Nothing the learner has already been asked, so a second test is a new test.
              excludeQuestionIds: await alreadySeen(user.userId, body.curriculum?.topicId),
            },
            user: context,
          },
        );

        const session = await TestMeSession.create({
          userId: user.userId,
          schoolId: user.schoolId,
          mode: body.mode,
          status: 'in_progress',
          curriculum: body.curriculum ?? {},
          labels: body.labels ?? {},
          questions: generated.questions,
          answers: [],
          startedAt: new Date(),
        });
        res.status(201).json(toClient(session));
      }),
    );

    router.get(
      '/test-me/sessions/:id',
      ...learner,
      featureOn,
      validate({ params: idParams }),
      handle(async (req, res) => {
        res.json(toClient(await ownSession(req, res)));
      }),
    );

    router.post(
      '/test-me/sessions/:id/answers',
      ...learner,
      featureOn,
      validate({ params: idParams, body: answerSchema }),
      handle(async (req, res) => {
        const session = await ownSession(req, res);
        const body = req.body as z.infer<typeof answerSchema>;
        const question = session.questions.find((item) => item.id === body.questionId);
        if (!question) throw AppError.notFound('Question not found in this test');
        if (session.answers.some((answer) => answer.questionId === question.id)) {
          throw new AppError('TEST_ME_ALREADY_ANSWERED', 409, 'That question is already answered');
        }

        const verdict = markDeterministically({
          type: question.type,
          given: body.answer,
          expected: question.answer,
          options: question.options,
          correctIndex: question.correctIndex,
        });

        let correct = verdict.correct;
        let markedBy: 'rules' | 'engine' = 'rules';
        let feedback = question.explanation;

        if (!correct && verdict.needsJudgement && ctx.engine) {
          try {
            const judged = await ctx.engine.post<{ correct: boolean; explanation: string }>(
              `${ENGINE_TOOL}/mark`,
              {
                body: {
                  questionId: question.id,
                  stem: question.stem,
                  expected: question.answer,
                  given: body.answer,
                  keyStage: session.curriculum.keyStage ?? 'KS3',
                  topic: question.topicName ?? '',
                },
                user: userOf(res),
              },
            );
            correct = judged.correct;
            markedBy = 'engine';
            if (judged.explanation) feedback = judged.explanation;
          } catch (error) {
            logger.warn({ sessionId: session.id, reason: String(error) }, 'free-text marking fell back to rules');
          }
        }

        session.answers.push({
          questionId: question.id,
          given: body.answer,
          correct,
          markedBy,
          feedback,
          answeredAt: new Date(),
          seconds: body.seconds,
        });
        session.score = session.answers.filter((answer) => answer.correct).length;
        if (session.answers.length === session.questions.length) {
          session.status = 'complete';
          session.finishedAt = new Date();
        }
        await session.save();

        if (session.status === 'complete') await finish(session, ctx.engine, userOf(res));

        res.json({
          correct,
          expected: question.answer,
          explanation: feedback,
          answered: session.answers.length,
          total: session.questions.length,
          complete: session.status === 'complete',
        });
      }),
    );

    router.get(
      '/test-me/sessions/:id/results',
      ...learner,
      featureOn,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const session = await ownSession(req, res);
        const weak = await getWeakTopics(userOf(res).userId, { limit: 1 });
        // The learner's run of correct answers on the topic they were just tested on.
        const topicId = session.curriculum.topicId ?? session.questions[0]?.topicRef;
        const mastery = topicId ? await LearningMastery.findOne({ userId: session.userId, topicId }).lean() : null;
        const wrong = session.answers.find((answer) => !answer.correct);
        const missedQuestion = wrong && session.questions.find((q) => q.id === wrong.questionId);
        const target = weak[0] ?? (missedQuestion
          ? { topicId: missedQuestion.topicRef ?? null, topicName: missedQuestion.topicName ?? '', accuracy: 0, attempts: 0 }
          : undefined);

        res.json({
          sessionId: session.id,
          mode: session.mode,
          score: session.score,
          total: session.questions.length,
          timeSeconds: seconds(session.startedAt, session.finishedAt ?? new Date()),
          xpEarned: session.xpEarned,
          streak: mastery?.streak ?? 0,
          complete: session.status === 'complete',
          questions: session.questions.map((question) => {
            const answer = session.answers.find((item) => item.questionId === question.id);
            return {
              id: question.id,
              stem: question.stem,
              correct: Boolean(answer?.correct),
              expected: question.answer,
              // Multiple choice is answered by index; the review shows what the learner read.
              given: chosenLabel(question, answer?.given ?? ''),
              explanation: answer?.feedback ?? question.explanation,
              topicRef: question.topicRef ?? null,
              topicName: question.topicName ?? '',
            };
          }),
          recommendation: target ? recommend(session, target) : null,
        });
      }),
    );

    router.get(
      '/test-me/weaknesses',
      ...learner,
      featureOn,
      handle(async (req, res) => {
        res.json({ items: await getWeakTopics(userOf(res).userId, { limit: 5 }) });
      }),
    );

    router.get(
      '/test-me/history',
      ...learner,
      featureOn,
      validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(50).default(10) }) }),
      handle(async (req, res) => {
        const { limit } = req.query as unknown as { limit: number };
        const rows = await TestMeSession.find({ userId: userOf(res).userId })
          .sort({ createdAt: -1 })
          .limit(limit);
        res.json({
          items: rows.map((row) => ({
            id: row._id.toString(),
            mode: row.mode,
            status: row.status,
            score: row.score,
            total: row.questions.length,
            xpEarned: row.xpEarned,
            topic: row.labels?.topic ?? row.questions[0]?.topicName ?? '',
            createdAt: row.createdAt.toISOString(),
          })),
        });
      }),
    );

    app.use('/api', router);
  },
};

/**
 * A finished test: mastery and XP into the learning profile, the verdicts back to the engine so
 * its pool learns which questions work, and an activity entry. None of it may fail the request.
 */
async function finish(
  session: TestMeSessionDoc,
  engine: { post: (path: string, options: Record<string, unknown>) => Promise<unknown> } | null,
  user: EngineUserContext,
): Promise<void> {
  const questions = session.answers.map((answer) => {
    const question = session.questions.find((item) => item.id === answer.questionId);
    return {
      topicId: question?.topicRef ?? 0,
      topicName: question?.topicName,
      correct: answer.correct,
    };
  });

  try {
    const { xp } = await recordAttempt({
      userId: session.userId,
      source: 'test-me',
      questions: questions.filter((question) => question.topicId > 0),
      subjectId: session.curriculum.subjectId,
      keyStage: session.curriculum.keyStage,
      ref: session.id,
    });
    session.xpEarned = xp;
    await session.save();
  } catch (error) {
    logger.warn({ sessionId: session.id, reason: String(error) }, 'attempt not recorded');
  }

  await recordActivity({
    userId: session.userId,
    feature: FEATURE,
    kind: 'test.completed',
    ref: session.id,
    minutes: Math.max(1, Math.round(seconds(session.startedAt, session.finishedAt ?? new Date()) / 60)),
    meta: { score: session.score, total: session.questions.length, mode: session.mode },
  }).catch(() => undefined);

  if (engine) {
    const outcomes = Object.fromEntries(session.answers.map((answer) => [answer.questionId, answer.correct]));
    await engine
      .post(`${ENGINE_TOOL}/outcomes`, { body: { outcomes }, user })
      .catch(() => undefined); // the pool's counters are nice to have, not part of the answer
  }
}

/**
 * What to do next. When the weak topic is the one just tested we know its whole curriculum
 * position, so the link opens the Worksheet Builder already filled in; otherwise the learner goes
 * back to Test Me, where weakness mode works from topic ids alone. A missed question from a
 * whole-unit test has no topic (`null`), so the advice is a worksheet on that unit.
 */
function recommend(session: TestMeSessionDoc, target: { topicId: number | null; topicName: string }) {
  const label = target.topicName || 'Keep practising';
  if ((session.curriculum.topicId ?? null) !== target.topicId) {
    return { type: 'test-me', topicId: target.topicId, label, url: '/test-me?mode=weaknesses' };
  }
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(session.curriculum)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  }
  if (session.labels?.topic) query.set('topic', session.labels.topic);
  return { type: 'worksheet', topicId: target.topicId, label, url: `/worksheets/new?${query.toString()}` };
}

/** The option a learner picked, by the text they saw — free text is already what they typed. */
function chosenLabel(question: StoredQuestion, given: string): string {
  if (!question.options || question.options.length === 0 || !/^\d+$/.test(given)) return given;
  return question.options[Number(given)] ?? given;
}

/** Question ids this learner has already been served, newest tests first (the engine caps at 200). */
async function alreadySeen(userId: string, topicId?: number): Promise<string[]> {
  const filter: Record<string, unknown> = { userId };
  if (topicId) filter['curriculum.topicId'] = topicId;
  const recent = await TestMeSession.find(filter)
    .sort({ createdAt: -1 })
    .limit(20)
    .select('questions.id')
    .lean();
  const ids = new Set<string>();
  for (const session of recent) {
    for (const question of session.questions ?? []) {
      ids.add(question.id);
      if (ids.size >= 200) return [...ids];
    }
  }
  return [...ids];
}
