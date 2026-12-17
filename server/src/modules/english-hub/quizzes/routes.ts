/**
 * English Hub quizzes and Act by Act (#928), mounted by the english-hub module.
 *
 * Learner (published only; anything else is a 404, which the client reads as "no quiz here"):
 *   GET  /api/english-hub/articles/:slug/acts                     act list + completed acts
 *   GET  /api/english-hub/articles/:slug/acts/:actKey             one act, built from the full text
 *   GET  /api/english-hub/articles/:slug/quizzes/:quizKey         a published quiz
 *   POST /api/english-hub/articles/:slug/quizzes/:quizKey/attempts grade, XP once, completion
 *
 * Admin (`admin_token`):
 *   POST   …/admin/articles/:articleId/quizzes/generate           write every quiz (engine job)
 *   GET    …/admin/articles/:articleId/quizzes                    list + generation state (polls)
 *   GET    …/admin/articles/:articleId/quizzes/:quizKey           one quiz with its answers
 *   PATCH  …/admin/articles/:articleId/quizzes/:quizKey           { published?, title?, order? }
 *   DELETE …/admin/articles/:articleId/quizzes/:quizKey
 *   PUT    …/quizzes/:quizKey/questions/:questionId               edit a question
 *   DELETE …/quizzes/:quizKey/questions/:questionId
 */

import type { Router } from 'express';
import jwt from 'jsonwebtoken';
import type { Types } from 'mongoose';
import type { z } from 'zod';
import { requireEngine, type EngineGateway } from '../../../core/engineGateway/index.js';
import { AppError } from '../../../core/errors/index.js';
import { requireFeature } from '../../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../../core/http.js';
import { validate } from '../../../core/validation/index.js';
import { getJwtSecret } from '../../../legacy/config/env.js';
import { adminAuth } from '../../../legacy/middleware/adminAuth.js';
import { studentAuth } from '../../../legacy/middleware/studentAuth.js';
import { EnglishHubFullText, type FullTextDoc } from '../fullText/model.js';
import { adminContext } from '../fullText/service.js';
import { EnglishHubArticle } from '../model.js';
import { publishedSection } from '../sections/routes.js';
import { EnglishHubQuiz, EnglishHubQuizAttempt, type QuizDoc } from './model.js';
import {
  articleParams,
  articleQuestionParams,
  articleQuizParams,
  attemptBody,
  generateBody,
  questionEdit,
  quizEdit,
  slugActParams,
  slugParams,
  slugQuizParams,
} from './schemas.js';
import {
  actSummaries,
  adminQuizView,
  buildAct,
  completedKeys,
  generationOf,
  generationView,
  gradeAttempt,
  pollGeneration,
  quizNotFound,
  quizView,
  scenesOfPart,
  startGeneration,
} from './service.js';
import { derivedQuiz } from './derived.js';

const FEATURE = 'english-hub';

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

const admin: RequestHandler[] = [adminAuth as unknown as RequestHandler, requireFeature(FEATURE)];

function optionalStudentId(req: Request): string | null {
  const token = req.cookies?.student_token;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as { id?: string };
    return decoded?.id ? String(decoded.id) : null;
  } catch {
    return null;
  }
}

function adminId(req: Request): string {
  return String((req as unknown as { admin?: { id?: string } }).admin?.id ?? 'admin');
}

async function publishedArticle(slug: string): Promise<Types.ObjectId> {
  const article = (await EnglishHubArticle.findOne({ slug, published: true }).select('_id').lean()) as {
    _id: Types.ObjectId;
  } | null;
  if (!article) throw quizNotFound();
  return article._id;
}

async function publishedText(articleId: Types.ObjectId): Promise<FullTextDoc> {
  const text = (await EnglishHubFullText.findOne({ articleId, status: 'published' }).exec()) as FullTextDoc | null;
  if (!text || text.parts.length === 0) {
    throw new AppError('ENGLISH_HUB_FULL_TEXT_NOT_FOUND', 404, 'This text is not available yet');
  }
  return text;
}

