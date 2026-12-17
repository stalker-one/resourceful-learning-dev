/**
 * Class Profiles (#1235, design slides 28-32): set a class up once so every lesson for it is
 * personalised.
 *
 *   GET    /api/lesson-studio/classes?view=active|archived|all   the teacher's classes, A-Z
 *   POST   /api/lesson-studio/classes                            add a class
 *   GET    /api/lesson-studio/classes/:id
 *   PUT    /api/lesson-studio/classes/:id
 *   PATCH  /api/lesson-studio/classes/:id                        { archived }
 *   DELETE /api/lesson-studio/classes/:id                        (and its timetable slots and lessons)
 *   POST   /api/lesson-studio/classes/organise                   "Describe your class" (slide 31b)
 *
 * Pupils are kept by code only, never by name ("visible only to authorised users"): a code is a
 * short token with no spaces, so a full name cannot be stored by accident. Every class belongs to
 * one teacher, and another account asking for it is told it does not exist.
 */

import mongoose, { type InferSchemaType } from 'mongoose';
import { Router } from 'express';
import { z } from 'zod';
import { requireEngine, type EngineGateway } from '../../core/engineGateway/index.js';
import { AppError } from '../../core/errors/index.js';
import { validate } from '../../core/validation/index.js';
import { ENGINE_TOOL, handle, idParam, ownerOf, userOf } from './access.js';
import { StudioLesson } from './lessonModel.js';
import { StudioScheme } from './schemeModel.js';
import { StudioSlot } from './slotModel.js';

export const ATTAINMENT = ['working-towards', 'mixed', 'expected', 'greater-depth'] as const;

/** A pupil code: letters and digits, up to 12, no spaces — initials or a school code, never a name. */
export const PUPIL_CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,11}$/;

const PupilSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, maxlength: 12 },
    groups: { type: [String], default: [] },
    note: { type: String, default: '', maxlength: 200 },
  },
  { _id: false },
);

const SupportGroupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 40 },
    strategy: { type: String, default: '', maxlength: 300 },
  },
  { _id: false },
);

const ClassSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    subject: { type: String, required: true, trim: true, maxlength: 80 },
    yearGroup: { type: String, default: '', trim: true, maxlength: 40 },
    keyStage: { type: String, default: '', maxlength: 4 },
    curriculumName: { type: String, default: '', trim: true, maxlength: 80 },
    pupilCount: { type: Number, default: 0, min: 0, max: 60 },
    duration: { type: Number, default: 60, min: 20, max: 180 },
    attainment: { type: String, enum: [...ATTAINMENT, ''], default: '' },
    needs: { type: [String], default: [] },
    priorLearning: { type: String, default: '', maxlength: 1000 },
    supportGroups: { type: [SupportGroupSchema], default: [] },
    pupils: { type: [PupilSchema], default: [] },
    notes: { type: String, default: '', maxlength: 2000 },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'lesson_studio_classes' },
);

export type ClassDoc = InferSchemaType<typeof ClassSchema> & { _id: mongoose.Types.ObjectId };

export const StudioClass = mongoose.model('LessonStudioClass', ClassSchema);

const groupName = z.string().trim().min(1).max(40);

export const classBodySchema = z
  .object({
    name: z.string().trim().min(1, 'Give the class a name').max(60),
    subject: z.string().trim().min(1, 'Choose a subject').max(80),
    yearGroup: z.string().trim().max(40).default(''),
    keyStage: z.enum(['', 'KS1', 'KS2', 'KS3', 'KS4', 'KS5']).default(''),
    curriculumName: z.string().trim().max(80).default(''),
    pupilCount: z.coerce.number().int().min(0).max(60).default(0),
    duration: z.coerce.number().int().min(20).max(180).default(60),
    attainment: z.enum([...ATTAINMENT, '']).default(''),
    needs: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
    priorLearning: z.string().trim().max(1000).default(''),
    supportGroups: z
      .array(z.object({ name: groupName, strategy: z.string().trim().max(300).default('') }))
      .max(12)
      .default([]),
    pupils: z
      .array(
        z.object({
          code: z
            .string()
            .trim()
            .regex(PUPIL_CODE, 'Use a pupil code or initials (no spaces), never a name'),
          groups: z.array(groupName).max(12).default([]),
          note: z.string().trim().max(200).default(''),
        }),
      )
      .max(60)
      .default([]),
    notes: z.string().trim().max(2000).default(''),
  })
  .superRefine((value, ctx) => {
    const codes = new Set<string>();
    value.pupils.forEach((pupil, index) => {
      const key = pupil.code.toUpperCase();
      if (codes.has(key)) {
        ctx.addIssue({ code: 'custom', path: ['pupils', index, 'code'], message: `${pupil.code} is listed twice` });
      }
      codes.add(key);
    });
  });

export type ClassBody = z.infer<typeof classBodySchema>;

const viewQuery = z.object({ view: z.enum(['active', 'archived', 'all']).default('active') });

const archiveBody = z.object({ archived: z.boolean() });

const organiseBody = z.object({
  notes: z.string().trim().min(3, 'Tell us a little about the class').max(4000),
  subject: z.string().trim().max(80).default(''),
  yearGroup: z.string().trim().max(40).default(''),
  needOptions: z.array(z.string().trim().min(1).max(40)).max(40).default([]),
});

export type ClassView = {
  id: string;
  name: string;
  subject: string;
  yearGroup: string;
  keyStage: string;
  curriculumName: string;
  pupilCount: number;
  duration: number;
  attainment: string;
  needs: string[];
  priorLearning: string;
  supportGroups: Array<{ name: string; strategy: string }>;
  pupils: Array<{ code: string; groups: string[]; note: string }>;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : String(value ?? ''));

