/**
 * My Timetable (#1236, design slides 25–27): weekly recurring slots, expanded into the dated
 * occurrences the calendar draws.
 *
 *   GET    /api/lesson-studio/slots                      every slot, by day and time
 *   POST   /api/lesson-studio/slots                      add a lesson, planning, lunch, meeting or other block
 *   PUT    /api/lesson-studio/slots/:id
 *   DELETE /api/lesson-studio/slots/:id
 *   GET    /api/lesson-studio/timetable?from=&to=        occurrences between two dates (up to 6 weeks)
 *   GET    /api/lesson-studio/day-layout                 the teacher's school day, or null (#1268)
 *   PUT    /api/lesson-studio/day-layout                 set it
 *
 * A lesson slot belongs to one of the teacher's classes; its subject defaults to the class's. The
 * status of each lesson occurrence comes from the lesson planned for that slot and date:
 * none yet is "needs planning".
 */

import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../core/errors/index.js';
import { validate } from '../../core/validation/index.js';
import { handle, idParam, ownerOf } from './access.js';
import { StudioClass, type ClassDoc } from './classes.js';
import { StudioLesson } from './lessonModel.js';
import { BREAK_KINDS, DEFAULT_SCHOOL_DAYS, LAYOUT_PATTERNS, MAX_BREAKS, MAX_LESSONS_A_DAY, StudioDayLayout, type DayLayoutDoc } from './dayLayoutModel.js';
import { SLOT_KINDS, SLOT_REPEATS, StudioSlot, type SlotDoc, type SlotKind, type SlotRepeat } from './slotModel.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_RANGE_DAYS = 42;

export const LESSON_STATUSES = ['needs-planning', 'draft', 'ready', 'taught'] as const;
export type LessonStatus = (typeof LESSON_STATUSES)[number];

const optionalDate = z.union([z.literal(''), z.string().regex(DATE, 'Use a YYYY-MM-DD date')]).default('');

export const slotBodySchema = z
  .object({
    kind: z.enum(SLOT_KINDS),
    title: z.string().trim().max(60).default(''),
    classId: z.string().trim().max(40).default(''),
    subject: z.string().trim().max(80).default(''),
    room: z.string().trim().max(40).default(''),
    period: z.string().trim().max(20).default(''),
    day: z.coerce.number().int().min(1).max(7),
    repeat: z.enum(SLOT_REPEATS).default('weekly'),
    start: z.string().regex(TIME, 'Use a HH:MM time'),
    end: z.string().regex(TIME, 'Use a HH:MM time'),
    from: optionalDate,
    until: optionalDate,
  })
  .superRefine((value, ctx) => {
    if (value.end <= value.start) ctx.addIssue({ code: 'custom', path: ['end'], message: 'The block must end after it starts' });
    if (value.kind === 'lesson' && !value.classId) ctx.addIssue({ code: 'custom', path: ['classId'], message: 'Choose a class' });
    if (value.from && value.until && value.until < value.from) {
      ctx.addIssue({ code: 'custom', path: ['until'], message: 'The last date is before the first' });
    }
  });

