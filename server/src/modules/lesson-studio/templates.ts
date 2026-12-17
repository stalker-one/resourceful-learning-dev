/**
 * Templates (#1239, design slides 33 and 37–39): the built-in layouts, and school Word and
 * PowerPoint templates that keep their own formatting and branding.
 *
 *   GET    /api/lesson-studio/templates                  built-ins, my uploads, my school's; the defaults
 *   POST   /api/lesson-studio/templates                  upload a .docx/.pptx (multipart `file`, `name`)
 *   PUT    /api/lesson-studio/templates/default          { templateId, scope: 'me' | 'school' }
 *   GET    /api/lesson-studio/templates/:id              one upload, with every detected slot
 *   PATCH  /api/lesson-studio/templates/:id              { name?, scope?, status?, slots? }
 *   DELETE /api/lesson-studio/templates/:id
 *   POST   /api/lesson-studio/templates/:id/sample       { lessonId? } a lesson written into it, beside the original text
 *   POST   /api/lesson-studio/templates/:id/sample-file  { lessonId?, values, copies } that sample as the filled file
 *   GET    /api/lesson-studio/templates/builtin/:layout/preview  a built-in layout filled with the sample lesson
 *   GET    /api/lesson-studio/templates/:id/preview      what an upload holds, in order (#1262)
 *   GET    /api/lesson-studio/templates/:id/file         the original file, as uploaded
 *   POST   /api/lesson-studio/templates/:id/example      a plan the school filled in (multipart `file`)
 *   DELETE /api/lesson-studio/templates/:id/example
 *   POST   /api/lesson-studio/lessons/:id/fill           { templateId } the lesson's text for each field, to check
 *   POST   /api/lesson-studio/lessons/:id/export         { templateId, values, copies } the filled original file
 *
 * Upload: the file is checked (extension, MIME type, size, a zip container) and read by the
 * engine (prompt 1), which says which pieces of text a new lesson fills. It is saved as a
 * `draft` until the teacher has checked those and saves it as `ready`. Only a school admin can
 * share a template with the school (`scope: 'school'`) or set the school's default.
 *
 * An example plan (#1262) is read to text by the engine and sent with every fill, so the AI
 * writes to the same standard (depth, detail, length) without copying it. With one, a Word
 * template's fields may hold more: Word boxes grow with their text, slide boxes do not.
 *
 * Built-in layouts download through `GET /lessons/:id/download?layout=` (lessons.ts).
 */

import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import multer from 'multer';
import { z } from 'zod';
import { requireEngine, type EngineGateway } from '../../core/engineGateway/index.js';
import { AppError } from '../../core/errors/index.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { ENGINE_TOOL, handle, idParam, ownerOf, userOf } from './access.js';
import { findOwnClass } from './classes.js';
import { StudioLesson, type LessonDoc } from './lessonModel.js';
import { contextFor, exportMetaFor, findOwnLesson, sendFile, titleOf, type ExportedFile } from './lessons.js';
import { StudioProfile } from './profile.js';
import { SAMPLE_META, SAMPLE_PLAN } from './samplePlan.js';
import {
  BUILT_INS,
  builtInOf,
  BUILT_IN_SLIDES,
  defaultSlidesFor,
  defaultTemplateFor,
  FIELD_KEYS,
  schoolDefaultId,
  schoolSlidesDefaultId,
  schoolKeyFor,
  SLOT_MODES,
  SLOT_ROLES,
  StudioSchoolSettings,
  isBuiltInLayout,
  StudioTemplate,
  TEMPLATE_SCOPES,
  type TemplateDoc,
  type TemplateSlot,
  visibleFilter,
} from './templateModel.js';

export const MAX_TEMPLATE_BYTES = 10 * 1024 * 1024;

const MIME_BY_KIND = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
} as const;

/** Browsers send these for Office files they do not recognise; the extension and bytes decide. */
const GENERIC_MIMES = new Set(['application/octet-stream', 'application/zip', 'application/x-zip-compressed', '']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_TEMPLATE_BYTES, files: 1, fields: 4 },
});

const uploadErrors = ((err: unknown, _req: Request, _res: Response, next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    next(
      err.code === 'LIMIT_FILE_SIZE'
        ? AppError.badRequest('TEMPLATE_TOO_LARGE', 'The file is too large (max 10 MB)')
        : AppError.badRequest('TEMPLATE_UPLOAD_FAILED', 'Upload one .docx or .pptx file'),
    );
    return;
  }
  next(err);
}) as unknown as RequestHandler;

