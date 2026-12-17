/**
 * `/api/exam-plans` — My Exam Planner (spec: `docs/tools/my-exam-plan.md`, #1149).
 *
 *   GET    /api/exam-plans                     the learner's plans, and who the planner is open to
 *   POST   /api/exam-plans                     a new plan: a name, the first and last exam date
 *   PUT    /api/exam-plans/:id                 rename it or move its dates
 *   PUT    /api/exam-plans/:id/key-stage       which key stage's subjects it offers
 *   DELETE /api/exam-plans/:id
 *   POST   /api/exam-plans/:id/exams           an exam inside those dates
 *   PUT    /api/exam-plans/:id/exams/:examId
 *   DELETE /api/exam-plans/:id/exams/:examId
 *
 * **Only exams are stored here.** The revision shown around them is the learner's Revision
 * Planner (`/api/learning/revision-plans`), read and written where it already lives. A second copy
 * would be two calendars that disagree by the first weekend.
 */

import { Router } from 'express';
import type { EngineUserContext } from '../../core/engineGateway/index.js';
import { engineUserFor } from '../../core/engineGateway/requestUser.js';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { studentAuth } from '../../legacy/middleware/studentAuth.js';
import type { ServerModule } from '../types.js';
import {
  examBodySchema,
  examParamsSchema,
  keyStageBodySchema,
  planBodySchema,
  planParamsSchema,
  type ExamBody,
  type PlanBody,
} from './schemas.js';
import { addExam, createPlan, deleteExam, deletePlan, listPlans, setKeyStage, updateExam, updatePlan } from './service.js';

export const FEATURE = 'exam-plan';

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

/**
 * Sign-in, then the effective plan (a child on a family plan never bought one), then learners
 * only: nobody else has a Revision Planner for these exams to sit in.
 */
const learner: RequestHandler[] = [
  studentAuth as unknown as RequestHandler,
  (req: Request, res: Response, next: NextFunction) => {
    engineUserFor(req)
      .then((user) => {
        if (!user) throw AppError.unauthorized();
        if (user.role !== 'student') {
          throw new AppError('EXAM_PLAN_FORBIDDEN', 403, 'Only a learner can keep an exam plan.');
        }
        req.user = { role: user.role, plan: user.plan };
        res.locals.engineUser = user;
        next();
      })
      .catch(next);
  },
  requireFeature(FEATURE),
];

const userId = (res: Response): string => (res.locals.engineUser as EngineUserContext).userId;

export const examPlanModule: ServerModule = {
  key: 'exam-plan',
  feature: FEATURE,
  mount(app, ctx) {
    const router = Router();
    router.use(...learner);

    router.get(
      '/',
      handle(async (_req, res) => {
        res.json({ plans: await listPlans(userId(res)), access: ctx.config.examPlanAccess });
      }),
    );

    router.post(
      '/',
      validate({ body: planBodySchema }),
      handle(async (req, res) => {
        res.status(201).json(await createPlan(userId(res), req.body as PlanBody));
      }),
    );

    router.put(
      '/:id',
      validate({ params: planParamsSchema, body: planBodySchema }),
      handle(async (req, res) => {
        res.json(await updatePlan(userId(res), String(req.params.id), req.body as PlanBody));
      }),
    );

    router.put(
      '/:id/key-stage',
      validate({ params: planParamsSchema, body: keyStageBodySchema }),
      handle(async (req, res) => {
        const { keyStage } = req.body as { keyStage: string };
        res.json(await setKeyStage(userId(res), String(req.params.id), keyStage));
      }),
    );

    router.delete(
      '/:id',
      validate({ params: planParamsSchema }),
      handle(async (req, res) => {
        await deletePlan(userId(res), String(req.params.id));
        res.status(204).end();
      }),
    );

    router.post(
      '/:id/exams',
      validate({ params: planParamsSchema, body: examBodySchema }),
      handle(async (req, res) => {
        res.status(201).json(await addExam(userId(res), String(req.params.id), req.body as ExamBody));
      }),
    );

    router.put(
      '/:id/exams/:examId',
      validate({ params: examParamsSchema, body: examBodySchema }),
      handle(async (req, res) => {
        const { id, examId } = req.params;
        res.json(await updateExam(userId(res), String(id), String(examId), req.body as ExamBody));
      }),
    );

    router.delete(
      '/:id/exams/:examId',
      validate({ params: examParamsSchema }),
      handle(async (req, res) => {
        const { id, examId } = req.params;
        res.json(await deleteExam(userId(res), String(id), String(examId)));
      }),
    );

    app.use('/api/exam-plans', router);
  },
};
