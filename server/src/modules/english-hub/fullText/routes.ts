/**
 * English Hub full-text routes (#925), mounted by the english-hub module.
 *
 * Learner (published texts only; anything else is a 404 so the page keeps its Coming soon):
 *   GET  /api/english-hub/articles/:slug/full-text                 contents + progress
 *   GET  /api/english-hub/articles/:slug/full-text/scenes/:sceneKey one scene, prev / next, n of total
 *   POST /api/english-hub/articles/:slug/full-text/progress        mark a scene read (signed in)
 *
 * Admin (`admin_token`):
 *   GET    …/admin/articles/:articleId/full-text                    the draft or published text
 *   PATCH  …/admin/articles/:articleId/full-text                    { published }
 *   DELETE …/admin/articles/:articleId/full-text                    remove the text
 *   POST   …/admin/articles/:articleId/full-text/preview            parse only (engine, no model)
 *   POST   …/admin/articles/:articleId/full-text/import             start an import job
 *   GET    …/admin/articles/:articleId/full-text/import             poll it; saves the draft once done
 *   GET    …/admin/articles/:articleId/full-text/scenes/:sceneKey   one scene to edit
 *   PATCH  …/admin/articles/:articleId/full-text/scenes/:sceneKey   title, location, recap
 *   PATCH  …/scenes/:sceneKey/lines/:lineId                         text, speaker, kind
 *   PUT    …/scenes/:sceneKey/notes/:noteId                         create or replace a note ("new" adds)
 *   DELETE …/scenes/:sceneKey/notes/:noteId
 */

import type { ErrorRequestHandler, Router } from 'express';
import jwt from 'jsonwebtoken';
import multer from 'multer';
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
import { EnglishHubArticle } from '../model.js';
import {
  EnglishHubFullText,
  EnglishHubReadProgress,
  EnglishHubScene,
  type FullTextDoc,
  type LineAttrs,
  type NoteAttrs,
} from './model.js';
import {
  articleLineParams,
  articleNoteParams,
  articleParams,
  articleSceneParams,
  importFields,
  lineEdit,
  noteEdit,
  progressBody,
  publishBody,
  sceneEdit,
  slugParams,
  slugSceneParams,
} from './schemas.js';
import {
  PARSE_PATH,
  adminContext,
  adminView,
  attachNote,
  contentsOf,
  engineBody,
  loadScene,
  markRead,
  nextNoteId,
  notFound,
  pollImport,
  position,
  readSceneKeys,
  refreshSummary,
  sceneView,
  startImport,
  type ImportSource,
} from './service.js';

const FEATURE = 'english-hub';

/** A whole play as a PDF is a few megabytes; the text of one is a few hundred kilobytes. */
const importUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, fieldSize: 4 * 1024 * 1024 },
});

/** Multer's own errors (a file over the limit) as an answer, not a 500. */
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

/** A scene's lines and notes as plain objects: spreading a Mongoose subdocument copies its internals. */
function plain(scene: { toObject: () => unknown }) {
  const { lines, notes } = scene.toObject() as { lines: LineAttrs[]; notes: NoteAttrs[] };
  return { lines, notes };
}

const admin: RequestHandler[] = [adminAuth as unknown as RequestHandler, requireFeature(FEATURE)];

/** The signed-in learner's id, or `null`: the contents are public, the progress is not. */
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
  const decoded = (req as unknown as { admin?: { id?: string } }).admin;
  return String(decoded?.id ?? 'admin');
}