/** `.docx` or `.pptx`, by extension, MIME type and the zip signature every Office file starts with. */
export function kindOf(file: { originalname: string; mimetype: string; buffer: Buffer }): 'docx' | 'pptx' {
  const extension = file.originalname.toLowerCase().match(/\.(docx|pptx)$/)?.[1] as 'docx' | 'pptx' | undefined;
  if (!extension) throw AppError.badRequest('TEMPLATE_FILE_TYPE', 'Upload a Word (.docx) or PowerPoint (.pptx) file');
  if (file.mimetype !== MIME_BY_KIND[extension] && !GENERIC_MIMES.has(file.mimetype)) {
    throw AppError.badRequest('TEMPLATE_FILE_TYPE', 'Upload a Word (.docx) or PowerPoint (.pptx) file');
  }
  if (file.buffer.length < 4 || file.buffer[0] !== 0x50 || file.buffer[1] !== 0x4b) {
    throw AppError.badRequest('TEMPLATE_FILE_TYPE', 'That file is not a Word or PowerPoint document');
  }
  return extension;
}

const slotEdit = z
  .object({
    id: z.string().trim().min(1).max(64),
    role: z.enum(SLOT_ROLES),
    field: z.enum(FIELD_KEYS).nullable().optional(),
    label: z.string().trim().max(60).optional(),
    mode: z.enum(SLOT_MODES).optional(),
  })
  .strict();

const patchBody = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    scope: z.enum(TEMPLATE_SCOPES).optional(),
    status: z.enum(['draft', 'ready']).optional(),
    slots: z.array(slotEdit).max(2000).optional(),
  })
  .strict();

const defaultBody = z.object({
  templateId: z.string().trim().max(64),
  scope: z.enum(['me', 'school']).default('me'),
});

const sampleBody = z.object({ lessonId: z.string().trim().max(64).optional() });

const valueSchema = z.object({
  id: z.string().trim().min(1).max(80),
  text: z.string().max(4000),
  aiSuggested: z.boolean().optional(),
});

const renderBody = z.object({
  lessonId: z.string().trim().max(64).optional(),
  values: z.array(valueSchema).max(4000),
  copies: z.array(z.coerce.number().int().min(1).max(500)).max(6).default([]),
});

const fillBody = z.object({ templateId: z.string().trim().min(1).max(64) });
const exportBody = renderBody.omit({ lessonId: true }).extend({ templateId: z.string().trim().min(1).max(64) });

export type TemplateSummary = {
  id: string;
  name: string;
  kind: 'docx' | 'pptx';
  filename: string;
  status: 'draft' | 'ready';
  scope: 'mine' | 'school';
  mine: boolean;
  fieldCount: number;
  toCheck: number;
  slideCount: number;
  hasExample: boolean;
  updatedAt: string;
};

export type ExampleView = {
  filename: string;
  kind: 'docx' | 'pptx';
  size: number;
  chars: number;
  truncated: boolean;
  uploadedAt: string;
  /** The start of the text the AI is given, so the teacher can see it was read. */
  excerpt: string;
};

export type TemplateView = TemplateSummary & {
  summary: string;
  sections: string[];
  repeatableSlides: number[];
  slots: TemplateSlot[];
  example: ExampleView | null;
};

/** A Word field's limit when the template has an example: room for a full, detailed section. */
export const EXAMPLE_FIELD_CHARS = 2000;
/**
 * A large Word box (the engine gives a long or empty box 1200 characters) grows with its text, so
 * it may hold a lesson's whole timed main part and run over a page (#1269).
 */
export const LONG_FIELD_CHARS = 4000;
const LONG_BOX = 1200;
const EXCERPT_CHARS = 600;

type Outline = { blocks: Array<{ kind: string; text: string; level: number; rows: string[][] }>; truncated: boolean };

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : String(value ?? ''));

