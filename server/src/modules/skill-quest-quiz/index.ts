/**
 * `/api/quizzes` — the Skill Quest topic quiz, generated rather than typed (#638).
 *
 *   GET  /api/quizzes/:id          five questions for this topic, answers withheld
 *   POST /api/quizzes/:id/attempt  mark them, record the attempt, move the learner's progress
 *
 * Mounted **before** `legacy/routes/quizzes.js`, which keeps the same two paths. With the flag on
 * these answer and the legacy handlers are never reached; with it off the legacy ones serve the
 * hand-typed questions exactly as before. Nothing migrates, nothing is deleted, and the way back
 * is turning the flag off.
 *
 * `:id` is whatever is already in the url — an admin `Quiz` or a `Topic` — so every existing link
 * keeps working and a topic nobody built a quiz for now has one. `GET /:id/attempt/last` stays
 * with the legacy router: it reads `QuizAttempt`, which this still writes.
 */

import { Router } from 'express';
import { z } from 'zod';
import { requireSubscription } from '../../core/entitlements/subscription.js';
import { refuseWrongSubject } from '../../core/entitlements/refuse.js';
import { AppError } from '../../core/errors/index.js';
import type { EngineUserContext } from '../../core/engineGateway/index.js';
import { engineUserFor } from '../../core/engineGateway/requestUser.js';
import { isFeatureOn } from '../../core/features/index.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import QuizAttempt from '../../legacy/models/QuizAttempt.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import { isStudentAccount, studentAuth } from '../../legacy/middleware/studentAuth.js';
import { STATUS_POINTS } from '../../legacy/utils/skillPoints.js';
import type { ServerModule } from '../types.js';
import { forLearner, type GeneratedQuestion } from './model.js';
import {
  ensurePool,
  lastSubmittedSession,
  mark,
  openSession,
  resolveTarget,
  startSession,
  type Band,
} from './service.js';

export const FEATURE = 'skill-quest-quiz';

const idParams = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, 'not a quiz id') });
const attemptBody = z.object({ answers: z.array(z.union([z.number().int(), z.null()])).max(50) });

/** The same bands Skill Quest has always awarded points for. */
const statusForScore = (pct: number): keyof typeof STATUS_POINTS => {
  if (pct >= 90) return 'champion';
  if (pct >= 70) return 'stronger';
  if (pct >= 1) return 'learning';
  return 'not_started';
};

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

const learnerId = (req: Request): string => String((req as Request & { student: { id: string } }).student.id);

/** The engine wants a signed user context; a learner who has one gets better scoping. */
async function engineUser(req: Request): Promise<EngineUserContext> {
  const user = await engineUserFor(req).catch(() => null);
  if (user) return user;
  return { userId: learnerId(req), role: 'student', schoolId: 'default' } as EngineUserContext;
}

