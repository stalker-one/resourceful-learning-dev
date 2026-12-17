/**
 * Lesson Planner (#1237, design slides 16-21): a lesson in three steps, saved as the teacher goes.
 *
 *   GET    /api/lesson-studio/lessons?classId=&status=      the teacher's lessons, newest first
 *   POST   /api/lesson-studio/lessons                       start a draft (from a class, a slot)
 *   GET    /api/lesson-studio/lessons/:id
 *   PATCH  /api/lesson-studio/lessons/:id                   autosave any planner field
 *   DELETE /api/lesson-studio/lessons/:id
 *   POST   /api/lesson-studio/lessons/:id/goals             step 1: three suggested goals
 *   POST   /api/lesson-studio/lessons/:id/shape             step 2: the shaped lesson (saved)
 *   POST   /api/lesson-studio/lessons/:id/generate          step 3: start the lesson job
 *   GET    /api/lesson-studio/lessons/:id/events            SSE: progress, then `ready`/`failed`
 *   POST   /api/lesson-studio/lessons/:id/regenerate        rewrite one tab of the lesson
 *
 * My Lessons (#1238, slides 23-24):
 *
 *   GET    /api/lesson-studio/lessons?view=active|archived|all
 *   POST   /api/lesson-studio/lessons/:id/duplicate         a draft copy, not linked to the timetable
 *   POST   /api/lesson-studio/lessons/:id/adapt             the lesson re-planned for another class
 *   GET    /api/lesson-studio/lessons/:id/download          ?layout=&format=docx|pptx|pdf, the file (#1304)
 *   GET    /api/lesson-studio/lessons/:id/preview           the lesson in a built-in layout, as an outline (#1285)
 *
 * The class profile is read fresh for every AI call, so a lesson always plans for the class as
 * it is now. The engine job is followed in the background and through the SSE relay, and
 * whichever sees the result first stores it, so a closed tab never loses a lesson.
 */