async function publishedText(slug: string) {
  const article = await EnglishHubArticle.findOne({ slug, published: true }).select('_id').lean();
  if (!article) throw notFound();
  const text = (await EnglishHubFullText.findOne({
    articleId: (article as { _id: unknown })._id,
    status: 'published',
  }).exec()) as FullTextDoc | null;
  if (!text || text.parts.length === 0) throw notFound();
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

async function adminText(articleId: string): Promise<FullTextDoc> {
  const text = (await EnglishHubFullText.findOne({ articleId }).exec()) as FullTextDoc | null;
  if (!text) throw notFound();
  return text;
}

function importSource(req: Request): ImportSource {
  const fields = importFields.safeParse(req.body ?? {});
  if (!fields.success) {
    throw AppError.badRequest('VALIDATION_ERROR', 'Request validation failed', {
      issues: fields.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  const { kind, text, withNotes } = fields.data;
  const file = (req as unknown as { file?: { originalname: string; buffer: Buffer } }).file;
  if (file && text?.trim()) {
    throw AppError.badRequest('ENGLISH_HUB_TWO_SOURCES', 'Send a file or the text, not both');
  }
  if (file) return { kind, withNotes, file };
  if (text?.trim()) return { kind, withNotes, text };
  throw AppError.badRequest('ENGLISH_HUB_NO_SOURCE', 'Upload the text as a file, or paste it');
}

export function mountFullText(router: Router, engine: EngineGateway | null): void {
  // —— learner ——

  router.get(
    '/english-hub/articles/:slug/full-text',
    requireFeature(FEATURE),
    validate({ params: slugParams }),
    handle(async (req, res) => {
      const { slug } = req.params as z.infer<typeof slugParams>;
      const text = await publishedText(slug);
      const userId = optionalStudentId(req);
      res.json({
        parts: contentsOf(text),
        progress: userId ? { readSceneKeys: await readSceneKeys(userId, text.articleId) } : null,
      });
    }),
  );

  router.get(
    '/english-hub/articles/:slug/full-text/scenes/:sceneKey',
    requireFeature(FEATURE),
    validate({ params: slugSceneParams }),
    handle(async (req, res) => {
      const { slug, sceneKey } = req.params as z.infer<typeof slugSceneParams>;
      const text = await publishedText(slug);
      const scene = (await EnglishHubScene.findOne({ articleId: text.articleId, key: sceneKey }).lean()) as
        | (Parameters<typeof sceneView>[0] & { order: number; partKey?: string })
        | null;
      if (!scene) throw notFound();
      const view = sceneView(scene);
      // Every scene's recap can send the learner to its act's page and quick check (#928).
      if (view.recap && !view.recap.checkHref && scene.partKey) {
        view.recap.checkHref = `/english-hub/${slug}/act-by-act?act=${encodeURIComponent(scene.partKey)}`;
      }
      res.json({ scene: view, ...(await position(text.articleId, scene.order)) });
    }),
  );

  router.post(
    '/english-hub/articles/:slug/full-text/progress',
    studentAuth as unknown as RequestHandler,
    requireFeature(FEATURE),
    validate({ params: slugParams, body: progressBody }),
    handle(async (req, res) => {
      const { slug } = req.params as z.infer<typeof slugParams>;
      const { sceneKey } = req.body as z.infer<typeof progressBody>;
      const text = await publishedText(slug);
      if (!(await EnglishHubScene.exists({ articleId: text.articleId, key: sceneKey }))) throw notFound();
      const userId = String((req as unknown as { student?: { id?: string } }).student?.id ?? '');
      if (!userId) throw AppError.unauthorized();
      res.json({ readSceneKeys: await markRead(userId, text.articleId, sceneKey) });
    }),
  );

  // —— admin: the text as a whole ——

  const base = '/english-hub/admin/articles/:articleId/full-text';

  router.get(
    base,
    ...admin,
    validate({ params: articleParams }),
    handle(async (req, res) => {
      const { articleId } = req.params as z.infer<typeof articleParams>;
      await adminArticle(articleId);
      res.json(adminView(await adminText(articleId)));
    }),
  );

  router.patch(
    base,
    ...admin,
    validate({ params: articleParams, body: publishBody }),
    handle(async (req, res) => {
      const { articleId } = req.params as z.infer<typeof articleParams>;
      const { published } = req.body as z.infer<typeof publishBody>;
      const text = await adminText(articleId);
      if (published && text.parts.length === 0) {
        throw AppError.badRequest('ENGLISH_HUB_NOTHING_TO_PUBLISH', 'Import the text before publishing it');
      }
      if (published && text.importStatus === 'running') {
        throw new AppError('ENGLISH_HUB_IMPORT_RUNNING', 409, 'Wait for the import to finish before publishing');
      }
      text.status = published ? 'published' : 'draft';
      text.publishedAt = published ? new Date() : null;
      await text.save();
      res.json(adminView(text));
    }),
  );

  router.delete(
    base,
    ...admin,
    validate({ params: articleParams }),
    handle(async (req, res) => {
      const { articleId } = req.params as z.infer<typeof articleParams>;
      await Promise.all([
        EnglishHubScene.deleteMany({ articleId }),
        EnglishHubFullText.deleteOne({ articleId }),
        EnglishHubReadProgress.deleteMany({ articleId }),
      ]);
      res.status(204).send();
    }),
  );

  // —— admin: import ——

  router.post(
    `${base}/preview`,
    ...admin,
    validate({ params: articleParams }),
    importUpload.single('file'),
    uploadError,
    handle(async (req, res) => {
      const { articleId } = req.params as z.infer<typeof articleParams>;
      const article = await adminArticle(articleId);
      const source = importSource(req);
      const preview = await requireEngine(engine).post(PARSE_PATH, {
        body: engineBody(article.title, { ...source, withNotes: false } as ImportSource),
        user: adminContext(adminId(req)),
      });
      res.json(preview);
    }),
  );

  router.post(
    `${base}/import`,
    ...admin,
    validate({ params: articleParams }),
    importUpload.single('file'),
    uploadError,
    handle(async (req, res) => {
      const { articleId } = req.params as z.infer<typeof articleParams>;
      const article = await adminArticle(articleId);
      const existing = (await EnglishHubFullText.findOne({ articleId }).exec()) as FullTextDoc | null;
      if (existing?.importStatus === 'running') {
        throw new AppError('ENGLISH_HUB_IMPORT_RUNNING', 409, 'An import is already running for this text');
      }
      const jobId = await startImport(requireEngine(engine), article, importSource(req), adminContext(adminId(req)));
      res.status(202).json({ jobId, status: 'running' });
    }),
  );

  router.get(
    `${base}/import`,
    ...admin,
    validate({ params: articleParams }),
    handle(async (req, res) => {
      const { articleId } = req.params as z.infer<typeof articleParams>;
      await adminArticle(articleId);
      const text = await adminText(articleId);
      const current =
        text.importStatus === 'running' ? await pollImport(requireEngine(engine), text, adminContext(adminId(req))) : text;
      res.json(adminView(current));
    }),
  );

  // —— admin: editing ——

  router.get(
    `${base}/scenes/:sceneKey`,
    ...admin,
    validate({ params: articleSceneParams }),
    handle(async (req, res) => {
      const { articleId, sceneKey } = req.params as z.infer<typeof articleSceneParams>;
      const scene = await loadScene(articleId, sceneKey);
      res.json({ scene: sceneView(scene), ...(await position(articleId, scene.order)) });
    }),
  );

  router.patch(
    `${base}/scenes/:sceneKey`,
    ...admin,
    validate({ params: articleSceneParams, body: sceneEdit }),
    handle(async (req, res) => {
      const { articleId, sceneKey } = req.params as z.infer<typeof articleSceneParams>;
      const edit = req.body as z.infer<typeof sceneEdit>;
      const scene = await loadScene(articleId, sceneKey);
      if (edit.title !== undefined) scene.title = edit.title;
      if (edit.location !== undefined) scene.location = edit.location;
      if (edit.recap !== undefined) scene.recap = edit.recap ? { ...edit.recap, checkHref: edit.recap.checkHref ?? null } : null;
      await scene.save();
      await refreshSummary(articleId);
      res.json({ scene: sceneView(scene) });
    }),
  );

  router.patch(
    `${base}/scenes/:sceneKey/lines/:lineId`,
    ...admin,
    validate({ params: articleLineParams, body: lineEdit }),
    handle(async (req, res) => {
      const { articleId, sceneKey, lineId } = req.params as z.infer<typeof articleLineParams>;
      const edit = req.body as z.infer<typeof lineEdit>;
      const scene = await loadScene(articleId, sceneKey);
      const { lines } = plain(scene);
      if (!lines.some((l) => l.id === lineId)) throw AppError.notFound('Line not found');
      scene.lines = lines.map((l) =>
        l.id !== lineId
          ? l
          : {
              ...l,
              ...(edit.text !== undefined ? { text: edit.text } : {}),
              ...(edit.speaker !== undefined ? { speaker: edit.speaker || null } : {}),
              ...(edit.kind !== undefined ? { kind: edit.kind } : {}),
            },
      );
      scene.markModified('lines');
      await scene.save();
      res.json({ scene: sceneView(scene) });
    }),
  );

  router.put(
    `${base}/scenes/:sceneKey/notes/:noteId`,
    ...admin,
    validate({ params: articleNoteParams, body: noteEdit }),
    handle(async (req, res) => {
      const { articleId, sceneKey, noteId } = req.params as z.infer<typeof articleNoteParams>;
      const { lineId, ...body } = req.body as z.infer<typeof noteEdit>;
      const scene = await loadScene(articleId, sceneKey);
      const { lines, notes } = plain(scene);
      const exists = notes.some((n) => n.id === noteId);
      if (noteId !== 'new' && !exists) throw AppError.notFound('Note not found');
      const id = noteId === 'new' ? nextNoteId(notes) : noteId;
      const target = lines.find((l) => l.id === lineId);
      if (target?.noteId && target.noteId !== id) {
        throw new AppError('ENGLISH_HUB_LINE_HAS_NOTE', 409, 'That line already has a note; edit that one instead');
      }
      const saved = { id, ...body, analysis: body.analysis || null, related: body.related ?? [] };
      scene.lines = attachNote(lines, id, lineId);
      scene.notes = exists ? notes.map((n) => (n.id === id ? saved : n)) : [...notes, saved];
      scene.markModified('lines');
      scene.markModified('notes');
      await scene.save();
      await refreshSummary(articleId);
      res.status(exists ? 200 : 201).json({ scene: sceneView(scene), noteId: id });
    }),
  );

  router.delete(
    `${base}/scenes/:sceneKey/notes/:noteId`,
    ...admin,
    validate({ params: articleNoteParams }),
    handle(async (req, res) => {
      const { articleId, sceneKey, noteId } = req.params as z.infer<typeof articleNoteParams>;
      const scene = await loadScene(articleId, sceneKey);
      const { lines, notes } = plain(scene);
      if (!notes.some((n) => n.id === noteId)) throw AppError.notFound('Note not found');
      scene.notes = notes.filter((n) => n.id !== noteId);
      scene.lines = lines.map((l) => (l.noteId === noteId ? { ...l, noteId: null } : l));
      scene.markModified('lines');
      scene.markModified('notes');
      await scene.save();
      await refreshSummary(articleId);
      res.status(204).send();
    }),
  );
}