export function toClassView(doc: ClassDoc): ClassView {
  return {
    id: doc._id.toString(),
    name: doc.name,
    subject: doc.subject,
    yearGroup: doc.yearGroup ?? '',
    keyStage: doc.keyStage ?? '',
    curriculumName: doc.curriculumName ?? '',
    pupilCount: doc.pupilCount ?? 0,
    duration: doc.duration ?? 60,
    attainment: doc.attainment ?? '',
    needs: [...(doc.needs ?? [])],
    priorLearning: doc.priorLearning ?? '',
    supportGroups: (doc.supportGroups ?? []).map((group) => ({ name: group.name, strategy: group.strategy ?? '' })),
    pupils: (doc.pupils ?? []).map((pupil) => ({ code: pupil.code, groups: [...(pupil.groups ?? [])], note: pupil.note ?? '' })),
    notes: doc.notes ?? '',
    archived: Boolean(doc.archived),
    createdAt: iso((doc as { createdAt?: unknown }).createdAt),
    updatedAt: iso((doc as { updatedAt?: unknown }).updatedAt),
  };
}

/** One of the teacher's own classes, or 404 — never someone else's. */
export async function findOwnClass(ownerId: string, id: string): Promise<ClassDoc> {
  const doc = await StudioClass.findOne({ _id: id, ownerId }).lean<ClassDoc>();
  if (!doc) throw AppError.notFound('That class was not found');
  return doc;
}

/** Group names a pupil carries must be groups the class has; unknown ones are dropped. */
function tidy(body: ClassBody): ClassBody {
  const groups = new Set(body.supportGroups.map((group) => group.name));
  return {
    ...body,
    needs: [...new Set(body.needs)],
    pupils: body.pupils.map((pupil) => ({ ...pupil, groups: [...new Set(pupil.groups)].filter((name) => groups.has(name)) })),
    pupilCount: Math.max(body.pupilCount, body.pupils.length),
  };
}

export type OrganiseSuggestion = {
  field: 'attainment' | 'need' | 'prior-learning' | 'support-group' | 'pupil';
  value: string;
  detail: string;
  pupilCodes: string[];
  quote: string;
};

export function classRoutes(router: Router, engine: EngineGateway | null): void {
  router.get(
    '/classes',
    validate({ query: viewQuery }),
    handle(async (req, res) => {
      const { view } = req.query as unknown as z.infer<typeof viewQuery>;
      const filter: Record<string, unknown> = { ownerId: ownerOf(res) };
      if (view !== 'all') filter.archived = view === 'archived';
      const docs = await StudioClass.find(filter).collation({ locale: 'en', strength: 2 }).sort({ name: 1 }).lean<ClassDoc[]>();
      res.json({ classes: docs.map(toClassView) });
    }),
  );

  // Before `/classes/:id`, so "organise" is never read as an id.
  router.post(
    '/classes/organise',
    validate({ body: organiseBody }),
    handle(async (req, res) => {
      const body = req.body as z.infer<typeof organiseBody>;
      const reply = await requireEngine(engine).post<{ suggestions: OrganiseSuggestion[] }>(`${ENGINE_TOOL}/organise-class`, {
        body,
        user: userOf(res),
      });
      res.json({ suggestions: reply.suggestions ?? [] });
    }),
  );

  router.post(
    '/classes',
    validate({ body: classBodySchema }),
    handle(async (req, res) => {
      const doc = await StudioClass.create({ ...tidy(req.body as ClassBody), ownerId: ownerOf(res) });
      res.status(201).json(toClassView(doc.toObject() as ClassDoc));
    }),
  );

  router.get(
    '/classes/:id',
    handle(async (req, res) => {
      res.json(toClassView(await findOwnClass(ownerOf(res), idParam(req, 'id', 'That class'))));
    }),
  );

  router.put(
    '/classes/:id',
    validate({ body: classBodySchema }),
    handle(async (req, res) => {
      const id = idParam(req, 'id', 'That class');
      const doc = await StudioClass.findOneAndUpdate(
        { _id: id, ownerId: ownerOf(res) },
        { $set: tidy(req.body as ClassBody) },
        { returnDocument: 'after', runValidators: true },
      ).lean<ClassDoc>();
      if (!doc) throw AppError.notFound('That class was not found');
      res.json(toClassView(doc));
    }),
  );

  router.patch(
    '/classes/:id',
    validate({ body: archiveBody }),
    handle(async (req, res) => {
      const id = idParam(req, 'id', 'That class');
      const { archived } = req.body as z.infer<typeof archiveBody>;
      const doc = await StudioClass.findOneAndUpdate({ _id: id, ownerId: ownerOf(res) }, { $set: { archived } }, { returnDocument: 'after' }).lean<ClassDoc>();
      if (!doc) throw AppError.notFound('That class was not found');
      res.json(toClassView(doc));
    }),
  );

  router.delete(
    '/classes/:id',
    handle(async (req, res) => {
      const id = idParam(req, 'id', 'That class');
      const result = await StudioClass.deleteOne({ _id: id, ownerId: ownerOf(res) });
      if (result.deletedCount === 0) throw AppError.notFound('That class was not found');
      await StudioSlot.deleteMany({ ownerId: ownerOf(res), classId: id });
      await StudioLesson.deleteMany({ ownerId: ownerOf(res), classId: id });
      await StudioScheme.deleteMany({ ownerId: ownerOf(res), classId: id });
      res.status(204).end();
    }),
  );
}