function toSummary(doc: TemplateDoc, ownerId: string): TemplateSummary {
  const slots = doc.slots ?? [];
  return {
    id: doc._id.toString(),
    name: doc.name,
    kind: doc.kind as 'docx' | 'pptx',
    filename: doc.filename ?? '',
    status: (doc.status ?? 'draft') as 'draft' | 'ready',
    scope: (doc.scope ?? 'mine') as 'mine' | 'school',
    mine: doc.ownerId === ownerId,
    fieldCount: slots.filter((s) => s.role === 'field').length,
    toCheck: slots.filter((s) => s.role !== 'fixed' && s.needsConfirmation).length,
    slideCount: doc.slideCount ?? 0,
    hasExample: Boolean(doc.example?.text),
    updatedAt: iso((doc as { updatedAt?: unknown }).updatedAt),
  };
}

function exampleOf(doc: TemplateDoc): ExampleView | null {
  const example = doc.example;
  if (!example?.text) return null;
  return {
    filename: example.filename ?? '',
    kind: example.kind as 'docx' | 'pptx',
    size: example.size ?? 0,
    chars: example.chars ?? example.text.length,
    truncated: example.truncated ?? false,
    uploadedAt: iso(example.uploadedAt),
    excerpt: example.text.slice(0, EXCERPT_CHARS),
  };
}

function toView(doc: TemplateDoc, ownerId: string): TemplateView {
  return {
    ...toSummary(doc, ownerId),
    summary: doc.summary ?? '',
    sections: [...(doc.sections ?? [])],
    repeatableSlides: [...(doc.repeatableSlides ?? [])],
    slots: (doc.slots ?? []).map((slot) => ({ ...slot })),
    example: exampleOf(doc),
  };
}

/** A template id from a body: anything that is not a Mongo id can only be "not found". */
function templateIdOf(value: string): string {
  if (!isValidObjectId(value)) throw AppError.notFound('That template was not found');
  return value;
}

const isSchoolAdmin = (res: Response) => userOf(res).role === 'school_admin';

/** The caller's School Hub organisation, worked out once per request. */
async function schoolOf(res: Response): Promise<string> {
  if (typeof res.locals.studioSchool !== 'string') {
    const user = userOf(res);
    res.locals.studioSchool = await schoolKeyFor(user.userId, user.role);
  }
  return res.locals.studioSchool as string;
}

async function findVisible(res: Response, id: string, withFile = false): Promise<TemplateDoc> {
  const user = userOf(res);
  const query = StudioTemplate.findOne({ _id: id, ...visibleFilter(user.userId, await schoolOf(res)) });
  const doc = (await (withFile ? query.select('+file') : query).lean()) as TemplateDoc | null;
  if (!doc) throw AppError.notFound('That template was not found');
  return doc;
}

async function findOwn(res: Response, id: string): Promise<TemplateDoc> {
  const doc = await findVisible(res, id);
  if (doc.ownerId !== ownerOf(res)) throw AppError.forbidden('Only the teacher who uploaded this template can change it');
  return doc;
}

/**
 * How much a slot may hold. A Word table cell grows with its text, so its large boxes take a full,
 * timed main part; every Word field gets more room when an example sets a fuller standard. A
 * slide's boxes keep the room the slide has.
 */
export function capOf(doc: Pick<TemplateDoc, 'kind' | 'example'>, slot: Pick<TemplateSlot, 'maxChars' | 'role'>): number {
  const cap = slot.maxChars ?? 300;
  if (doc.kind !== 'docx' || slot.role !== 'field') return cap;
  if (cap >= LONG_BOX) return Math.max(cap, LONG_FIELD_CHARS);
  return doc.example?.text ? Math.max(cap, EXAMPLE_FIELD_CHARS) : cap;
}

/** What the engine needs to read or fill the file: the slots as saved (limits as `capOf`). */
const engineSlots = (doc: TemplateDoc) =>
  (doc.slots ?? []).map((slot) => ({
    id: slot.id,
    location: slot.location ?? '',
    context: slot.context ?? '',
    original: slot.original ?? '',
    maxChars: capOf(doc, slot),
    slide: slot.slide ?? 0,
    group: slot.group ?? '',
    role: slot.role ?? 'fixed',
    field: slot.field ?? null,
    label: slot.label ?? '',
    purpose: slot.purpose ?? '',
    mode: slot.mode ?? 'replace',
    confidence: slot.confidence ?? 1,
    needsConfirmation: slot.needsConfirmation ?? false,
  }));