import { Router } from 'express';
import { z } from 'zod';
import {
  formatSse,
  relaySse,
  requireEngine,
  writeSseHeaders,
  type EngineGateway,
  type EngineUserContext,
  type SseEvent,
} from '../../core/engineGateway/index.js';
import { AppError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { validate } from '../../core/validation/index.js';
import type { Response } from '../../core/http.js';
import User from '../../legacy/models/User.js';
import { ENGINE_TOOL, handle, idParam, ownerOf, userOf } from './access.js';
import { findOwnClass, StudioClass, type ClassDoc } from './classes.js';
import { BREAKDOWNS, LESSON_STATUSES, MAX_SECTION_WORDS, PHASES, StudioLesson, type LessonDoc } from './lessonModel.js';
import { HUB_CURRICULUM, loadProfile } from './profile.js';
import { StudioSlot } from './slotModel.js';
import { BUILT_IN_LAYOUTS, defaultLayoutFor, schoolKeyFor } from './templateModel.js';

/** What a lesson downloads as (#1304). */
export const LESSON_FORMATS = ['docx', 'pptx', 'pdf'] as const;
export type LessonFormat = (typeof LESSON_FORMATS)[number];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const chip = z.string().trim().min(1).max(60);

const sectionSchema = z.object({
  phase: z.enum(PHASES),
  title: z.string().trim().max(80).default(''),
  minutes: z.coerce.number().int().min(0).max(180).default(0),
  teacherNotes: z.string().trim().max(1500).default(''),
  words: z.coerce.number().int().min(0).max(MAX_SECTION_WORDS).default(0),
  breakdown: z.enum(BREAKDOWNS).default(''),
});

export type SectionView = z.infer<typeof sectionSchema>;

/** Starter, Main and Plenary are there from the start (slide 19). */
export const DEFAULT_SECTIONS = (duration: number) => {
  const starter = Math.max(5, Math.round(duration / 6));
  const plenary = Math.max(5, Math.round(duration / 6));
  return [
    { phase: 'starter' as const, title: 'Starter', minutes: starter, teacherNotes: '', words: 0, breakdown: '' as const },
    { phase: 'main' as const, title: 'Main activities', minutes: duration - starter - plenary, teacherNotes: '', words: 0, breakdown: '' as const },
    { phase: 'plenary' as const, title: 'Plenary', minutes: plenary, teacherNotes: '', words: 0, breakdown: '' as const },
  ];
};

const createBody = z.object({
  classId: z.string().trim().min(1, 'Choose a class'),
  slotId: z.string().trim().default(''),
  date: z.union([z.literal(''), z.string().regex(DATE)]).default(''),
  topic: z.string().trim().max(160).default(''),
});

/** Everything the planner autosaves. Each field is optional: a PATCH sends only what changed. */
const patchBody = z
  .object({
    classId: z.string().trim().min(1),
    slotId: z.string().trim(),
    date: z.union([z.literal(''), z.string().regex(DATE)]),
    status: z.enum(LESSON_STATUSES),
    step: z.coerce.number().int().min(1).max(3),
    title: z.string().trim().max(160),
    unit: z.string().trim().max(160),
    hubUnitId: z.coerce.number().int().positive().nullable(),
    topic: z.string().trim().max(160),
    hubTopicId: z.coerce.number().int().positive().nullable(),
    duration: z.coerce.number().int().min(20).max(180),
    goal: z.string().trim().max(400),
    standards: z.string().trim().max(2000),
    sections: z.array(sectionSchema).min(1).max(8),
    resources: z.array(chip).max(20),
    differentiation: z.array(chip).max(20),
    assessment: z.array(chip).max(20),
    instructions: z.string().trim().max(2000),
    plan: z.record(z.string(), z.unknown()),
    favourite: z.boolean(),
    archived: z.boolean(),
    outputFormat: z.enum(LESSON_FORMATS),
  })
  .partial();

const listQuery = z.object({
  classId: z.string().trim().optional(),
  status: z.enum(LESSON_STATUSES).optional(),
  view: z.enum(['active', 'archived', 'all']).default('active'),
});

const adaptBody = z.object({ classId: z.string().trim().min(1, 'Choose a class') });

const goalsBody = z.object({ currentGoal: z.string().trim().max(400).default('') });

export const SECTIONS = ['overview', 'script', 'activities', 'resources', 'assessment'] as const;

const regenerateBody = z.object({
  section: z.enum(SECTIONS),
  instructions: z.string().trim().max(1000).default(''),
});

// --- views ----------------------------------------------------------------------------------------

export type LessonSummary = {
  id: string;
  classId: string;
  className: string;
  slotId: string;
  date: string;
  status: string;
  step: number;
  title: string;
  subject: string;
  yearGroup: string;
  topic: string;
  duration: number;
  favourite: boolean;
  archived: boolean;
  /** Word, PowerPoint slides or PDF (#1304). */
  outputFormat: LessonFormat;
  hasPlan: boolean;
  /** The teacher has recorded a reflection on it (#1241). */
  evaluated: boolean;
  updatedAt: string;
  createdAt: string;
};

export type LessonView = LessonSummary & {
  unit: string;
  hubUnitId: number | null;
  hubTopicId: number | null;
  goal: string;
  standards: string;
  sections: SectionView[];
  resources: string[];
  differentiation: string[];
  assessment: string[];
  instructions: string;
  shape: unknown;
  plan: unknown;
  qa: unknown[];
  generation: { state: string; percent: number; message: string; error: string };
  evaluation: EvaluationView | null;
};

export type EvaluationView = { outcome: string; nextTime: string[]; notes: string; useForPlanning: boolean; recordedAt: string };

export function evaluationOf(doc: Pick<LessonDoc, 'evaluation'>): EvaluationView | null {
  const evaluation = doc.evaluation;
  if (!evaluation?.outcome) return null;
  return {
    outcome: evaluation.outcome,
    nextTime: [...(evaluation.nextTime ?? [])],
    notes: evaluation.notes ?? '',
    useForPlanning: evaluation.useForPlanning !== false,
    recordedAt: iso(evaluation.recordedAt),
  };
}

/** A saved section as the client and engine see it; older lessons have no detail settings yet. */
export const sectionOf = (s: NonNullable<LessonDoc['sections']>[number]): SectionView => ({
  phase: s.phase as SectionView['phase'],
  title: s.title ?? '',
  minutes: s.minutes ?? 0,
  teacherNotes: s.teacherNotes ?? '',
  words: s.words ?? 0,
  breakdown: (s.breakdown ?? '') as SectionView['breakdown'],
});

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : String(value ?? ''));

