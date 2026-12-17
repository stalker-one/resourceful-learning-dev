/**
 * Lesson Evaluations (#1241, slides 34-35): `/api/lesson-studio/evaluations` and a lesson's
 * reflection.
 *
 *   GET    /evaluations?classId=&q=      { awaiting, previous }: taught lessons with no reflection,
 *                                        and reflections, newest first, searchable by class or title
 *   PUT    /lessons/:id/evaluation       record or change the reflection; the lesson becomes taught
 *   DELETE /lessons/:id/evaluation       remove it (the lesson stays taught)
 *
 * A reflection the teacher opts in to planning reaches the engine through `contextFor` the next
 * time a lesson for that class is planned (`reflectionsFor`, the latest three).
 */

import type { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../core/errors/index.js';
import { validate } from '../../core/validation/index.js';
import { handle, idParam, ownerOf } from './access.js';
import { StudioClass, type ClassDoc } from './classes.js';
import { EVALUATION_OUTCOMES, StudioLesson, type LessonDoc } from './lessonModel.js';
import { evaluationOf, findOwnLesson, toSummary, type EvaluationView, type LessonSummary } from './lessons.js';

const evaluationBody = z.object({
  outcome: z.enum(EVALUATION_OUTCOMES),
  nextTime: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
  notes: z.string().trim().max(2000).default(''),
  useForPlanning: z.boolean().default(true),
});

const listQuery = z.object({
  classId: z.string().trim().max(64).default(''),
  q: z.string().trim().max(80).default(''),
});

export type EvaluationRow = LessonSummary & { evaluation: EvaluationView | null };

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Newest teaching first: the lesson's date, else when it was last changed. */
const taughtOn = (row: EvaluationRow) => row.date || row.updatedAt.slice(0, 10);

export function evaluationRoutes(router: Router): void {
  router.get(
    '/evaluations',
    validate({ query: listQuery }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const { classId, q } = req.query as unknown as z.infer<typeof listQuery>;
      const classes = await StudioClass.find({ ownerId }).lean<ClassDoc[]>();
      const names = new Map(classes.map((cls) => [cls._id.toString(), cls.name]));
      const filter: Record<string, unknown> = {
        ownerId,
        archived: { $ne: true },
        $or: [{ status: 'taught' }, { 'evaluation.outcome': { $exists: true } }],
      };
      if (classId) filter.classId = classId;
      const docs = await StudioLesson.find(filter).sort({ updatedAt: -1 }).limit(500).lean<LessonDoc[]>();
      const match = q ? new RegExp(escape(q), 'i') : null;
      const rows = docs
        .map((doc): EvaluationRow => ({ ...toSummary(doc, names.get(doc.classId) ?? ''), evaluation: evaluationOf(doc) }))
        .filter((row) => !match || match.test(row.className) || match.test(row.title) || match.test(row.subject));
      const awaiting = rows.filter((row) => !row.evaluation).sort((a, b) => taughtOn(b).localeCompare(taughtOn(a)));
      const previous = rows
        .filter((row) => row.evaluation)
        .sort((a, b) => (b.evaluation?.recordedAt ?? '').localeCompare(a.evaluation?.recordedAt ?? ''));
      res.json({ awaiting, previous });
    }),
  );

  router.put(
    '/lessons/:id/evaluation',
    validate({ body: evaluationBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const lesson = await findOwnLesson(ownerId, idParam(req, 'id', 'That lesson'));
      if (!lesson.plan) throw AppError.badRequest('VALIDATION_ERROR', 'Create the lesson before recording how it went');
      const body = req.body as z.infer<typeof evaluationBody>;
      const evaluation = { ...body, nextTime: [...new Set(body.nextTime)], recordedAt: new Date() };
      await StudioLesson.updateOne({ _id: lesson._id }, { $set: { evaluation, status: 'taught' } });
      const saved = await findOwnLesson(ownerId, lesson._id.toString());
      const cls = await StudioClass.findOne({ _id: saved.classId, ownerId }).lean<ClassDoc | null>();
      res.json({ ...toSummary(saved, cls?.name ?? ''), evaluation: evaluationOf(saved) } satisfies EvaluationRow);
    }),
  );

  router.delete(
    '/lessons/:id/evaluation',
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const lesson = await findOwnLesson(ownerId, idParam(req, 'id', 'That lesson'));
      await StudioLesson.updateOne({ _id: lesson._id }, { $unset: { evaluation: 1 } });
      res.status(204).end();
    }),
  );
}