/** A lean read gives the stored file as a BSON Binary, a hydrated one as a Buffer. */
export function bytesOf(file: unknown): Buffer {
  if (Buffer.isBuffer(file)) return file;
  const binary = file as { buffer?: Uint8Array; value?: () => Uint8Array } | null;
  if (binary?.buffer instanceof Uint8Array) return Buffer.from(binary.buffer);
  throw AppError.notFound('The template file is missing');
}

const engineFile = (doc: TemplateDoc) => ({
  kind: doc.kind,
  filename: doc.filename ?? '',
  contentBase64: bytesOf(doc.file).toString('base64'),
});

type Filled = { values: Array<{ id: string; text: string; aiSuggested: boolean }>; copies: number[]; issues: string[] };

function needsFields(doc: TemplateDoc): void {
  if (!(doc.slots ?? []).some((slot) => slot.role === 'field')) {
    throw AppError.badRequest('TEMPLATE_NO_FIELDS', 'Choose at least one part of the template to fill');
  }
}

/** The lesson a sample uses: the one asked for, else the teacher's latest written lesson. */
async function sampleLesson(ownerId: string, lessonId?: string): Promise<LessonDoc | null> {
  if (lessonId) {
    const lesson = await findOwnLesson(ownerId, lessonId);
    if (!lesson.plan) throw AppError.badRequest('VALIDATION_ERROR', 'Create the lesson first');
    return lesson;
  }
  return (await StudioLesson.findOne({ ownerId, plan: { $ne: null }, archived: { $ne: true } })
    .sort({ updatedAt: -1 })
    .lean()) as LessonDoc | null;
}

async function fillInput(ownerId: string, lesson: LessonDoc | null) {
  if (!lesson) return { meta: SAMPLE_META, plan: SAMPLE_PLAN, context: null };
  const cls = await findOwnClass(ownerId, lesson.classId).catch(() => null);
  const context = cls ? await contextFor(ownerId, { ...lesson, topic: lesson.topic || titleOf(lesson) } as LessonDoc, cls) : null;
  return { meta: await exportMetaFor(ownerId, lesson), plan: lesson.plan, context };
}

/** A PowerPoint template saved as the Word default before #1319: it moves to the slides default. */
async function isSlides(id: string | undefined): Promise<boolean> {
  return Boolean(id && isValidObjectId(id) && (await StudioTemplate.exists({ _id: id, kind: 'pptx' })));
}

/** The four defaults (#1319): the teacher's and the school's, for Word and for slides. */
async function defaultsFor(ownerId: string, school: string) {
  const [defaultId, slidesDefaultId, schoolDefault, schoolSlides] = await Promise.all([
    defaultTemplateFor(ownerId, school),
    defaultSlidesFor(ownerId, school),
    schoolDefaultId(school),
    schoolSlidesDefaultId(school),
  ]);
  return { defaultId, slidesDefaultId, schoolDefaultId: schoolDefault, schoolSlidesDefaultId: schoolSlides };
}