/** The title a list shows: the AI's lesson title, else the topic, else "Untitled lesson". */
export const titleOf = (doc: LessonDoc) => {
  const planTitle = (doc.plan as { overview?: { title?: string } } | undefined)?.overview?.title;
  return doc.title || planTitle || doc.topic || 'Untitled lesson';
};

export function toSummary(doc: LessonDoc, className = ''): LessonSummary {
  return {
    id: doc._id.toString(),
    classId: doc.classId,
    className,
    slotId: doc.slotId ?? '',
    date: doc.date ?? '',
    status: doc.status ?? 'draft',
    step: doc.step ?? 1,
    title: titleOf(doc),
    subject: doc.subject ?? '',
    yearGroup: doc.yearGroup ?? '',
    topic: doc.topic ?? '',
    duration: doc.duration ?? 60,
    favourite: Boolean(doc.favourite),
    archived: Boolean(doc.archived),
    outputFormat: LESSON_FORMATS.includes(doc.outputFormat as LessonFormat) ? (doc.outputFormat as LessonFormat) : 'docx',
    hasPlan: Boolean(doc.plan),
    evaluated: Boolean(doc.evaluation?.outcome),
    updatedAt: iso(doc.updatedAt),
    createdAt: iso(doc.createdAt),
  };
}

export function toLessonView(doc: LessonDoc, className = ''): LessonView {
  const generation = doc.generation ?? { state: 'idle', percent: 0, message: '', error: '' };
  return {
    ...toSummary(doc, className),
    unit: doc.unit ?? '',
    hubUnitId: doc.hubUnitId ?? null,
    hubTopicId: doc.hubTopicId ?? null,
    goal: doc.goal ?? '',
    standards: doc.standards ?? '',
    sections: (doc.sections ?? []).map(sectionOf),
    resources: [...(doc.resources ?? [])],
    differentiation: [...(doc.differentiation ?? [])],
    assessment: [...(doc.assessment ?? [])],
    instructions: doc.instructions ?? '',
    shape: doc.shape ?? null,
    plan: doc.plan ?? null,
    qa: [...(doc.qa ?? [])],
    generation: {
      state: generation.state ?? 'idle',
      percent: generation.percent ?? 0,
      message: generation.message ?? '',
      error: generation.error ?? '',
    },
    evaluation: evaluationOf(doc),
  };
}

// --- loading --------------------------------------------------------------------------------------

export async function findOwnLesson(ownerId: string, id: string): Promise<LessonDoc> {
  const doc = await StudioLesson.findOne({ _id: id, ownerId }).lean<LessonDoc>();
  if (!doc) throw AppError.notFound('That lesson was not found');
  return doc;
}

async function viewOf(ownerId: string, doc: LessonDoc): Promise<LessonView> {
  const cls = await findOwnClass(ownerId, doc.classId).catch(() => null);
  return toLessonView(doc, cls?.name ?? '');
}

/** The slot a lesson is linked to must be the teacher's own lesson slot for that class. */
async function checkSlot(ownerId: string, classId: string, slotId: string): Promise<void> {
  if (!slotId) return;
  const slot = await StudioSlot.findOne({ _id: slotId, ownerId }).lean<{ classId?: string } | null>().catch(() => null);
  if (!slot || slot.classId !== classId) {
    throw AppError.badRequest('VALIDATION_ERROR', 'That timetable lesson is not one of this class’s lessons');
  }
}

// --- the engine payloads -------------------------------------------------------------------------

