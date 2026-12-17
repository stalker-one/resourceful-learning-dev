/**
 * English Hub section content (#961), mounted by the english-hub module.
 *
 * Learner (published only; otherwise 404, and the client keeps its bundled Macbeth content):
 *   GET …/articles/:slug/characters[/:key]      GET …/articles/:slug/themes[/:key]
 *   GET …/articles/:slug/context                GET …/articles/:slug/quotations
 *   GET …/articles/:slug/essay-plans[/:key]     GET …/articles/:slug/extracts[/:key]
 *   (Act by Act and the final quiz read this too: see quizzes/routes.ts.)
 *
 * Admin (`admin_token`), per section key:
 *   POST   …/admin/articles/:articleId/ai-upload/detect             multipart file | text: which section (#989)
 *   GET    …/admin/articles/:articleId/section-content              every section's state
 *   GET    …/admin/articles/:articleId/section-content/:sectionKey  content + import (polls)
 *   POST   …/section-content/:sectionKey/import                     multipart file | text + template
 *   PATCH  …/section-content/:sectionKey                            { published } (overview: writes it in)
 *   PATCH  …/section-content/:sectionKey/data                       { data }: the admin's edits (#989)
 *   PATCH  …/section-content/:sectionKey/image                      { path, url }: one picture
 *   DELETE …/section-content/:sectionKey
 */

import type { ErrorRequestHandler, Router } from 'express';
import multer from 'multer';
import type { Types } from 'mongoose';
import { z } from 'zod';
import { requireEngine, type EngineGateway } from '../../../core/engineGateway/index.js';
import { AppError } from '../../../core/errors/index.js';
import { requireFeature } from '../../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../../core/http.js';
import { validate } from '../../../core/validation/index.js';
import { adminAuth } from '../../../legacy/middleware/adminAuth.js';
import { adminContext } from '../fullText/service.js';
import { EnglishHubArticle } from '../model.js';
import { EnglishHubSectionContent, SECTION_KEYS, type SectionContentDoc, type SectionKey } from './model.js';
import { applyOverview } from './overview.js';
import { keepPictures, pictureLibrary, sharePictures } from './pictures.js';

const FEATURE = 'english-hub';
export const SECTION_IMPORT_PATH = '/tools/english-hub/section-import';
export const DETECT_PATH = '/tools/english-hub/detect';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, fieldSize: 4 * 1024 * 1024 },
});

const uploadError: ErrorRequestHandler = (err, _req, _res, next) => {
  if (err instanceof multer.MulterError) {
    next(new AppError('ENGLISH_HUB_UPLOAD_TOO_LARGE', 413, 'That file is too large to import (20 MB at most)'));
    return;
  }
  next(err);
};

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

const admin: RequestHandler[] = [adminAuth as unknown as RequestHandler, requireFeature(FEATURE)];

const notFound = () => new AppError('ENGLISH_HUB_SECTION_NOT_FOUND', 404, 'This page is not available yet');

const slugParams = z.object({ slug: z.string().trim().min(1).max(140) });
const slugKeyParams = slugParams.extend({ key: z.string().trim().min(1).max(80) });
const articleParams = z.object({ articleId: z.string().regex(/^[a-f0-9]{24}$/i, 'not an id') });
const sectionParams = articleParams.extend({ sectionKey: z.enum(SECTION_KEYS) });
const publishBody = z.object({ published: z.boolean() });
/** An admin's edits: the whole page's content. Bounded so a runaway client cannot store megabytes. */
const dataBody = z.object({
  data: z.record(z.string(), z.unknown()).refine((d) => JSON.stringify(d).length <= 3_000_000, 'That content is too large'),
});
const imageBody = z.object({
  /** Dot path to an `imageUrl` in the content, e.g. `characters.0.imageUrl`. */
  path: z.string().trim().min(1).max(200).regex(/(^|\.)imageUrl$/, 'only image fields can be set here'),
  url: z.string().trim().max(400),
});

type Item = { key?: string } & Record<string, unknown>;

