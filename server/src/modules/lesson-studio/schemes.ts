/**
 * Schemes of Learning (#1240, slide 22): `/api/lesson-studio/schemes`.
 *
 *   GET    /schemes?view=active|archived|all       the teacher's schemes, newest first
 *   POST   /schemes                                a draft from a layout, a class, units and weeks
 *   GET    /schemes/:id                            the scheme with its weeks
 *   PATCH  /schemes/:id                            details, one week's text, status, archive
 *   DELETE /schemes/:id
 *   POST   /schemes/:id/generate                   the AI plans every week (replaces them)
 *   POST   /schemes/:id/weeks/:number/regenerate   the AI rewrites one week
 *   POST   /schemes/:id/weeks/:number/lessons      a Lesson Planner draft from one of its lessons
 *   POST   /schemes/:id/download                   { templateId } Word: the standard layout ('') or a SOL template (#1267)
 *
 * Every scheme belongs to one teacher and one of their classes; another account gets 404.
 */

import type { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { requireEngine, type EngineGateway } from '../../core/engineGateway/index.js';
import { AppError } from '../../core/errors/index.js';
import type { Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { ENGINE_TOOL, handle, idParam, ownerOf, userOf } from './access.js';
import { findOwnClass, StudioClass, type ClassDoc } from './classes.js';
import { StudioLesson, type LessonDoc } from './lessonModel.js';
import { contextFor, DEFAULT_SECTIONS, sendFile, toLessonView, type ExportedFile } from './lessons.js';
import { loadProfile } from './profile.js';
import {
  MAX_CELL,
  MAX_COLUMN_WORDS,
  MAX_COLUMNS,
  MAX_LESSONS_PER_WEEK,
  MAX_WEEKS,
  SCHEME_LAYOUTS,
  SCHEME_STATUSES,
  StudioScheme,
  type SchemeDoc,
  type SchemeWeekDoc,
} from './schemeModel.js';
import { SOL_FIELDS, type SolField } from './solTemplateModel.js';
import { findOwnSol, solFileOf, type SolColumn } from './solTemplates.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const downloadBody = z.object({ templateId: z.string().trim().max(64).default('') });

const text = (max: number) => z.string().trim().max(max);

const unitSchema = z.object({
  title: text(160).min(1, 'Name each unit'),
  hubUnitId: z.number().int().positive().nullable().optional(),
  topics: z
    .array(z.object({ title: text(160).min(1), hubTopicId: z.number().int().positive().nullable().optional() }))
    .max(30)
    .default([]),
});

const detailsSchema = z.object({
  title: text(160).min(1, 'Give the scheme a title'),
  layout: z.enum(SCHEME_LAYOUTS).default('term-overview'),
  units: z.array(unitSchema).min(1, 'Add at least one unit').max(12),
  weekCount: z.coerce.number().int().min(1).max(MAX_WEEKS),
  lessonsPerWeek: z.coerce.number().int().min(1).max(MAX_LESSONS_PER_WEEK),
  startDate: z.union([z.literal(''), z.string().regex(DATE, 'Use a date like 2027-01-04')]).default(''),
  notes: text(2000).default(''),
  standards: text(2000).default(''),
  /** The teacher's own table headings (#1320). */
  columns: z
    .array(
      z.object({
        heading: text(80).min(1, 'Give each heading a name'),
        field: z.enum(SOL_FIELDS).nullable().default(null),
        words: z.coerce.number().int().min(0).max(MAX_COLUMN_WORDS).default(0),
      }),
    )
    .max(MAX_COLUMNS)
    .default([]),
  solTemplateId: text(64).default(''),
});

const createBody = detailsSchema.extend({ classId: text(64).min(1, 'Choose one of your classes') });

const weekEdit = z.object({
  number: z.coerce.number().int().min(1).max(MAX_WEEKS),
  unit: text(160).optional(),
  topic: text(MAX_CELL).optional(),
  objective: text(MAX_CELL).optional(),
  lessons: z.array(text(160).min(1)).min(1).max(MAX_LESSONS_PER_WEEK).optional(),
  assessment: text(MAX_CELL).optional(),
  support: text(MAX_CELL).optional(),
  cells: z.array(z.object({ heading: text(80).min(1), text: text(MAX_CELL) })).max(MAX_COLUMNS).optional(),
});

const patchBody = detailsSchema
  .partial()
  .extend({
    status: z.enum(SCHEME_STATUSES).optional(),
    archived: z.boolean().optional(),
    week: weekEdit.optional(),
  })
  .strict();

const listQuery = z.object({ view: z.enum(['active', 'archived', 'all']).default('active') });
const regenerateBody = z.object({ instruction: text(400).default('') });
const lessonBody = z.object({ index: z.coerce.number().int().min(0).max(MAX_LESSONS_PER_WEEK - 1) });

export type SchemeSummary = {
  id: string;
  title: string;
  layout: string;
  classId: string;
  className: string;
  subject: string;
  yearGroup: string;
  weekCount: number;
  lessonsPerWeek: number;
  status: string;
  archived: boolean;
  generated: boolean;
  plannedLessons: number;
  totalLessons: number;
  updatedAt: string;
};

type LessonLink = { id: string; status: string } | null;

export type SchemeColumn = { heading: string; field: SolField | null; words: number };
export type SchemeCell = { heading: string; text: string };

export type SchemeView = SchemeSummary & {
  units: Array<{ title: string; hubUnitId: number | null; topics: Array<{ title: string; hubTopicId: number | null }> }>;
  startDate: string;
  notes: string;
  standards: string;
  overview: string;
  /** The teacher's table headings (#1320); empty: the layout's own. */
  columns: SchemeColumn[];
  solTemplateId: string;
  weeks: Array<{
    number: number;
    unit: string;
    topic: string;
    objective: string;
    lessons: string[];
    /** The planned lesson for each of `lessons`, or null; a deleted lesson reads as null. */
    planned: LessonLink[];
    assessment: string;
    support: string;
    standards: Array<{ code: string; text: string; aiSuggested: boolean }>;
    /** Text under each heading of the teacher's own, in the table's order. */
    cells: SchemeCell[];
  }>;
};

const columnsOf = (doc: Pick<SchemeDoc, 'columns'>): SchemeColumn[] =>
  (doc.columns ?? []).map((column) => ({ heading: column.heading, field: (column.field ?? null) as SolField | null, words: column.words ?? 0 }));

const cellsOf = (cells: Array<{ heading: string; text?: string | null }> | null | undefined): SchemeCell[] =>
  (cells ?? []).map((cell) => ({ heading: cell.heading, text: cell.text ?? '' }));

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : String(value ?? ''));

function summaryOf(doc: SchemeDoc, cls: Pick<ClassDoc, 'name' | 'subject' | 'yearGroup'> | null, live: Set<string>): SchemeSummary {
  const weeks = doc.weeks ?? [];
  return {
    id: doc._id.toString(),
    title: doc.title,
    layout: doc.layout ?? 'term-overview',
    classId: doc.classId,
    className: cls?.name ?? '',
    subject: cls?.subject ?? '',
    yearGroup: cls?.yearGroup ?? '',
    weekCount: doc.weekCount ?? weeks.length,
    lessonsPerWeek: doc.lessonsPerWeek ?? 1,
    status: doc.status ?? 'draft',
    archived: Boolean(doc.archived),
    generated: weeks.length > 0,
    plannedLessons: weeks.reduce((sum, week) => sum + (week.lessonIds ?? []).filter((id) => id && live.has(id)).length, 0),
    totalLessons: weeks.reduce((sum, week) => sum + (week.lessons ?? []).length, 0),
    updatedAt: iso(doc.updatedAt),
  };
}

/** The ids of lessons that still exist, and their status, for every link in these schemes. */
async function liveLessons(ownerId: string, docs: SchemeDoc[]): Promise<Map<string, string>> {
  const ids = docs.flatMap((doc) => (doc.weeks ?? []).flatMap((week) => (week.lessonIds ?? []).filter(Boolean)));
  if (!ids.length) return new Map();
  const rows = await StudioLesson.find({ ownerId, _id: { $in: ids } })
    .select('status')
    .lean<Array<{ _id: { toString(): string }; status?: string }>>();
  return new Map(rows.map((row) => [row._id.toString(), row.status ?? 'draft']));
}

async function viewOf(ownerId: string, doc: SchemeDoc): Promise<SchemeView> {
  const [cls, live] = await Promise.all([
    StudioClass.findOne({ _id: doc.classId, ownerId }).lean<ClassDoc | null>(),
    liveLessons(ownerId, [doc]),
  ]);
  const ids = new Set(live.keys());
  return {
    ...summaryOf(doc, cls, ids),
    units: (doc.units ?? []).map((unit) => ({
      title: unit.title,
      hubUnitId: unit.hubUnitId ?? null,
      topics: (unit.topics ?? []).map((topic) => ({ title: topic.title, hubTopicId: topic.hubTopicId ?? null })),
    })),
    startDate: doc.startDate ?? '',
    notes: doc.notes ?? '',
    standards: doc.standards ?? '',
    overview: doc.overview ?? '',
    columns: columnsOf(doc),
    solTemplateId: doc.solTemplateId ?? '',
    weeks: (doc.weeks ?? []).map((week) => ({
      number: week.number,
      unit: week.unit ?? '',
      topic: week.topic ?? '',
      objective: week.objective ?? '',
      lessons: [...(week.lessons ?? [])],
      planned: (week.lessons ?? []).map((_, index) => {
        const id = week.lessonIds?.[index] ?? '';
        return id && live.has(id) ? { id, status: live.get(id) as string } : null;
      }),
      assessment: week.assessment ?? '',
      support: week.support ?? '',
      standards: (week.standards ?? []).map((s) => ({ code: s.code ?? '', text: s.text ?? '', aiSuggested: s.aiSuggested !== false })),
      cells: cellsOf(week.cells),
    })),
  };
}

// --- Word downloads (#1267) ---------------------------------------------------------------------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DASH = '\u2013';

/** "7 Dec – 11 Dec": week `number`'s Monday to Friday, from week 1's Monday; '' without one. */
export function weekDates(startDate: string, number: number): string {
  if (!DATE.test(startDate)) return '';
  const monday = new Date(`${startDate}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() + (number - 1) * 7);
  const friday = new Date(monday);
  friday.setUTCDate(friday.getUTCDate() + 4);
  const label = (day: Date) => `${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;
  return `${label(monday)} ${DASH} ${label(friday)}`;
}

export type SchemeRow = Record<'week' | 'dates' | 'unit' | 'topic' | 'objective' | 'lessons' | 'assessment' | 'support' | 'standards', string> & {
  cells: SchemeCell[];
};

const clip = (value: string, max: number) => (value.length > max ? value.slice(0, max) : value);

/** A scheme's weeks as text, one value per column a Word table can have. */
export function schemeRows(view: Pick<SchemeView, 'weeks' | 'startDate'>): SchemeRow[] {
  return view.weeks.map((week) => ({
    week: `Week ${week.number}`,
    dates: weekDates(view.startDate, week.number),
    unit: clip(week.unit, 400),
    topic: clip(week.topic, 400),
    objective: clip(week.objective, 4000),
    lessons: clip(week.lessons.map((lesson, index) => `${index + 1}. ${lesson}`).join('\n'), 4000),
    assessment: clip(week.assessment, 4000),
    support: clip(week.support, 4000),
    standards: clip(week.standards.map((item) => [item.code, item.text].filter(Boolean).join(' ')).join('\n'), 4000),
    cells: week.cells,
  }));
}

const headingKey = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * A SOL template's columns, as the scheme fills them (#1320): where the teacher kept a heading of
 * the template, their choice of what it holds wins (a "Task" column they made their own text).
 */
export function solColumnsFor(template: SolColumn[], scheme: SchemeColumn[]): SolColumn[] {
  const chosen = new Map(scheme.map((column) => [headingKey(column.heading), column.field]));
  return template.map((column) => {
    const key = headingKey(column.header);
    return chosen.has(key) ? { ...column, field: chosen.get(key) ?? null } : column;
  });
}

async function findOwn(ownerId: string, id: string): Promise<SchemeDoc> {
  const doc = await StudioScheme.findOne({ _id: id, ownerId }).lean<SchemeDoc | null>().catch(() => null);
  if (!doc) throw AppError.notFound('That scheme was not found');
  return doc;
}

/** What every scheme prompt is told: the class profile, with the scheme's title as its topic. */
async function engineScheme(ownerId: string, doc: SchemeDoc) {
  const cls = await findOwnClass(ownerId, doc.classId).catch(() => {
    throw AppError.badRequest('VALIDATION_ERROR', 'The class for this scheme no longer exists');
  });
  const profile = await loadProfile(ownerId);
  const lessonLike = {
    subject: cls.subject,
    yearGroup: cls.yearGroup ?? '',
    topic: doc.title,
    duration: cls.duration || profile.defaultDuration || 60,
    standards: doc.standards ?? '',
  } as unknown as LessonDoc;
  return {
    context: await contextFor(ownerId, lessonLike, cls),
    layout: doc.layout ?? 'term-overview',
    units: (doc.units ?? []).map((unit) => ({ title: unit.title, topics: (unit.topics ?? []).map((topic) => topic.title) })),
    weeks: doc.weekCount ?? 6,
    lessonsPerWeek: doc.lessonsPerWeek ?? 2,
    notes: [doc.notes ?? '', doc.startDate ? `Week 1 starts on ${doc.startDate}.` : ''].filter(Boolean).join('\n'),
    columns: columnsOf(doc),
  };
}

type EngineWeek = {
  number: number;
  unit: string;
  topic: string;
  objective: string;
  lessons: string[];
  assessment: string;
  support: string;
  standards: Array<{ code: string; text: string; aiSuggested: boolean }>;
  cells?: SchemeCell[];
};

const engineWeekOf = (week: SchemeWeekDoc): EngineWeek => ({
  number: week.number,
  unit: week.unit ?? '',
  topic: week.topic ?? '',
  objective: week.objective ?? '',
  lessons: [...(week.lessons ?? [])],
  assessment: week.assessment ?? '',
  support: week.support ?? '',
  standards: (week.standards ?? []).map((s) => ({ code: s.code ?? '', text: s.text ?? '', aiSuggested: s.aiSuggested !== false })),
  cells: cellsOf(week.cells),
});

/** A week as stored: the engine's text, with links kept for lessons whose place is unchanged. */
const storedWeek = (week: EngineWeek, lessonIds: string[] = []) => ({
  ...week,
  topic: week.topic.slice(0, MAX_CELL),
  objective: week.objective.slice(0, MAX_CELL),
  assessment: week.assessment.slice(0, MAX_CELL),
  support: week.support.slice(0, MAX_CELL),
  cells: (week.cells ?? []).slice(0, MAX_COLUMNS).map((cell) => ({ heading: cell.heading.slice(0, 80), text: cell.text.slice(0, MAX_CELL) })),
  lessonIds: week.lessons.map((_, index) => lessonIds[index] ?? ''),
});

async function respond(res: Response, id: string, status = 200): Promise<void> {
  const ownerId = ownerOf(res);
  res.status(status).json(await viewOf(ownerId, await findOwn(ownerId, id)));
}

export function schemeRoutes(router: Router, engine: EngineGateway | null): void {
  router.post(
    '/schemes/:id/download',
    validate({ body: downloadBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const doc = await findOwn(ownerId, idParam(req, 'id', 'That scheme'));
      if (!doc.weeks?.length) throw AppError.badRequest('SCHEME_NOT_PLANNED', 'Plan the weeks before downloading the scheme');
      const view = await viewOf(ownerId, doc);
      const rows = schemeRows(view);
      const { templateId } = req.body as z.infer<typeof downloadBody>;
      let file: ExportedFile;
      if (templateId) {
        if (!isValidObjectId(templateId)) throw AppError.notFound('That scheme of learning template was not found');
        const sol = await findOwnSol(ownerId, templateId, true);
        const columns = solColumnsFor((sol.columns ?? []) as SolColumn[], view.columns);
        file = await requireEngine(engine).post<ExportedFile>(`${ENGINE_TOOL}/render-sol-template`, {
          body: { file: solFileOf(sol), tableIndex: sol.tableIndex, headerRow: sol.headerRow, columns, rows, filename: view.title },
          user: userOf(res),
        });
      } else {
        const profile = await loadProfile(ownerId);
        const from = weekDates(view.startDate, 1);
        const details = [view.className, view.subject, view.yearGroup, `${view.weeks.length} weeks`, from ? `From ${from.split(` ${DASH} `)[0]}` : ''];
        file = await requireEngine(engine).post<ExportedFile>(`${ENGINE_TOOL}/export-scheme`, {
          body: { title: view.title, details: details.filter(Boolean), overview: view.overview, paperSize: profile.paperSize, rows, columns: view.columns },
          user: userOf(res),
        });
      }
      sendFile(res, file);
    }),
  );

  router.get(
    '/schemes',
    validate({ query: listQuery }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const { view } = req.query as unknown as z.infer<typeof listQuery>;
      const filter = view === 'all' ? {} : { archived: view === 'archived' ? true : { $ne: true } };
      const docs = await StudioScheme.find({ ownerId, ...filter }).sort({ updatedAt: -1 }).lean<SchemeDoc[]>();
      const [classes, live] = await Promise.all([
        StudioClass.find({ ownerId, _id: { $in: [...new Set(docs.map((doc) => doc.classId))] } }).lean<ClassDoc[]>(),
        liveLessons(ownerId, docs),
      ]);
      const byId = new Map(classes.map((cls) => [cls._id.toString(), cls]));
      const ids = new Set(live.keys());
      res.json({ schemes: docs.map((doc) => summaryOf(doc, byId.get(doc.classId) ?? null, ids)) });
    }),
  );

  router.post(
    '/schemes',
    validate({ body: createBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const body = req.body as z.infer<typeof createBody>;
      await findOwnClass(ownerId, body.classId).catch(() => {
        throw AppError.badRequest('VALIDATION_ERROR', 'Choose one of your classes');
      });
      const doc = await StudioScheme.create({ ownerId, ...body });
      await respond(res, doc._id.toString(), 201);
    }),
  );

  router.get(
    '/schemes/:id',
    handle(async (req, res) => {
      await respond(res, idParam(req, 'id', 'That scheme'));
    }),
  );

  router.patch(
    '/schemes/:id',
    validate({ body: patchBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const id = idParam(req, 'id', 'That scheme');
      const doc = await findOwn(ownerId, id);
      const { week, ...rest } = req.body as z.infer<typeof patchBody>;
      const update: Record<string, unknown> = { ...rest };
      if (week) {
        const weeks = doc.weeks ?? [];
        const at = weeks.findIndex((row) => row.number === week.number);
        if (at < 0) throw AppError.notFound('That week was not found');
        const current = engineWeekOf(weeks[at]);
        const next = { ...current, ...Object.fromEntries(Object.entries(week).filter(([, value]) => value !== undefined)) } as EngineWeek;
        update.weeks = weeks.map((row, index) => (index === at ? storedWeek(next, weeks[at].lessonIds ?? []) : row));
      }
      if (rest.status === 'ready' && !(doc.weeks ?? []).length) {
        throw AppError.badRequest('VALIDATION_ERROR', 'Generate the weeks first');
      }
      await StudioScheme.updateOne({ _id: doc._id }, { $set: update });
      await respond(res, id);
    }),
  );

  router.delete(
    '/schemes/:id',
    handle(async (req, res) => {
      const result = await StudioScheme.deleteOne({ _id: idParam(req, 'id', 'That scheme'), ownerId: ownerOf(res) });
      if (result.deletedCount === 0) throw AppError.notFound('That scheme was not found');
      res.status(204).end();
    }),
  );

  router.post(
    '/schemes/:id/generate',
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const id = idParam(req, 'id', 'That scheme');
      const doc = await findOwn(ownerId, id);
      const plan = await requireEngine(engine).post<{ overview: string; weeks: EngineWeek[] }>(`${ENGINE_TOOL}/plan-scheme`, {
        body: await engineScheme(ownerId, doc),
        user: userOf(res),
        timeoutMs: 180_000,
      });
      await StudioScheme.updateOne(
        { _id: doc._id },
        {
          $set: {
            overview: (plan.overview ?? '').slice(0, 800),
            weeks: plan.weeks.map((week) => storedWeek(week)),
            generatedAt: new Date(),
            status: 'draft',
          },
        },
      );
      await respond(res, id);
    }),
  );

  router.post(
    '/schemes/:id/weeks/:number/regenerate',
    validate({ body: regenerateBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const id = idParam(req, 'id', 'That scheme');
      const doc = await findOwn(ownerId, id);
      const number = Number(req.params.number);
      const weeks = doc.weeks ?? [];
      const at = weeks.findIndex((row) => row.number === number);
      if (at < 0) throw AppError.notFound('That week was not found');
      const { instruction } = req.body as z.infer<typeof regenerateBody>;
      const week = await requireEngine(engine).post<EngineWeek>(`${ENGINE_TOOL}/regenerate-week`, {
        body: { scheme: await engineScheme(ownerId, doc), weeks: weeks.map(engineWeekOf), number, instruction },
        user: userOf(res),
        timeoutMs: 120_000,
      });
      const replaced = weeks.map((row, index) => (index === at ? storedWeek({ ...week, number }, row.lessonIds ?? []) : row));
      await StudioScheme.updateOne({ _id: doc._id }, { $set: { weeks: replaced } });
      await respond(res, id);
    }),
  );

  router.post(
    '/schemes/:id/weeks/:number/lessons',
    validate({ body: lessonBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const id = idParam(req, 'id', 'That scheme');
      const doc = await findOwn(ownerId, id);
      const number = Number(req.params.number);
      const weeks = doc.weeks ?? [];
      const at = weeks.findIndex((row) => row.number === number);
      const { index } = req.body as z.infer<typeof lessonBody>;
      const week = weeks[at];
      const title = week?.lessons?.[index];
      if (!week || !title) throw AppError.notFound('That lesson is not in the scheme');

      const existing = week.lessonIds?.[index];
      if (existing) {
        const lesson = await StudioLesson.findOne({ _id: existing, ownerId }).lean<LessonDoc | null>().catch(() => null);
        if (lesson) {
          const cls = await StudioClass.findOne({ _id: lesson.classId, ownerId }).lean<ClassDoc | null>();
          res.json({ lesson: toLessonView(lesson, cls?.name ?? ''), scheme: await viewOf(ownerId, doc) });
          return;
        }
      }

      const cls = await findOwnClass(ownerId, doc.classId).catch(() => {
        throw AppError.badRequest('VALIDATION_ERROR', 'The class for this scheme no longer exists');
      });
      const profile = await loadProfile(ownerId);
      const duration = cls.duration || profile.defaultDuration || 60;
      const hubTopicId = (doc.units ?? [])
        .flatMap((unit) => unit.topics ?? [])
        .find((topic) => topic.hubTopicId && topic.title.toLowerCase() === (week.topic ?? '').toLowerCase())?.hubTopicId;
      const unit = (doc.units ?? []).find((item) => item.title.toLowerCase() === (week.unit ?? '').toLowerCase());
      const lesson = await StudioLesson.create({
        ownerId,
        classId: doc.classId,
        unit: (week.unit ?? '').slice(0, 160),
        ...(unit?.hubUnitId ? { hubUnitId: unit.hubUnitId } : {}),
        topic: title.slice(0, 160),
        goal: (week.objective ?? '').slice(0, 400),
        standards: doc.standards ?? '',
        subject: cls.subject,
        yearGroup: cls.yearGroup ?? '',
        duration,
        sections: DEFAULT_SECTIONS(duration),
        schemeId: id,
        schemeWeek: number,
        ...(hubTopicId ? { hubTopicId } : {}),
      });
      const lessonIds = week.lessons.map((_, i) => (i === index ? lesson._id.toString() : (week.lessonIds?.[i] ?? '')));
      await StudioScheme.updateOne({ _id: doc._id, 'weeks.number': number }, { $set: { 'weeks.$.lessonIds': lessonIds } });
      res.status(201).json({
        lesson: toLessonView(lesson.toObject() as LessonDoc, cls.name),
        scheme: await viewOf(ownerId, await findOwn(ownerId, id)),
      });
    }),
  );
}