/** The class and lesson as every planner prompt sees them (engine `LessonContext`). */
export async function contextFor(ownerId: string, lesson: LessonDoc, cls: ClassDoc): Promise<Record<string, unknown>> {
  const profile = await loadProfile(ownerId);
  const curriculumName = cls.curriculumName || profile.curriculumName || '';
  return {
    subject: lesson.subject || cls.subject,
    yearGroup: lesson.yearGroup || cls.yearGroup || '',
    curriculumName,
    curriculumKind: curriculumName === HUB_CURRICULUM ? 'hub' : 'other',
    className: cls.name,
    attainment: cls.attainment ?? '',
    needs: [...(cls.needs ?? [])].slice(0, 30),
    priorLearning: cls.priorLearning ?? '',
    supportGroups: (cls.supportGroups ?? []).slice(0, 12).map((g) => ({ name: g.name, strategy: g.strategy ?? '' })),
    pupils: (cls.pupils ?? []).slice(0, 60).map((p) => ({ code: p.code, groups: [...(p.groups ?? [])].slice(0, 12), note: p.note ?? '' })),
    unit: lesson.unit ?? '',
    topic: lesson.topic,
    durationMinutes: lesson.duration ?? 60,
    teacherStandards: lesson.standards ?? '',
    reflections: await reflectionsFor(ownerId, cls._id.toString(), lesson._id?.toString()),
  };
}

/** The latest reflections on this class the teacher opted in to planning with, newest first (#1241). */
export async function reflectionsFor(ownerId: string, classId: string, exceptId?: string) {
  const filter: Record<string, unknown> = { ownerId, classId, 'evaluation.useForPlanning': true };
  if (exceptId) filter._id = { $ne: exceptId };
  const docs = await StudioLesson.find(filter).sort({ 'evaluation.recordedAt': -1 }).limit(3).lean<LessonDoc[]>();
  return docs.map((doc) => ({
    lesson: titleOf(doc).slice(0, 160),
    date: doc.date ?? '',
    outcome: doc.evaluation?.outcome ?? 'not-assessed',
    nextTime: [...(doc.evaluation?.nextTime ?? [])].slice(0, 12),
    notes: (doc.evaluation?.notes ?? '').slice(0, 2000),
  }));
}

function needs(lesson: LessonDoc, what: 'topic' | 'goal' | 'shape' | 'plan'): void {
  if (what === 'topic' && !lesson.topic) throw AppError.badRequest('VALIDATION_ERROR', 'Add a topic first');
  if (what === 'goal' && (lesson.goal ?? '').length < 3) throw AppError.badRequest('VALIDATION_ERROR', 'Add a learning goal first');
  if (what === 'shape' && !lesson.shape) throw AppError.badRequest('VALIDATION_ERROR', 'Shape the lesson first');
  if (what === 'plan' && !lesson.plan) throw AppError.badRequest('VALIDATION_ERROR', 'Create the lesson first');
}

const choices = (lesson: LessonDoc) => ({
  resources: [...(lesson.resources ?? [])],
  differentiation: [...(lesson.differentiation ?? [])],
  assessment: [...(lesson.assessment ?? [])],
  instructions: lesson.instructions ?? '',
});

/** What a copy or an adaptation keeps: the planning, never the link, status or history. */
const copyOf = (lesson: LessonDoc) => ({
  ownerId: lesson.ownerId,
  slotId: '',
  date: '',
  status: 'draft' as const,
  unit: lesson.unit ?? '',
  hubUnitId: lesson.hubUnitId,
  topic: lesson.topic ?? '',
  hubTopicId: lesson.hubTopicId,
  goal: lesson.goal ?? '',
  standards: lesson.standards ?? '',
  ...choices(lesson),
});

// --- the generation job ---------------------------------------------------------------------------

type EnginePlanResult = { output?: { plan?: unknown; qa?: unknown[] } };

const parse = (event: SseEvent): Record<string, unknown> => {
  try {
    return JSON.parse(event.data) as Record<string, unknown>;
  } catch {
    return {};
  }
};

/** Applies one engine event to the lesson; true once the event was terminal. */
export async function applyLessonEvent(lessonId: string, event: SseEvent): Promise<boolean> {
  const data = parse(event);
  switch (event.event) {
    case 'progress':
      await StudioLesson.updateOne(
        { _id: lessonId, 'generation.state': 'running' },
        {
          $set: {
            'generation.percent': typeof data.percent === 'number' ? data.percent : 0,
            'generation.message': typeof data.message === 'string' ? data.message : '',
          },
        },
      );
      return false;
    case 'done': {
      const result = (data.result ?? {}) as EnginePlanResult;
      if (!result.output?.plan) {
        await failLesson(lessonId, 'The lesson came back empty. Try again.');
        return true;
      }
      await StudioLesson.updateOne(
        { _id: lessonId, 'generation.state': 'running' },
        {
          $set: {
            plan: result.output.plan,
            qa: result.output.qa ?? [],
            step: 3,
            generation: { state: 'idle', engineJobId: '', percent: 100, message: '', error: '' },
          },
        },
      );
      return true;
    }
    case 'error':
      await failLesson(lessonId, typeof data.message === 'string' ? data.message : 'The lesson could not be created. Try again.');
      return true;
    case 'cancelled':
      await failLesson(lessonId, 'Creating the lesson was stopped.');
      return true;
    default:
      return false;
  }
}