export const skillQuestQuizModule: ServerModule = {
  key: 'skill-quest-quiz',
  feature: FEATURE,
  mount(app, ctx) {
    const router = Router();
    // Read off the injected config rather than the ambient environment, so a test can mount this
    // module with the flag on without reaching into `process.env`.
    const featureOn: RequestHandler = (req, res, next) => {
      if (!isFeatureOn(FEATURE, ctx.config.featuresEnabled)) {
        res.status(404).json({ code: 'NOT_FOUND', message: 'API route not found', requestId: req.requestId });
        return;
      }
      next();
    };
    const learner: RequestHandler[] = [studentAuth as unknown as RequestHandler, requireSubscription()];

    /**
     * Start, or come back to, a quiz.
     *
     * A refresh mid-quiz returns the same questions rather than reshuffling them — losing your
     * place because the page reloaded is the sort of thing a ten-year-old does not forgive.
     */
    router.get(
      '/quizzes/:id',
      featureOn,
      ...learner,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const target = await resolveTarget(String(req.params.id));
        if (!target) throw AppError.notFound('Quiz not found');
        // A quiz is reachable by its own url, so the plan's subject is checked here too (#562).
        if (await refuseWrongSubject(req, res, target.subject)) return;

        const band: Band = 'mixed';
        const userId = learnerId(req);
        let session = await openSession(target.id, userId);
        if (!session) {
          const pool = await ensurePool(target, band, {
            engine: ctx.engine,
            user: await engineUser(req),
          });
          session = await startSession(target, band, userId, pool);
        }

        res.json({
          id: target.id,
          sessionId: String(session._id),
          title: target.title,
          subject: target.subject,
          unit: target.unit,
          generated: true,
          questions: (session.questions as GeneratedQuestion[]).map(forLearner),
        });
      }),
    );

    /**
     * How the topic page knows whether this quiz has been taken.
     *
     * The legacy route reads `QuizAttempt` by the admin quiz's id, which a generated quiz does not
     * have — and for a topic with no admin quiz the id in the url is a `Topic`, so it answered 404
     * and the page said "Not yet tested" forever. Here the learner's last finished session finds
     * its attempt, and the answer keeps the shape the page already reads.
     */
    router.get(
      '/quizzes/:id/attempt/last',
      featureOn,
      studentAuth as unknown as RequestHandler,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const target = await resolveTarget(String(req.params.id));
        if (!target) throw AppError.notFound('Quiz not found');
        const userId = learnerId(req);
        const session = await lastSubmittedSession(target.id, userId);
        const attempt = session
          ? await QuizAttempt.findOne({ userId, quizId: session._id }).sort({ createdAt: -1 }).lean()
          : null;
        if (!attempt) {
          res.json({ attempt: null, status: 'not_started' });
          return;
        }
        res.json({
          attempt: {
            id: String(attempt._id),
            correct: attempt.correctCount || 0,
            total: attempt.totalQuestions || 0,
            scorePct: attempt.scorePct || 0,
            passed: !!attempt.passed,
            ts: attempt.createdAt,
          },
          status: statusForScore(attempt.scorePct || 0),
        });
      }),
    );

    router.post(
      '/quizzes/:id/attempt',
      featureOn,
      ...learner,
      validate({ params: idParams, body: attemptBody }),
      handle(async (req, res) => {
        const target = await resolveTarget(String(req.params.id));
        if (!target) throw AppError.notFound('Quiz not found');
        // Points and progress for a subject the plan does not cover would be the way around it.
        if (await refuseWrongSubject(req, res, target.subject)) return;

        const userId = learnerId(req);
        const session = await openSession(target.id, userId);
        if (!session) {
          // Marking anything but the questions we asked would be marking the wrong quiz.
          throw new AppError(
            'QUIZ_SESSION_EXPIRED',
            409,
            'This quiz has expired. Open it again for a fresh set of questions.',
          );
        }

        const { answers } = req.body as z.infer<typeof attemptBody>;
        const questions = session.questions as GeneratedQuestion[];
        const marked = mark(questions, answers, Number(session.passThresholdPct ?? 70));

        session.submittedAt = new Date();
        await session.save();

        const attempt = await QuizAttempt.create({
          userId,
          quizId: session._id,
          // `null` is an unanswered question. The legacy schema types answers as numbers; Mongoose
          // stores the nulls as it always has, so only the type needs telling.
          answers: answers as number[],
          correctCount: marked.correct,
          totalQuestions: marked.total,
          scorePct: marked.scorePct,
          passed: marked.passed,
        });

        // The topic is the skill, and a generated quiz always knows its topic — so the guesswork
        // the legacy route needed (find a Skill, or every topic in the unit) has nothing to do.
        const status = statusForScore(marked.scorePct);
        if (await isStudentAccount(userId)) {
          await SkillProgress.findOneAndUpdate(
            { userId, skillId: session.topicId },
            { $set: { status, points: STATUS_POINTS[status] } },
            { upsert: true },
          );
        }

        res.json({
          success: true,
          attempt: {
            id: String(attempt._id),
            correct: marked.correct,
            total: marked.total,
            scorePct: marked.scorePct,
            passed: marked.passed,
          },
          // Same shape as the legacy attempt route — results show right/wrong after submit.
          // Retries sample a fresh set from the pool, so this does not make the next attempt free.
          review: marked.review,
        });
      }),
    );

    app.use('/api', router);
  },
};