async function adminArticle(articleId: string) {
  const article = (await EnglishHubArticle.findById(articleId).select('_id title').exec()) as {
    _id: Types.ObjectId;
    title: string;
  } | null;
  if (!article) throw AppError.notFound('Article not found');
  return article;
}

async function adminQuiz(articleId: string, quizKey: string): Promise<QuizDoc> {
  const quiz = (await EnglishHubQuiz.findOne({ articleId, key: quizKey }).exec()) as QuizDoc | null;
  if (!quiz) throw quizNotFound();
  return quiz;
}

type ImportedAct = { key: string; label?: string; title?: string } & Record<string, unknown>;

function importedActs(data: Record<string, unknown> | null): ImportedAct[] {
  const acts = data?.acts;
  return Array.isArray(acts) ? (acts as ImportedAct[]).filter((a) => typeof a?.key === 'string') : [];
}

type LearnerQuiz = Parameters<typeof quizView>[0];

/** The Final Challenge from a published, uploaded Final Quiz document (#961), or null. */
async function importedFinal(articleId: Types.ObjectId): Promise<LearnerQuiz | null> {
  const quiz = (await publishedSection(articleId, 'final-quiz'))?.quiz as Partial<LearnerQuiz> | undefined;
  if (!quiz || !Array.isArray(quiz.questions) || quiz.questions.length === 0) return null;
  return {
    key: 'final',
    kind: 'final',
    title: String(quiz.title ?? 'Final Quiz'),
    status: 'published',
    publishedAt: null,
    articleId,
    questions: uniqueIds(quiz.questions as { id?: unknown }[]),
  } as LearnerQuiz;
}

/** Each question keeps its id unless two share one: then they are numbered in order, `q1`... */
function uniqueIds<T extends { id?: unknown }>(questions: T[]): T[] {
  const ids = questions.map((q) => String(q.id ?? ''));
  if (ids.every(Boolean) && new Set(ids).size === ids.length) return questions;
  return questions.map((q, i) => ({ ...q, id: `q${i + 1}` }));
}

/**
 * The quiz a learner sits. For `final`, an uploaded Final Quiz document wins over a generated
 * one (#1231): the teacher wrote every question in it, however many, while a generated final has
 * 10-15. Other quizzes are the published one, or built from the published pages.
 */
async function learnerQuiz(articleId: Types.ObjectId, quizKey: string): Promise<LearnerQuiz | null> {
  if (quizKey === 'final') {
    const imported = await importedFinal(articleId);
    if (imported) return imported;
  }
  const stored = (await EnglishHubQuiz.findOne({ articleId, key: quizKey, status: 'published' }).lean()) as LearnerQuiz | null;
  if (stored) return stored;
  if (quizKey !== 'final') {
    // Quote practice and the context Quick Check, from the published pages (#1134).
    const [quotations, context] = await Promise.all([
      publishedSection(articleId, 'quotations'),
      publishedSection(articleId, 'context'),
    ]);
    const built = derivedQuiz({ quotations, context }, quizKey);
    return built ? ({ ...built, status: 'published', publishedAt: null, articleId } as LearnerQuiz) : null;
  }
  return null;
}