async function failLesson(lessonId: string, message: string): Promise<void> {
  await StudioLesson.updateOne(
    { _id: lessonId, 'generation.state': 'running' },
    { $set: { 'generation.state': 'failed', 'generation.error': message, 'generation.engineJobId': '' } },
  );
}

async function follow(engine: EngineGateway, lessonId: string, jobId: string, user: EngineUserContext): Promise<void> {
  for await (const event of engine.stream(`/jobs/${encodeURIComponent(jobId)}/events`, { user })) {
    if (await applyLessonEvent(lessonId, event)) return;
  }
}

// --- routes ---------------------------------------------------------------------------------------

export function lessonRoutes(router: Router, engine: EngineGateway | null): void {
  router.get(
    '/lessons',
    validate({ query: listQuery }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const query = req.query as z.infer<typeof listQuery>;
      const filter: Record<string, unknown> = { ownerId };
      if (query.view !== 'all') filter.archived = query.view === 'archived';
      if (query.classId) filter.classId = query.classId;
      if (query.status) filter.status = query.status;
      const docs = await StudioLesson.find(filter).sort({ updatedAt: -1 }).limit(500).lean<LessonDoc[]>();
      const classes = await StudioClass.find({ ownerId, _id: { $in: [...new Set(docs.map((d) => d.classId))] } })
        .select('name')
        .lean<Array<{ _id: { toString(): string }; name: string }>>();
      const names = new Map(classes.map((c) => [c._id.toString(), c.name]));
      res.json({ lessons: docs.map((doc) => toSummary(doc, names.get(doc.classId) ?? '')) });
    }),
  );

  router.post(
    '/lessons',
    validate({ body: createBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const body = req.body as z.infer<typeof createBody>;
      const cls = await findOwnClass(ownerId, body.classId).catch(() => {
        throw AppError.badRequest('VALIDATION_ERROR', 'Choose one of your classes');
      });
      await checkSlot(ownerId, body.classId, body.slotId);
      if (body.slotId && !body.date) throw AppError.badRequest('VALIDATION_ERROR', 'A timetable lesson needs its date');
      const profile = await loadProfile(ownerId);
      const duration = cls.duration || profile.defaultDuration || 60;
      const doc = await StudioLesson.create({
        ownerId,
        classId: body.classId,
        slotId: body.slotId,
        date: body.date,
        topic: body.topic,
        subject: cls.subject,
        yearGroup: cls.yearGroup ?? '',
        duration,
        sections: DEFAULT_SECTIONS(duration),
      });
      res.status(201).json(toLessonView(doc.toObject() as LessonDoc, cls.name));
    }),
  );

  router.get(
    '/lessons/:id',
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      res.json(await viewOf(ownerId, await findOwnLesson(ownerId, idParam(req, 'id', 'That lesson'))));
    }),
  );

  router.patch(
    '/lessons/:id',
    validate({ body: patchBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const id = idParam(req, 'id', 'That lesson');
      const lesson = await findOwnLesson(ownerId, id);
      const body = req.body as z.infer<typeof patchBody>;
      const set: Record<string, unknown> = { ...body };
      const classId = body.classId ?? lesson.classId;
      if (body.classId && body.classId !== lesson.classId) {
        const cls = await findOwnClass(ownerId, body.classId).catch(() => {
          throw AppError.badRequest('VALIDATION_ERROR', 'Choose one of your classes');
        });
        set.subject = cls.subject;
        set.yearGroup = cls.yearGroup ?? '';
        // A slot belongs to one class; moving the lesson to another class unlinks it.
        if (body.slotId === undefined) set.slotId = '';
      }
      if (body.slotId) await checkSlot(ownerId, classId, body.slotId);
      // A curriculum id the teacher replaced with their own words is removed, not set to null.
      const unset: Record<string, ''> = {};
      for (const key of ['hubTopicId', 'hubUnitId'] as const) {
        if (body[key] === null) {
          delete set[key];
          unset[key] = '';
        }
      }
      const change = Object.keys(unset).length ? { $set: set, $unset: unset } : { $set: set };
      const doc = await StudioLesson.findOneAndUpdate({ _id: id, ownerId }, change, { returnDocument: 'after' }).lean<LessonDoc>();
      if (!doc) throw AppError.notFound('That lesson was not found');
      res.json(await viewOf(ownerId, doc));
    }),
  );

  router.delete(
    '/lessons/:id',
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const result = await StudioLesson.deleteOne({ _id: idParam(req, 'id', 'That lesson'), ownerId });
      if (!result.deletedCount) throw AppError.notFound('That lesson was not found');
      res.status(204).end();
    }),
  );

  router.post(
    '/lessons/:id/goals',
    validate({ body: goalsBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const lesson = await findOwnLesson(ownerId, idParam(req, 'id', 'That lesson'));
      needs(lesson, 'topic');
      const cls = await findOwnClass(ownerId, lesson.classId);
      const reply = await requireEngine(engine).post<{ goals: string[]; standards: Array<{ code: string; text: string }> }>(
        `${ENGINE_TOOL}/suggest-goals`,
        {
          body: { context: await contextFor(ownerId, lesson, cls), currentGoal: (req.body as z.infer<typeof goalsBody>).currentGoal },
          user: userOf(res),
        },
      );
      res.json({ goals: reply.goals ?? [], standards: reply.standards ?? [] });
    }),
  );

  router.post(
    '/lessons/:id/shape',
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const id = idParam(req, 'id', 'That lesson');
      const lesson = await findOwnLesson(ownerId, id);
      needs(lesson, 'topic');
      needs(lesson, 'goal');
      const cls = await findOwnClass(ownerId, lesson.classId);
      const shape = await requireEngine(engine).post<Record<string, unknown>>(`${ENGINE_TOOL}/shape-lesson`, {
        body: {
          context: await contextFor(ownerId, lesson, cls),
          goal: lesson.goal,
          sections: lesson.sections?.length ? lesson.sections.map(sectionOf) : DEFAULT_SECTIONS(lesson.duration ?? 60),
          ...choices(lesson),
        },
        user: userOf(res),
      });
      const doc = await StudioLesson.findOneAndUpdate(
        { _id: id, ownerId },
        { $set: { shape, step: Math.max(lesson.step ?? 1, 2) } },
        { returnDocument: 'after' },
      ).lean<LessonDoc>();
      res.json(toLessonView(doc as LessonDoc, cls.name));
    }),
  );

  router.post(
    '/lessons/:id/generate',
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const id = idParam(req, 'id', 'That lesson');
      const lesson = await findOwnLesson(ownerId, id);
      needs(lesson, 'goal');
      needs(lesson, 'shape');
      if (lesson.generation?.state === 'running') {
        throw new AppError('LESSON_GENERATING', 409, 'This lesson is already being created');
      }
      const cls = await findOwnClass(ownerId, lesson.classId);
      const gateway = requireEngine(engine);
      const user = userOf(res);
      const accepted = await gateway.post<{ jobId: string }>(`${ENGINE_TOOL}/generate-lesson`, {
        body: {
          context: await contextFor(ownerId, lesson, cls),
          goal: lesson.goal,
          shape: lesson.shape,
          ...choices(lesson),
          // The detail asked of each part, so the lesson keeps it even if it changed after shaping.
          sections: (lesson.sections ?? []).map(sectionOf),
        },
        user,
      });
      const doc = await StudioLesson.findOneAndUpdate(
        { _id: id, ownerId },
        {
          $set: {
            step: 3,
            generation: { state: 'running', engineJobId: accepted.jobId, percent: 5, message: 'Starting', error: '', startedAt: new Date() },
          },
        },
        { returnDocument: 'after' },
      ).lean<LessonDoc>();
      void follow(gateway, id, accepted.jobId, user).catch((err: unknown) => {
        logger.warn({ lessonId: id, reason: err instanceof Error ? err.message : String(err) }, 'lesson follower stopped');
      });
      res.status(202).json(toLessonView(doc as LessonDoc, cls.name));
    }),
  );

  router.get(
    '/lessons/:id/events',
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const id = idParam(req, 'id', 'That lesson');
      const lesson = await findOwnLesson(ownerId, id);
      const jobId = lesson.generation?.engineJobId;
      if (lesson.generation?.state !== 'running' || !jobId) {
        // Nothing running: one terminal event says where it ended, then close.
        writeSseHeaders(res);
        const view = await viewOf(ownerId, lesson);
        res.write(formatSse({ event: view.generation.state === 'failed' ? 'failed' : 'ready', data: JSON.stringify(view) }));
        res.end();
        return;
      }
      const lastEventId = req.get('Last-Event-ID');
      const upstream = requireEngine(engine).stream(`/jobs/${encodeURIComponent(jobId)}/events`, {
        user: userOf(res),
        headers: lastEventId ? { 'Last-Event-ID': lastEventId } : undefined,
      });
      const events = (async function* tapped(): AsyncGenerator<SseEvent> {
        for await (const event of upstream) {
          const terminal = await applyLessonEvent(id, event);
          if (!terminal) {
            yield event;
            continue;
          }
          const stored = await findOwnLesson(ownerId, id);
          const view = await viewOf(ownerId, stored);
          yield { ...event, event: view.generation.state === 'failed' ? 'failed' : 'ready', data: JSON.stringify(view) };
        }
      })();
      await relaySse(req, res, events);
    }),
  );

  router.post(
    '/lessons/:id/regenerate',
    validate({ body: regenerateBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const id = idParam(req, 'id', 'That lesson');
      const lesson = await findOwnLesson(ownerId, id);
      needs(lesson, 'plan');
      const cls = await findOwnClass(ownerId, lesson.classId);
      const body = req.body as z.infer<typeof regenerateBody>;
      const plan = await requireEngine(engine).post<Record<string, unknown>>(`${ENGINE_TOOL}/regenerate-section`, {
        body: { context: await contextFor(ownerId, lesson, cls), goal: lesson.goal, plan: lesson.plan, ...body },
        user: userOf(res),
      });
      const doc = await StudioLesson.findOneAndUpdate({ _id: id, ownerId }, { $set: { plan } }, { returnDocument: 'after' }).lean<LessonDoc>();
      res.json(toLessonView(doc as LessonDoc, cls.name));
    }),
  );

  router.post(
    '/lessons/:id/duplicate',
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const lesson = await findOwnLesson(ownerId, idParam(req, 'id', 'That lesson'));
      const cls = await findOwnClass(ownerId, lesson.classId).catch(() => null);
      const doc = await StudioLesson.create({
        ...copyOf(lesson),
        classId: lesson.classId,
        subject: lesson.subject,
        yearGroup: lesson.yearGroup ?? '',
        duration: lesson.duration,
        title: `${titleOf(lesson)} (copy)`.slice(0, 160),
        sections: lesson.sections,
        shape: lesson.shape,
        plan: lesson.plan,
        qa: lesson.qa,
        step: lesson.step ?? 1,
      });
      res.status(201).json(toLessonView(doc.toObject() as LessonDoc, cls?.name ?? ''));
    }),
  );

  router.post(
    '/lessons/:id/adapt',
    validate({ body: adaptBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const lesson = await findOwnLesson(ownerId, idParam(req, 'id', 'That lesson'));
      needs(lesson, 'plan');
      const { classId } = req.body as z.infer<typeof adaptBody>;
      if (classId === lesson.classId) throw AppError.badRequest('VALIDATION_ERROR', 'Choose a different class');
      const target = await findOwnClass(ownerId, classId).catch(() => {
        throw AppError.badRequest('VALIDATION_ERROR', 'Choose one of your classes');
      });
      const source = await findOwnClass(ownerId, lesson.classId).catch(() => null);
      const profile = await loadProfile(ownerId);
      const duration = target.duration || lesson.duration || profile.defaultDuration || 60;
      // The target class's subject, year group and length: the lesson is planned for it now.
      const planned = { ...lesson, subject: target.subject, yearGroup: target.yearGroup ?? '', duration };
      const plan = await requireEngine(engine).post<{ sequence?: Array<{ phase: string; title: string; minutes: number }> }>(
        `${ENGINE_TOOL}/adapt-lesson`,
        {
          body: { context: await contextFor(ownerId, planned, target), goal: lesson.goal, plan: lesson.plan, sourceClass: source?.name ?? '' },
          user: userOf(res),
        },
      );
      const sections = (plan.sequence ?? []).map((step) => ({ phase: step.phase, title: step.title, minutes: step.minutes, teacherNotes: '', words: 0, breakdown: '' }));
      const doc = await StudioLesson.create({
        ...copyOf(lesson),
        classId,
        subject: target.subject,
        yearGroup: target.yearGroup ?? '',
        duration,
        sections: sections.length ? sections : DEFAULT_SECTIONS(duration),
        plan,
        step: 3,
      });
      res.status(201).json(toLessonView(doc.toObject() as LessonDoc, target.name));
    }),
  );

  router.get(
    '/lessons/:id/download',
    validate({ query: downloadQuery }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const lesson = await findOwnLesson(ownerId, idParam(req, 'id', 'That lesson'));
      needs(lesson, 'plan');
      const { layout, format } = req.query as unknown as z.infer<typeof downloadQuery>;
      const file = await requireEngine(engine).post<ExportedFile>(`${ENGINE_TOOL}/export-lesson`, {
        body: {
          meta: await exportMetaFor(ownerId, lesson),
          plan: lesson.plan,
          layout: layout ?? (await defaultLayoutFor(ownerId, await schoolKeyFor(ownerId, userOf(res).role))),
          format: format ?? 'docx',
        },
        user: userOf(res),
      });
      sendFile(res, file);
    }),
  );

  // Template view (#1285): the saved lesson in a built-in layout, read back in order, so the
  // teacher sees it on the page without downloading the file.
  router.get(
    '/lessons/:id/preview',
    validate({ query: downloadQuery }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const lesson = await findOwnLesson(ownerId, idParam(req, 'id', 'That lesson'));
      needs(lesson, 'plan');
      const { layout } = req.query as unknown as z.infer<typeof downloadQuery>;
      const chosen = layout ?? (await defaultLayoutFor(ownerId, await schoolKeyFor(ownerId, userOf(res).role)));
      const preview = await requireEngine(engine).post<{ blocks: unknown[]; truncated: boolean }>(`${ENGINE_TOOL}/preview-layout`, {
        body: { meta: await exportMetaFor(ownerId, lesson), plan: lesson.plan, layout: chosen },
        user: userOf(res),
      });
      res.json({ layout: chosen, ...preview });
    }),
  );
}