export type SlotBody = z.infer<typeof slotBodySchema>;

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** The school day (#1268). Breaks must sit inside the day; a day of its own needs to be a school day. */
export const dayLayoutSchema = z
  .object({
    start: z.string().regex(TIME, 'Use a HH:MM time'),
    end: z.string().regex(TIME, 'Use a HH:MM time'),
    days: z.array(z.coerce.number().int().min(1).max(7)).min(1, 'Choose at least one school day').max(7),
    lessons: z.coerce.number().int().min(1).max(MAX_LESSONS_A_DAY),
    lessonMinutes: z.coerce.number().int().min(10).max(180),
    pattern: z.enum(LAYOUT_PATTERNS).default('same'),
    perDay: z
      .array(z.object({ day: z.coerce.number().int().min(1).max(7), lessons: z.coerce.number().int().min(1).max(MAX_LESSONS_A_DAY) }))
      .max(7)
      .default([]),
    breaks: z
      .array(z.object({ kind: z.enum(BREAK_KINDS), start: z.string().regex(TIME, 'Use a HH:MM time'), minutes: z.coerce.number().int().min(5).max(120) }))
      .max(MAX_BREAKS)
      .default([]),
  })
  .superRefine((value, ctx) => {
    if (value.end <= value.start) ctx.addIssue({ code: 'custom', path: ['end'], message: 'The day must end after it starts' });
    value.breaks.forEach((item, index) => {
      const ends = minutesOf(item.start) + item.minutes;
      if (item.start < value.start || ends > minutesOf(value.end)) {
        ctx.addIssue({ code: 'custom', path: ['breaks', index, 'start'], message: 'A break or lunch must be inside the school day' });
      }
    });
  })
  .transform((value) => ({
    ...value,
    days: [...new Set(value.days)].sort((a, b) => a - b),
    // Only the school days keep a number of their own, and only when the days differ.
    perDay: value.pattern === 'varies' ? value.perDay.filter((item, index, all) => value.days.includes(item.day) && all.findIndex((other) => other.day === item.day) === index) : [],
    breaks: [...value.breaks].sort((a, b) => a.start.localeCompare(b.start)),
  }));

export type DayLayoutBody = z.infer<typeof dayLayoutSchema>;
export type DayLayoutView = DayLayoutBody;

export function toLayoutView(doc: DayLayoutDoc): DayLayoutView {
  return {
    start: doc.start,
    end: doc.end,
    days: [...(doc.days ?? DEFAULT_SCHOOL_DAYS)],
    lessons: doc.lessons,
    lessonMinutes: doc.lessonMinutes,
    pattern: (doc.pattern ?? 'same') as DayLayoutView['pattern'],
    perDay: (doc.perDay ?? []).map((item) => ({ day: item.day, lessons: item.lessons })),
    breaks: (doc.breaks ?? []).map((item) => ({ kind: item.kind as DayLayoutView['breaks'][number]['kind'], start: item.start, minutes: item.minutes })),
  };
}

/** The days a daily block runs on: the teacher's school days, or Monday to Friday. */
export async function schoolDaysOf(ownerId: string): Promise<number[]> {
  const doc = await StudioDayLayout.findOne({ ownerId }).select('days').lean<{ days?: number[] } | null>();
  return doc?.days?.length ? [...doc.days] : [...DEFAULT_SCHOOL_DAYS];
}

const rangeQuery = z.object({
  from: z.string().regex(DATE, 'Use a YYYY-MM-DD date'),
  to: z.string().regex(DATE, 'Use a YYYY-MM-DD date'),
});

export type SlotView = SlotBody & { id: string; className: string };

export type Occurrence = {
  key: string;
  slotId: string;
  date: string;
  day: number;
  start: string;
  end: string;
  kind: SlotKind;
  title: string;
  classId: string;
  className: string;
  subject: string;
  room: string;
  period: string;
  /** Only for lessons: where planning has got to. */
  status: LessonStatus | null;
  lessonId: string | null;
};

// --- dates, all as calendar days in UTC so no time zone can shift them --------------------------

const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);

export const addDays = (date: string, days: number) => {
  const next = toUtc(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
};

/** ISO weekday: Monday 1 … Sunday 7. */
export const isoDay = (date: string) => ((toUtc(date).getUTCDay() + 6) % 7) + 1;

/** The Monday of the week holding `date`. */
export const weekStart = (date: string) => addDays(date, 1 - isoDay(date));

const daysBetween = (from: string, to: string) => Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000);

// --- lessons linked to slots -------------------------------------------------------------------

export type LessonLink = { id: string; status: Exclude<LessonStatus, 'needs-planning'> };

/** `${slotId}:${date}` → the lesson planned for that occurrence (the latest, when there are several). */
export async function linkedLessons(ownerId: string, from: string, to: string): Promise<Map<string, LessonLink>> {
  const docs = await StudioLesson.find({ ownerId, archived: false, slotId: { $ne: '' }, date: { $gte: from, $lte: to } })
    .sort({ updatedAt: 1 })
    .select('slotId date status')
    .lean<Array<{ _id: { toString(): string }; slotId: string; date: string; status: LessonLink['status'] }>>();
  return new Map(docs.map((doc) => [`${doc.slotId}:${doc.date}`, { id: doc._id.toString(), status: doc.status }]));
}

// --- views ----------------------------------------------------------------------------------------

async function classNames(ownerId: string, ids: string[]): Promise<Map<string, ClassDoc>> {
  const wanted = [...new Set(ids.filter(Boolean))];
  if (!wanted.length) return new Map();
  const docs = await StudioClass.find({ ownerId, _id: { $in: wanted } }).lean<ClassDoc[]>();
  return new Map(docs.map((doc) => [doc._id.toString(), doc]));
}

export function toSlotView(doc: SlotDoc, classes: Map<string, ClassDoc>): SlotView {
  return {
    id: doc._id.toString(),
    kind: doc.kind as SlotKind,
    title: doc.title ?? '',
    classId: doc.classId ?? '',
    className: classes.get(doc.classId ?? '')?.name ?? '',
    subject: doc.subject ?? '',
    room: doc.room ?? '',
    period: doc.period ?? '',
    day: doc.day,
    repeat: (doc.repeat ?? 'weekly') as SlotRepeat,
    start: doc.start,
    end: doc.end,
    from: doc.from ?? '',
    until: doc.until ?? '',
  };
}

const byTime = <T extends { day: number; start: string; end: string }>(a: T, b: T) =>
  a.day - b.day || a.start.localeCompare(b.start) || a.end.localeCompare(b.end);

/**
 * Every slot occurrence from `from` to `to` inclusive, in date and time order. A daily block runs
 * on each of `schoolDays` (#1268).
 */