export function mountQuizzes(router: Router, engine: EngineGateway | null): void {
  // —— learner: Act by Act ——

  router.get(
    '/english-hub/articles/:slug/acts',
    requireFeature(FEATURE),
    validate({ params: slugParams }),
    handle(async (req, res) => {
      const { slug } = req.params as z.infer<typeof slugParams>;
      const articleId = await publishedArticle(slug);
      const userId = optionalStudentId(req);
      const progress = userId ? { completedActKeys: await completedKeys(userId, articleId, 'check') } : null;
      // An imported Act by Act document wins over the acts built from the full text (#961).
      const imported = importedActs(await publishedSection(articleId, 'act-by-act'));
      if (imported.length) {
        res.json({ acts: imported.map((a) => ({ key: a.key, label: a.label ?? '', title: a.title ?? '' })), progress });
        return;
      }
      const text = await publishedText(articleId);
      res.json({ acts: actSummaries(text), progress });
    }),
  );

  router.get(
    '/english-hub/articles/:slug/acts/:actKey',
    requireFeature(FEATURE),
    validate({ params: slugActParams }),
    handle(async (req, res) => {
      const { slug, actKey } = req.params as z.infer<typeof slugActParams>;
      const articleId = await publishedArticle(slug);
      const imported = importedActs(await publishedSection(articleId, 'act-by-act'));
      if (imported.length) {
        const found = imported.find((a) => a.key === actKey);
        if (!found) throw AppError.notFound('Act not found');
        const published = await EnglishHubQuiz.exists({ articleId, key: actKey, status: 'published' });
        res.json({ act: { ...found, quizKey: published ? actKey : null } });
        return;
      }
      const text = await publishedText(articleId);
      const scenes = await scenesOfPart(text.articleId, actKey);
      const quiz = await EnglishHubQuiz.exists({ articleId: text.articleId, key: actKey, status: 'published' });
      const act = buildAct(text, actKey, scenes, quiz ? actKey : null);
      if (!act || scenes.length === 0) throw AppError.notFound('Act not found');
      res.json({ act });
    }),
  );

  // —— learner: quizzes ——

  router.get(
    '/english-hub/articles/:slug/quizzes/:quizKey',
    requireFeature(FEATURE),
    validate({ params: slugQuizParams }),
    handle(async (req, res) => {
      const { slug, quizKey } = req.params as z.infer<typeof slugQuizParams>;
      const articleId = await publishedArticle(slug);
      const quiz = await learnerQuiz(articleId, quizKey);
      if (!quiz) throw quizNotFound();
      res.json({ quiz: quizView(quiz) });
    }),
  );

  router.post(
    '/english-hub/articles/:slug/quizzes/:quizKey/attempts',
    studentAuth as unknown as RequestHandler,
    requireFeature(FEATURE),
    validate({ params: slugQuizParams, body: attemptBody }),
    handle(async (req, res) => {
      const { slug, quizKey } = req.params as z.infer<typeof slugQuizParams>;
      const { answers } = req.body as z.infer<typeof attemptBody>;
      const articleId = await publishedArticle(slug);
      const quiz = await learnerQuiz(articleId, quizKey);
      if (!quiz) throw quizNotFound();
      const userId = String((req as unknown as { student?: { id?: string } }).student?.id ?? '');
      if (!userId) throw AppError.unauthorized();
      res.json(await gradeAttempt(userId, articleId, quiz, answers));
    }),
  );

  // —— admin ——

  const base = '/english-hub/admin/articles/:articleId/quizzes';

  router.post(
    `${base}/generate`,
    ...admin,
    validate({ params: articleParams, body: generateBody }),
    handle(async (req, res) => {
      const { articleId } = req.params as z.infer<typeof articleParams>;
      const { includeFinal } = req.body as z.infer<typeof generateBody>;
      const article = await adminArticle(articleId);
      if ((await generationOf(articleId))?.status === 'running') {
        throw new AppError('ENGLISH_HUB_QUIZZES_RUNNING', 409, 'Quizzes are already being written for this text');
      }
      const jobId = await startGeneration(requireEngine(engine), article, includeFinal, adminContext(adminId(req)));
      res.status(202).json({ jobId, status: 'running' });
    }),
  );

  router.get(
    base,
    ...admin,
    validate({ params: articleParams }),
    handle(async (req, res) => {
      const { articleId } = req.params as z.infer<typeof articleParams>;
      await adminArticle(articleId);
      let gen = await generationOf(articleId);
      if (gen?.status === 'running') gen = await pollGeneration(requireEngine(engine), gen, adminContext(adminId(req)));
      const quizzes = (await EnglishHubQuiz.find({ articleId }).sort({ kind: 1, key: 1 }).lean()) as {
        key: string;
        kind: string;
        title: string;
        status: string;
        questions: unknown[];
      }[];
      res.json({
        generation: generationView(gen),
        quizzes: quizzes.map((q) => ({
          key: q.key,
          kind: q.kind,
          title: q.title,
          status: q.status,
          questionCount: q.questions.length,
        })),
      });
    }),
  );

  router.get(
    `${base}/:quizKey`,
    ...admin,
    validate({ params: articleQuizParams }),
    handle(async (req, res) => {
      const { articleId, quizKey } = req.params as z.infer<typeof articleQuizParams>;
      res.json({ quiz: adminQuizView(await adminQuiz(articleId, quizKey)) });
    }),
  );

  router.patch(
    `${base}/:quizKey`,
    ...admin,
    validate({ params: articleQuizParams, body: quizEdit }),
    handle(async (req, res) => {
      const { articleId, quizKey } = req.params as z.infer<typeof articleQuizParams>;
      const edit = req.body as z.infer<typeof quizEdit>;
      const quiz = await adminQuiz(articleId, quizKey);
      if (edit.title !== undefined) quiz.title = edit.title;
      if (edit.order) {
        const current = quiz.toObject().questions;
        const ids = current.map((q: { id: string }) => q.id);
        if (edit.order.length !== ids.length || !ids.every((id: string) => edit.order!.includes(id))) {
          throw AppError.badRequest('ENGLISH_HUB_BAD_ORDER', 'The order must list every question once');
        }
        quiz.questions = edit.order.map((id) => current.find((q: { id: string }) => q.id === id)!);
      }
      if (edit.published !== undefined) {
        if (edit.published && quiz.questions.length === 0) {
          throw AppError.badRequest('ENGLISH_HUB_EMPTY_QUIZ', 'A quiz needs questions before it is published');
        }
        quiz.status = edit.published ? 'published' : 'draft';
        quiz.publishedAt = edit.published ? new Date() : null;
      }
      await quiz.save();
      res.json({ quiz: adminQuizView(quiz) });
    }),
  );

  router.delete(
    `${base}/:quizKey`,
    ...admin,
    validate({ params: articleQuizParams }),
    handle(async (req, res) => {
      const { articleId, quizKey } = req.params as z.infer<typeof articleQuizParams>;
      const removed = await EnglishHubQuiz.deleteOne({ articleId, key: quizKey });
      if (!removed.deletedCount) throw quizNotFound();
      await EnglishHubQuizAttempt.deleteMany({ articleId, quizKey });
      res.status(204).send();
    }),
  );

  router.put(
    `${base}/:quizKey/questions/:questionId`,
    ...admin,
    validate({ params: articleQuestionParams, body: questionEdit }),
    handle(async (req, res) => {
      const { articleId, quizKey, questionId } = req.params as z.infer<typeof articleQuestionParams>;
      const body = req.body as z.infer<typeof questionEdit>;
      const quiz = await adminQuiz(articleId, quizKey);
      const current = quiz.toObject().questions as { id: string; sceneKey?: string | null }[];
      const index = current.findIndex((q) => q.id === questionId);
      if (index < 0) throw AppError.notFound('Question not found');
      quiz.questions = current.map((q, i) =>
        i === index ? { ...body, takeaway: body.takeaway ?? null, id: q.id, sceneKey: q.sceneKey ?? null } : q,
      ) as typeof quiz.questions;
      await quiz.save();
      res.json({ quiz: adminQuizView(quiz) });
    }),
  );

  router.delete(
    `${base}/:quizKey/questions/:questionId`,
    ...admin,
    validate({ params: articleQuestionParams }),
    handle(async (req, res) => {
      const { articleId, quizKey, questionId } = req.params as z.infer<typeof articleQuestionParams>;
      const quiz = await adminQuiz(articleId, quizKey);
      const current = quiz.toObject().questions as { id: string }[];
      if (!current.some((q) => q.id === questionId)) throw AppError.notFound('Question not found');
      quiz.questions = current.filter((q) => q.id !== questionId) as typeof quiz.questions;
      await quiz.save();
      res.json({ quiz: adminQuizView(quiz) });
    }),
  );

}