function list(data: Record<string, unknown> | null | undefined, field: string): Item[] {
  const value = data?.[field];
  return Array.isArray(value) ? (value as Item[]) : [];
}

function adminId(req: Request): string {
  return String((req as unknown as { admin?: { id?: string } }).admin?.id ?? 'admin');
}

/** A section's published content for a published article, or `null`. Act by Act and quizzes use it. */
export async function publishedSection(articleId: Types.ObjectId | string, sectionKey: SectionKey) {
  const row = (await EnglishHubSectionContent.findOne({ articleId, sectionKey }).lean()) as {
    status?: string;
    data?: Record<string, unknown> | null;
    liveData?: Record<string, unknown> | null;
  } | null;
  // The last published version stays live while a re-upload waits as a draft (#1186). Rows
  // published before `liveData` existed are still served from `data`.
  return row?.liveData ?? (row?.status === 'published' ? row.data ?? null : null);
}

/** A published page, with every empty picture borrowed from Characters and Themes (#1186). */
export async function learnerContent(articleId: Types.ObjectId | string, sectionKey: SectionKey) {
  const data = await publishedSection(articleId, sectionKey);
  if (!data) return null;
  const [characters, themes] = await Promise.all([
    sectionKey === 'characters' ? data : publishedSection(articleId, 'characters'),
    sectionKey === 'themes' ? data : publishedSection(articleId, 'themes'),
  ]);
  return sharePictures(data, pictureLibrary(characters, themes)) as Record<string, unknown>;
}

async function learnerSection(slug: string, sectionKey: SectionKey) {
  const article = (await EnglishHubArticle.findOne({ slug, published: true }).select('_id').lean()) as {
    _id: Types.ObjectId;
  } | null;
  if (!article) throw notFound();
  const data = await learnerContent(article._id, sectionKey);
  if (!data) throw notFound();
  return data;
}

function adminView(row: SectionContentDoc | null, sectionKey: SectionKey) {
  return {
    sectionKey,
    status: row?.status ?? 'draft',
    hasContent: Boolean(row?.data),
    // A re-upload waits as a draft while learners keep the last published version (#1186): say so,
    // or a new document looks done while the site still shows the old one.
    liveOnSite: Boolean(row?.liveData) || row?.status === 'published',
    data: row?.data ?? null,
    warnings: row?.warnings ?? [],
    publishedAt: row?.publishedAt ?? null,
    import: {
      status: row?.importStatus ?? 'idle',
      percent: row?.importPercent ?? 0,
      stage: row?.importStage ?? '',
      error: row?.importError || null,
      source: row?.importSource || null,
    },
  };
}

type EngineJob = {
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
  stage?: string | null;
  percent?: number | null;
  result?: { output?: { data?: unknown; warnings?: unknown } } | null;
  error?: { message?: string } | null;
};

async function poll(engine: EngineGateway, row: SectionContentDoc, req: Request) {
  if (row.importStatus !== 'running' || !row.importJobId) return row;
  const job = await engine.get<EngineJob>(`/jobs/${encodeURIComponent(row.importJobId)}`, {
    user: adminContext(adminId(req)),
  });
  if (job.status === 'succeeded') {
    const data = job.result?.output?.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      row.importStatus = 'failed';
      row.importError = 'The import came back empty';
    } else if (row.savedJobId !== row.importJobId) {
      // Pictures an admin uploaded survive a new import (#1134).
      row.data = keepPictures(row.data ?? {}, data) as Record<string, unknown>;
      row.markModified('data');
      row.warnings = Array.isArray(job.result?.output?.warnings) ? (job.result!.output!.warnings as string[]) : [];
      row.savedJobId = row.importJobId;
      // A new import is a draft until an admin has looked at it.
      row.status = 'draft';
      row.publishedAt = null;
      row.importStatus = 'succeeded';
      row.importPercent = 100;
      row.importStage = 'done';
    }
  } else if (job.status === 'failed' || job.status === 'cancelled') {
    row.importStatus = 'failed';
    row.importError = job.error?.message || 'The import failed';
  } else {
    row.importPercent = Number(job.percent ?? 0);
    row.importStage = String(job.stage ?? job.status);
  }
  await row.save();
  return row;
}