export function templateRoutes(router: Router, engine: EngineGateway | null): void {
  router.get(
    '/templates',
    handle(async (_req, res) => {
      const user = userOf(res);
      const school = await schoolOf(res);
      const docs = (await StudioTemplate.find(visibleFilter(user.userId, school))
        .sort({ updatedAt: -1 })
        .lean()) as unknown as TemplateDoc[];
      res.json({
        builtIn: BUILT_INS,
        templates: docs.map((doc) => toSummary(doc, user.userId)),
        ...(await defaultsFor(user.userId, school)),
        canManageSchool: isSchoolAdmin(res),
      });
    }),
  );

  router.post(
    '/templates',
    upload.single('file') as unknown as RequestHandler,
    uploadErrors,
    handle(async (req, res) => {
      const file = (req as unknown as { file?: Express.Multer.File }).file;
      if (!file) throw AppError.badRequest('TEMPLATE_NO_FILE', 'Choose a .docx or .pptx file to upload');
      const kind = kindOf(file);
      const user = userOf(res);
      const typed = String((req.body as { name?: unknown } | undefined)?.name ?? '').trim();
      const name = (typed || file.originalname.replace(/\.(docx|pptx)$/i, '')).slice(0, 80) || 'My template';
      const analysed = await requireEngine(engine).post<{
        slots: TemplateSlot[];
        summary: string;
        sections: string[];
        repeatableSlides: number[];
        slideCount: number;
      }>(`${ENGINE_TOOL}/analyse-template`, {
        body: { kind, filename: file.originalname.slice(0, 200), contentBase64: file.buffer.toString('base64') },
        user,
        timeoutMs: 180_000,
      });
      const doc = await StudioTemplate.create({
        ownerId: user.userId,
        schoolId: await schoolOf(res),
        name,
        kind,
        filename: file.originalname.slice(0, 200),
        size: file.size,
        file: file.buffer,
        status: 'draft',
        summary: analysed.summary ?? '',
        sections: analysed.sections ?? [],
        repeatableSlides: analysed.repeatableSlides ?? [],
        slideCount: analysed.slideCount ?? 0,
        slots: analysed.slots ?? [],
      });
      const saved = doc.toObject() as TemplateDoc;
      res.status(201).json(toView(saved, user.userId));
    }),
  );

  router.put(
    '/templates/default',
    validate({ body: defaultBody }),
    handle(async (req, res) => {
      const user = userOf(res);
      const { templateId, scope } = req.body as z.infer<typeof defaultBody>;
      const school = await schoolOf(res);
      // A PowerPoint template is the slides default and a Word one (or a built-in layout) the
      // Word default: one never replaces the other (#1319). LessonStudio's own slides clear
      // the slides default.
      let kind: 'docx' | 'pptx' = 'docx';
      let id = templateId;
      if (templateId === BUILT_IN_SLIDES) {
        kind = 'pptx';
        id = '';
      } else if (templateId && !builtInOf(templateId)) {
        const doc = await findVisible(res, templateIdOf(templateId));
        if (doc.status !== 'ready') throw AppError.badRequest('TEMPLATE_NOT_READY', 'Check and save the template first');
        if (scope === 'school' && doc.scope !== 'school') {
          throw AppError.badRequest('TEMPLATE_NOT_SHARED', 'Share the template with your school first');
        }
        kind = doc.kind === 'pptx' ? 'pptx' : 'docx';
      }
      const set = kind === 'pptx' ? { defaultSlidesTemplateId: id } : { defaultTemplateId: id };
      if (scope === 'school') {
        if (!isSchoolAdmin(res)) throw AppError.forbidden('Only a school admin can set the school default');
        const settings = await StudioSchoolSettings.findOne({ schoolId: school }).lean();
        const moved = kind === 'pptx' && (await isSlides(settings?.defaultTemplateId)) ? { defaultTemplateId: '' } : {};
        await StudioSchoolSettings.updateOne({ schoolId: school }, { $set: { ...moved, ...set } }, { upsert: true });
      } else {
        const profile = await StudioProfile.findOne({ ownerId: user.userId }).select('defaultTemplateId').lean();
        const moved = kind === 'pptx' && (await isSlides(profile?.defaultTemplateId)) ? { defaultTemplateId: '' } : {};
        await StudioProfile.updateOne(
          { ownerId: user.userId },
          { $set: { ...moved, ...set }, $setOnInsert: { ownerId: user.userId } },
          { upsert: true },
        );
      }
      res.json(await defaultsFor(user.userId, school));
    }),
  );

  router.get(
    '/templates/builtin/:layout/preview',
    handle(async (req, res) => {
      const layout = String(req.params.layout ?? '');
      if (!isBuiltInLayout(layout)) throw AppError.notFound('That layout was not found');
      const preview = await requireEngine(engine).post<Outline>(`${ENGINE_TOOL}/preview-layout`, {
        body: { meta: SAMPLE_META, plan: SAMPLE_PLAN, layout },
        user: userOf(res),
      });
      res.json({ template: BUILT_INS.find((item) => item.layout === layout), ...preview });
    }),
  );

  router.get(
    '/templates/:id',
    handle(async (req, res) => {
      const doc = await findVisible(res, idParam(req, 'id', 'That template'));
      res.json(toView(doc, ownerOf(res)));
    }),
  );

  router.patch(
    '/templates/:id',
    validate({ body: patchBody }),
    handle(async (req, res) => {
      const doc = await findOwn(res, idParam(req, 'id', 'That template'));
      const body = req.body as z.infer<typeof patchBody>;
      const update: Record<string, unknown> = {};
      if (body.name !== undefined) update.name = body.name;
      if (body.scope !== undefined) {
        if (body.scope === 'school' && !isSchoolAdmin(res)) {
          throw AppError.forbidden('Only a school admin can share a template with the school');
        }
        update.scope = body.scope;
      }
      if (body.slots) {
        const edits = new Map(body.slots.map((edit) => [edit.id, edit]));
        const groups = new Map<string, (typeof body.slots)[number]>();
        for (const slot of doc.slots ?? []) {
          const edit = edits.get(slot.id);
          if (edit && slot.group) groups.set(slot.group, edit);
        }
        update.slots = (doc.slots ?? []).map((slot) => {
          const edit = edits.get(slot.id) ?? (slot.group ? groups.get(slot.group) : undefined);
          if (!edit) return slot;
          const role = edit.role;
          return {
            ...slot,
            role,
            field: role === 'field' ? (edit.field ?? slot.field ?? 'other') : slot.field,
            label: edit.label ?? slot.label,
            mode: edit.mode ?? slot.mode,
            needsConfirmation: false,
          };
        });
      }
      if (body.status !== undefined) {
        const slots = (update.slots ?? doc.slots ?? []) as TemplateSlot[];
        if (body.status === 'ready' && !slots.some((slot) => slot.role === 'field')) {
          throw AppError.badRequest('TEMPLATE_NO_FIELDS', 'Choose at least one part of the template to fill');
        }
        update.status = body.status;
      }
      const saved = (await StudioTemplate.findByIdAndUpdate(doc._id, { $set: update }, { new: true }).lean()) as unknown as TemplateDoc;
      res.json(toView(saved, ownerOf(res)));
    }),
  );

  router.delete(
    '/templates/:id',
    handle(async (req, res) => {
      const doc = await findOwn(res, idParam(req, 'id', 'That template'));
      const id = doc._id.toString();
      await StudioTemplate.deleteOne({ _id: doc._id });
      // A default that pointed here falls back to the next choice (school, then platform).
      for (const field of ['defaultTemplateId', 'defaultSlidesTemplateId'] as const) {
        await StudioProfile.updateMany({ [field]: id }, { $set: { [field]: '' } });
        await StudioSchoolSettings.updateMany({ [field]: id }, { $set: { [field]: '' } });
      }
      res.status(204).end();
    }),
  );

  router.get(
    '/templates/:id/preview',
    handle(async (req, res) => {
      const doc = await findVisible(res, idParam(req, 'id', 'That template'), true);
      const preview = await requireEngine(engine).post<Outline>(`${ENGINE_TOOL}/preview-template`, {
        body: engineFile(doc),
        user: userOf(res),
      });
      res.json(preview);
    }),
  );

  router.get(
    '/templates/:id/file',
    handle(async (req, res) => {
      const doc = await findVisible(res, idParam(req, 'id', 'That template'), true);
      const kind = doc.kind as 'docx' | 'pptx';
      sendFile(res, {
        filename: doc.filename || `${doc.name}.${kind}`,
        mime: MIME_BY_KIND[kind],
        contentBase64: bytesOf(doc.file).toString('base64'),
      });
    }),
  );

  router.post(
    '/templates/:id/example',
    upload.single('file') as unknown as RequestHandler,
    uploadErrors,
    handle(async (req, res) => {
      const doc = await findOwn(res, idParam(req, 'id', 'That template'));
      const file = (req as unknown as { file?: Express.Multer.File }).file;
      if (!file) throw AppError.badRequest('TEMPLATE_NO_FILE', 'Choose the filled-in .docx or .pptx plan to upload');
      const kind = kindOf(file);
      const read = await requireEngine(engine).post<{ text: string; chars: number; truncated: boolean }>(
        `${ENGINE_TOOL}/read-example`,
        {
          body: { kind, filename: file.originalname.slice(0, 200), contentBase64: file.buffer.toString('base64') },
          user: userOf(res),
          timeoutMs: 60_000,
        },
      );
      const example = {
        filename: file.originalname.slice(0, 200),
        kind,
        size: file.size,
        text: read.text.slice(0, 20_000),
        chars: read.chars,
        truncated: read.truncated,
        uploadedAt: new Date(),
      };
      const saved = (await StudioTemplate.findByIdAndUpdate(doc._id, { $set: { example } }, { new: true }).lean()) as unknown as TemplateDoc;
      res.json(toView(saved, ownerOf(res)));
    }),
  );

  router.delete(
    '/templates/:id/example',
    handle(async (req, res) => {
      const doc = await findOwn(res, idParam(req, 'id', 'That template'));
      const saved = (await StudioTemplate.findByIdAndUpdate(doc._id, { $set: { example: null } }, { new: true }).lean()) as unknown as TemplateDoc;
      res.json(toView(saved, ownerOf(res)));
    }),
  );

  router.post(
    '/templates/:id/sample',
    validate({ body: sampleBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const doc = await findVisible(res, idParam(req, 'id', 'That template'));
      needsFields(doc);
      const { lessonId } = req.body as z.infer<typeof sampleBody>;
      const lesson = await sampleLesson(ownerId, lessonId);
      const filled = await requireEngine(engine).post<Filled>(`${ENGINE_TOOL}/fill-template`, {
        body: {
          kind: doc.kind,
          slots: engineSlots(doc),
          repeatableSlides: doc.repeatableSlides ?? [],
          example: doc.example?.text ?? '',
          ...(await fillInput(ownerId, lesson)),
        },
        user: userOf(res),
        timeoutMs: 180_000,
      });
      res.json({
        lesson: lesson ? { id: lesson._id.toString(), title: titleOf(lesson) } : null,
        ...filled,
      });
    }),
  );

  router.post(
    '/templates/:id/sample-file',
    validate({ body: renderBody }),
    handle(async (req, res) => {
      const doc = await findVisible(res, idParam(req, 'id', 'That template'), true);
      const { values, copies } = req.body as z.infer<typeof renderBody>;
      const file = await requireEngine(engine).post<ExportedFile>(`${ENGINE_TOOL}/render-template`, {
        body: { file: engineFile(doc), slots: engineSlots(doc), values, copies, filename: `${doc.name} sample` },
        user: userOf(res),
      });
      sendFile(res, file);
    }),
  );

  router.post(
    '/lessons/:id/fill',
    validate({ body: fillBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const lesson = await findOwnLesson(ownerId, idParam(req, 'id', 'That lesson'));
      if (!lesson.plan) throw AppError.badRequest('VALIDATION_ERROR', 'Create the lesson first');
      const { templateId } = req.body as z.infer<typeof fillBody>;
      const doc = await findVisible(res, templateIdOf(templateId));
      if (doc.status !== 'ready') throw AppError.badRequest('TEMPLATE_NOT_READY', 'Check and save the template first');
      needsFields(doc);
      const filled = await requireEngine(engine).post<Filled>(`${ENGINE_TOOL}/fill-template`, {
        body: {
          kind: doc.kind,
          slots: engineSlots(doc),
          repeatableSlides: doc.repeatableSlides ?? [],
          example: doc.example?.text ?? '',
          ...(await fillInput(ownerId, lesson)),
        },
        user: userOf(res),
        timeoutMs: 180_000,
      });
      const labels = new Map((doc.slots ?? []).map((slot) => [slot.id, slot]));
      res.json({
        template: toSummary(doc, ownerId),
        values: filled.values.map((value) => {
          const base = labels.get(value.id.startsWith('copy') ? value.id.slice(value.id.indexOf(':') + 1) : value.id);
          return {
            ...value,
            label: base?.label || base?.original?.slice(0, 40) || value.id,
            field: base?.field ?? null,
            slide: base?.slide ?? 0,
            maxChars: base ? capOf(doc, base) : 400,
            copy: value.id.startsWith('copy'),
          };
        }),
        copies: filled.copies,
        issues: filled.issues,
      });
    }),
  );

  router.post(
    '/lessons/:id/export',
    validate({ body: exportBody }),
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const lesson = await findOwnLesson(ownerId, idParam(req, 'id', 'That lesson'));
      const { templateId, values, copies } = req.body as z.infer<typeof exportBody>;
      const doc = await findVisible(res, templateIdOf(templateId), true);
      const file = await requireEngine(engine).post<ExportedFile>(`${ENGINE_TOOL}/render-template`, {
        body: {
          file: engineFile(doc),
          slots: engineSlots(doc),
          values,
          copies,
          filename: `${titleOf(lesson)} ${lesson.date ?? ''}`.trim(),
        },
        user: userOf(res),
      });
      sendFile(res, file);
    }),
  );
}