const downloadQuery = z.object({ layout: z.enum(BUILT_IN_LAYOUTS).optional(), format: z.enum(LESSON_FORMATS).optional() });

export type ExportedFile = { filename: string; mime: string; contentBase64: string };

/** The lesson's details for a file's header: the teacher's and school's names, class, paper. */
export async function exportMetaFor(ownerId: string, lesson: LessonDoc): Promise<Record<string, unknown>> {
  const [cls, profile, user] = await Promise.all([
    findOwnClass(ownerId, lesson.classId).catch(() => null),
    loadProfile(ownerId),
    User.findById(ownerId).select('name').lean(),
  ]);
  return {
    title: titleOf(lesson).slice(0, 160),
    className: cls?.name ?? '',
    subject: lesson.subject ?? '',
    yearGroup: lesson.yearGroup ?? '',
    date: lesson.date ?? '',
    durationMinutes: lesson.duration ?? 60,
    goal: lesson.goal ?? '',
    teacherStandards: lesson.standards ?? '',
    teacherName: String((user as { name?: string } | null)?.name ?? '').slice(0, 120),
    schoolName: profile.schoolName.slice(0, 120),
    paperSize: profile.paperSize,
    pupilCount: Math.min(cls?.pupils?.length ?? 0, 200),
  };
}

/** Send an engine-built file as a download. */
export function sendFile(res: Response, file: ExportedFile): void {
  const body = Buffer.from(file.contentBase64, 'base64');
  res.setHeader('Content-Type', file.mime);
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename.replace(/[^A-Za-z0-9._-]/g, '')}"`);
  res.setHeader('Content-Length', String(body.length));
  res.end(body);
}