/** Set `value` at a dot path that already exists in `data`. */
function setAtPath(data: Record<string, unknown>, path: string, value: string): boolean {
  const parts = path.split('.');
  let node: unknown = data;
  for (const part of parts.slice(0, -1)) {
    if (node === null || typeof node !== 'object') return false;
    node = (node as Record<string, unknown>)[part];
  }
  const last = parts[parts.length - 1]!;
  if (node === null || typeof node !== 'object' || !(last in (node as Record<string, unknown>))) return false;
  (node as Record<string, unknown>)[last] = value;
  return true;
}

export function mountSections(router: Router, engine: EngineGateway | null): void {
  // —— learner ——

  const byList = (sectionKey: SectionKey, field: string, wrap: (data: Record<string, unknown>, items: Item[]) => unknown) =>
    handle(async (req, res) => {
      const { slug } = req.params as z.infer<typeof slugParams>;
      const data = await learnerSection(slug, sectionKey);
      res.json(wrap(data, list(data, field)));
    });

  const byKey = (sectionKey: SectionKey, field: string, name: string) =>
    handle(async (req, res) => {
      const { slug, key } = req.params as z.infer<typeof slugKeyParams>;
      const item = list(await learnerSection(slug, sectionKey), field).find((i) => i.key === key);
      if (!item) throw notFound();
      res.json({ [name]: item });
    });

  const learner = (path: string, params: z.ZodTypeAny, handler: RequestHandler) =>
    router.get(`/english-hub/articles/:slug/${path}`, requireFeature(FEATURE), validate({ params }), handler);

  learner('characters', slugParams, byList('characters', 'characters', (_d, items) => ({ characters: items, progress: null })));
  learner('characters/:key', slugKeyParams, byKey('characters', 'characters', 'character'));
  learner(
    'themes',
    slugParams,
    byList('themes', 'themes', (d, items) => ({ themes: items, recommended: d.recommended ?? null, progress: null })),
  );
  learner('themes/:key', slugKeyParams, byKey('themes', 'themes', 'theme'));
  learner(
    'context',
    slugParams,
    handle(async (req, res) => {
      const { slug } = req.params as z.infer<typeof slugParams>;
      res.json({ context: await learnerSection(slug, 'context'), progress: null });
    }),
  );
  learner(
    'quotations',
    slugParams,
    handle(async (req, res) => {
      const { slug } = req.params as z.infer<typeof slugParams>;
      res.json({ ...(await learnerSection(slug, 'quotations')), progress: null });
    }),
  );
  learner(
    'essay-plans',
    slugParams,
    byList('essay-plans', 'essays', (_d, items) => ({ essays: items, guidedKey: items[0]?.key ?? null, progress: null })),
  );
  learner('essay-plans/:key', slugKeyParams, byKey('essay-plans', 'essays', 'essay'));
  learner('extracts', slugParams, byList('extract-walkthrough', 'extracts', (_d, items) => ({ extracts: items, progress: null })));
  learner('extracts/:key', slugKeyParams, byKey('extract-walkthrough', 'extracts', 'extract'));

  // —— admin ——

  const base = '/english-hub/admin/articles/:articleId/section-content';

  // Which section a document is for (#989): a suggestion the admin confirms or changes.
  router.post(
    '/english-hub/admin/articles/:articleId/ai-upload/detect',
    ...admin,
    validate({ params: articleParams }),
    upload.single('file'),
    uploadError,
    handle(async (req, res) => {
      const { articleId } = req.params as z.infer<typeof articleParams>;
      const article = (await EnglishHubArticle.findById(articleId).select('_id title').exec()) as {
        title: string;
      } | null;
      if (!article) throw AppError.notFound('Article not found');
      const body = (req.body ?? {}) as { text?: string };
      const file = (req as unknown as { file?: { originalname: string; buffer: Buffer } }).file;
      if (!file && !body.text?.trim()) {
        throw AppError.badRequest('ENGLISH_HUB_NO_SOURCE', 'Upload the document, or paste its text');
      }
      const detection = await requireEngine(engine).post<{
        sectionKey: string;
        confidence: number;
        reason: string;
        source: string;
      }>(DETECT_PATH, {
        body: {
          articleTitle: article.title,
          ...(file
            ? { document: { filename: file.originalname, contentBase64: file.buffer.toString('base64') } }
            : { text: body.text }),
        },
        user: adminContext(adminId(req)),
      });
      res.json(detection);
    }),
  );

  router.get(
    base,
    ...admin,
    validate({ params: articleParams }),
    handle(async (req, res) => {
      const { articleId } = req.params as z.infer<typeof articleParams>;
      const rows = (await EnglishHubSectionContent.find({ articleId }).exec()) as SectionContentDoc[];
      res.json({
        sections: SECTION_KEYS.map((key) => {
          const { data: _data, ...rest } = adminView(rows.find((r) => r.sectionKey === key) ?? null, key);
          return rest;
        }),
      });
    }),
  );

  router.get(
    `${base}/:sectionKey`,
    ...admin,
    validate({ params: sectionParams }),
    handle(async (req, res) => {
      const { articleId, sectionKey } = req.params as z.infer<typeof sectionParams>;
      let row = (await EnglishHubSectionContent.findOne({ articleId, sectionKey }).exec()) as SectionContentDoc | null;
      if (row?.importStatus === 'running') row = await poll(requireEngine(engine), row, req);
      res.json(adminView(row, sectionKey));
    }),
  );

  router.post(
    `${base}/:sectionKey/import`,
    ...admin,
    validate({ params: sectionParams }),
    upload.single('file'),
    uploadError,
    handle(async (req, res) => {
      const { articleId, sectionKey } = req.params as z.infer<typeof sectionParams>;
      const article = (await EnglishHubArticle.findById(articleId).select('_id title kind').exec()) as {
        _id: Types.ObjectId;
        title: string;
        kind?: string;
      } | null;
      if (!article) throw AppError.notFound('Article not found');
      const body = (req.body ?? {}) as { text?: string; template?: string };
      const file = (req as unknown as { file?: { originalname: string; buffer: Buffer } }).file;
      if (!file && !body.text?.trim()) {
        throw AppError.badRequest('ENGLISH_HUB_NO_SOURCE', 'Upload the document, or paste its text');
      }
      let template: unknown;
      try {
        template = JSON.parse(String(body.template ?? ''));
      } catch {
        throw AppError.badRequest('ENGLISH_HUB_BAD_TEMPLATE', 'The page template is missing');
      }
      if (!template || typeof template !== 'object' || Array.isArray(template)) {
        throw AppError.badRequest('ENGLISH_HUB_BAD_TEMPLATE', 'The page template is missing');
      }
      const existing = (await EnglishHubSectionContent.findOne({ articleId, sectionKey }).exec()) as SectionContentDoc | null;
      if (existing?.importStatus === 'running') {
        throw new AppError('ENGLISH_HUB_IMPORT_RUNNING', 409, 'An import is already running for this section');
      }
      const accepted = await requireEngine(engine).post<{ jobId: string }>(SECTION_IMPORT_PATH, {
        body: {
          articleTitle: article.title,
          sectionKey,
          kind: article.kind === 'novel' ? 'novel' : 'play',
          template,
          ...(file
            ? { document: { filename: file.originalname, contentBase64: file.buffer.toString('base64') } }
            : { text: body.text }),
        },
        user: adminContext(adminId(req)),
      });
      if (!accepted?.jobId) throw new AppError('ENGLISH_HUB_IMPORT_FAILED', 502, 'The import could not be started');
      await EnglishHubSectionContent.updateOne(
        { articleId, sectionKey },
        {
          $set: {
            importStatus: 'running',
            importJobId: accepted.jobId,
            importPercent: 0,
            importStage: 'queued',
            importError: '',
            importSource: file?.originalname ?? 'text',
          },
        },
        { upsert: true },
      );
      res.status(202).json({ jobId: accepted.jobId, status: 'running' });
    }),
  );

  router.patch(
    `${base}/:sectionKey`,
    ...admin,
    validate({ params: sectionParams, body: publishBody }),
    handle(async (req, res) => {
      const { articleId, sectionKey } = req.params as z.infer<typeof sectionParams>;
      const { published } = req.body as z.infer<typeof publishBody>;
      const row = (await EnglishHubSectionContent.findOne({ articleId, sectionKey }).exec()) as SectionContentDoc | null;
      if (!row?.data) throw AppError.badRequest('ENGLISH_HUB_NOTHING_TO_PUBLISH', 'Import this section first');
      if (published && row.importStatus === 'running') {
        throw new AppError('ENGLISH_HUB_IMPORT_RUNNING', 409, 'Wait for the import to finish');
      }
      // The Overview's draft is published by writing it into the Overview's own fields, where
      // each part is then edited from its own link.
      const applied = published && sectionKey === 'overview' ? await applyOverview(articleId, row.data) : undefined;
      row.status = published ? 'published' : 'draft';
      row.publishedAt = published ? new Date() : null;
      row.liveData = published ? row.data : null;
      row.markModified('liveData');
      await row.save();
      res.json({ ...adminView(row, sectionKey), ...(applied ? { applied } : {}) });
    }),
  );

  router.patch(
    `${base}/:sectionKey/data`,
    ...admin,
    validate({ params: sectionParams, body: dataBody }),
    handle(async (req, res) => {
      const { articleId, sectionKey } = req.params as z.infer<typeof sectionParams>;
      const { data } = req.body as z.infer<typeof dataBody>;
      const row = (await EnglishHubSectionContent.findOne({ articleId, sectionKey }).exec()) as SectionContentDoc | null;
      if (!row?.data) throw AppError.badRequest('ENGLISH_HUB_NOTHING_TO_EDIT', 'Upload this section first');
      if (row.importStatus === 'running') {
        throw new AppError('ENGLISH_HUB_IMPORT_RUNNING', 409, 'Wait for the import to finish');
      }
      // Edits to a published page go live as they are saved, like the Overview's own editors.
      row.data = data;
      row.markModified('data');
      if (row.status === 'published') {
        row.liveData = data;
        row.markModified('liveData');
      }
      await row.save();
      res.json(adminView(row, sectionKey));
    }),
  );

  router.patch(
    `${base}/:sectionKey/image`,
    ...admin,
    validate({ params: sectionParams, body: imageBody }),
    handle(async (req, res) => {
      const { articleId, sectionKey } = req.params as z.infer<typeof sectionParams>;
      const { path, url } = req.body as z.infer<typeof imageBody>;
      const row = (await EnglishHubSectionContent.findOne({ articleId, sectionKey }).exec()) as SectionContentDoc | null;
      if (!row?.data) throw notFound();
      const data = JSON.parse(JSON.stringify(row.data)) as Record<string, unknown>;
      if (!setAtPath(data, path, url)) throw AppError.badRequest('ENGLISH_HUB_NO_SUCH_IMAGE', 'There is no picture at that place');
      row.data = data;
      row.markModified('data');
      // A picture is safe to show at once, even on a page whose new draft is still in review.
      if (row.liveData) {
        const live = JSON.parse(JSON.stringify(row.liveData)) as Record<string, unknown>;
        if (setAtPath(live, path, url)) {
          row.liveData = live;
          row.markModified('liveData');
        }
      }
      await row.save();
      res.json(adminView(row, sectionKey));
    }),
  );

  router.delete(
    `${base}/:sectionKey`,
    ...admin,
    validate({ params: sectionParams }),
    handle(async (req, res) => {
      const { articleId, sectionKey } = req.params as z.infer<typeof sectionParams>;
      await EnglishHubSectionContent.deleteOne({ articleId, sectionKey });
      res.status(204).send();
    }),
  );
}