export function expand(slots: SlotView[], from: string, to: string, lessons: Map<string, LessonLink>, schoolDays: number[] = DEFAULT_SCHOOL_DAYS): Occurrence[] {
  const out: Occurrence[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const day = isoDay(date);
    for (const slot of slots) {
      if (slot.repeat === 'daily' ? !schoolDays.includes(day) : slot.day !== day) continue;
      if (slot.from && date < slot.from) continue;
      if (slot.until && date > slot.until) continue;
      const key = `${slot.id}:${date}`;
      const lesson = slot.kind === 'lesson' ? lessons.get(key) : undefined;
      out.push({
        key,
        slotId: slot.id,
        date,
        day,
        start: slot.start,
        end: slot.end,
        kind: slot.kind,
        title: slot.kind === 'lesson' ? slot.className || slot.title || 'Lesson' : slot.title,
        classId: slot.classId,
        className: slot.className,
        subject: slot.subject,
        room: slot.room,
        period: slot.period,
        status: slot.kind === 'lesson' ? (lesson?.status ?? 'needs-planning') : null,
        lessonId: lesson?.id ?? null,
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

export async function loadSlots(ownerId: string): Promise<SlotView[]> {
  const docs = await StudioSlot.find({ ownerId }).lean<SlotDoc[]>();
  const classes = await classNames(ownerId, docs.map((doc) => doc.classId ?? ''));
  return docs.map((doc) => toSlotView(doc, classes)).sort(byTime);
}

export async function occurrencesFor(ownerId: string, from: string, to: string): Promise<Occurrence[]> {
  const [slots, lessons, schoolDays] = await Promise.all([loadSlots(ownerId), linkedLessons(ownerId, from, to), schoolDaysOf(ownerId)]);
  return expand(slots, from, to, lessons, schoolDays);
}

/** A lesson slot must name one of the teacher's own classes; its subject defaults to the class's. */
async function checked(ownerId: string, body: SlotBody): Promise<SlotBody> {
  if (body.kind !== 'lesson') return { ...body, classId: '' };
  const own = (await classNames(ownerId, [body.classId])).get(body.classId);
  if (!own) throw AppError.badRequest('VALIDATION_ERROR', 'Choose one of your classes');
  return { ...body, subject: body.subject || own.subject };
}

export function timetableRoutes(router: Router): void {
  router.get(
    '/slots',
    handle(async (_req, res) => {
      res.json({ slots: await loadSlots(ownerOf(res)) });
    }),
  );

  router.post(
    '/slots',
    validate({ body: slotBodySchema }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const body = await checked(ownerId, req.body as SlotBody);
      const doc = await StudioSlot.create({ ...body, ownerId });
      const classes = await classNames(ownerId, [body.classId]);
      res.status(201).json(toSlotView(doc.toObject() as SlotDoc, classes));
    }),
  );

  router.put(
    '/slots/:id',
    validate({ body: slotBodySchema }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const id = idParam(req, 'id', 'That timetable slot');
      const body = await checked(ownerId, req.body as SlotBody);
      const doc = await StudioSlot.findOneAndUpdate({ _id: id, ownerId }, { $set: body }, { returnDocument: 'after', runValidators: true }).lean<SlotDoc>();
      if (!doc) throw AppError.notFound('That timetable slot was not found');
      res.json(toSlotView(doc, await classNames(ownerId, [body.classId])));
    }),
  );

  router.delete(
    '/slots/:id',
    handle(async (req, res) => {
      const id = idParam(req, 'id', 'That timetable slot');
      const result = await StudioSlot.deleteOne({ _id: id, ownerId: ownerOf(res) });
      if (result.deletedCount === 0) throw AppError.notFound('That timetable slot was not found');
      // Lessons planned for it are kept, just no longer pinned to a block that is gone.
      await StudioLesson.updateMany({ ownerId: ownerOf(res), slotId: id }, { $set: { slotId: '' } });
      res.status(204).end();
    }),
  );

  router.get(
    '/day-layout',
    handle(async (_req, res) => {
      const doc = await StudioDayLayout.findOne({ ownerId: ownerOf(res) }).lean<DayLayoutDoc | null>();
      res.json({ layout: doc ? toLayoutView(doc) : null });
    }),
  );

  router.put(
    '/day-layout',
    validate({ body: dayLayoutSchema }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const doc = await StudioDayLayout.findOneAndUpdate(
        { ownerId },
        { $set: { ...(req.body as DayLayoutBody), ownerId } },
        { upsert: true, returnDocument: 'after', runValidators: true },
      ).lean<DayLayoutDoc>();
      res.json({ layout: toLayoutView(doc as DayLayoutDoc) });
    }),
  );

  router.get(
    '/timetable',
    validate({ query: rangeQuery }),
    handle(async (req, res) => {
      const { from, to } = req.query as z.infer<typeof rangeQuery>;
      const span = daysBetween(from, to);
      if (span < 0) throw AppError.badRequest('VALIDATION_ERROR', 'The end date is before the start date');
      if (span >= MAX_RANGE_DAYS) throw AppError.badRequest('VALIDATION_ERROR', 'Ask for at most six weeks at a time');
      res.json({ from, to, occurrences: await occurrencesFor(ownerOf(res), from, to) });
    }),
  );
}
