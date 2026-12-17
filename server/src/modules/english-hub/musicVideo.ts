/**
 * The Music Video page's uploaded file (#1001), mounted by the english-hub module. The page's
 * title, intro, link and which of link / file plays are saved with the article (PATCH); a video
 * file is too big for the shared 10 MB upload, so it has its own route here.
 *
 *   POST   /api/english-hub/articles/:id/music-video/file   upload (multipart `file`), plays it
 *   DELETE /api/english-hub/articles/:id/music-video/file   remove it, back to the link
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { adminAuth } from '../../legacy/middleware/adminAuth.js';
import { deleteLocalUpload, UPLOADS_ROOT } from '../../legacy/utils/localUpload.js';
import { EnglishHubArticle, toArticleClient, toMusicVideoClient } from './model.js';

const FEATURE = 'english-hub';
const FOLDER = 'english-hub';
/** The host's proxy accepts 100 MB uploads (`docs/infra/docker.md`). */
export const MUSIC_VIDEO_MAX_BYTES = 100 * 1024 * 1024;
/** What every browser plays. */
const VIDEO_TYPES: Record<string, string> = { 'video/mp4': '.mp4', 'video/webm': '.webm' };

const idParams = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, 'not a valid id') });
const admin: RequestHandler[] = [adminAuth as unknown as RequestHandler, requireFeature(FEATURE)];

const upload = multer({
  storage: multer.diskStorage({
    destination(_req, _file, done) {
      const dir = path.join(UPLOADS_ROOT, FOLDER);
      fs.mkdirSync(dir, { recursive: true });
      done(null, dir);
    },
    filename(_req, file, done) {
      done(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${VIDEO_TYPES[file.mimetype] ?? '.mp4'}`);
    },
  }),
  limits: { fileSize: MUSIC_VIDEO_MAX_BYTES, files: 1 },
  fileFilter(_req, file, done) {
    if (VIDEO_TYPES[file.mimetype]) done(null, true);
    else done(AppError.badRequest('ENGLISH_HUB_VIDEO_TYPE', 'Upload an MP4 or WebM video'));
  },
});

function uploadErrors(err: unknown, _req: Request, _res: Response, next: NextFunction) {
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    next(AppError.badRequest('ENGLISH_HUB_VIDEO_TOO_LARGE', 'The video is too large (max 100 MB)'));
    return;
  }
  next(err);
}

function clearFile(relativePath: string | undefined) {
  if (!relativePath) return;
  try {
    deleteLocalUpload(relativePath);
  } catch {
    /* already gone */
  }
}

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

export function mountMusicVideo(router: Router): void {
  const route = '/english-hub/articles/:id/music-video/file';

  router.post(
    route,
    ...admin,
    validate({ params: idParams }),
    upload.single('file') as unknown as RequestHandler,
    uploadErrors as unknown as RequestHandler,
    handle(async (req, res) => {
      const file = (req as unknown as { file?: Express.Multer.File }).file;
      if (!file) throw AppError.badRequest('ENGLISH_HUB_NO_VIDEO', 'Choose a video file to upload');
      const { id } = req.params as z.infer<typeof idParams>;
      const doc = await EnglishHubArticle.findById(id).exec();
      if (!doc) {
        clearFile(`${FOLDER}/${file.filename}`);
        throw AppError.notFound('Article not found');
      }
      const current = doc.musicVideo ?? {};
      clearFile(current.filePath);
      doc.musicVideo = {
        ...toMusicVideoClient(current),
        source: 'file',
        fileUrl: `/api/uploads/${FOLDER}/${file.filename}`,
        filePath: `${FOLDER}/${file.filename}`,
      };
      doc.markModified('musicVideo');
      await doc.save();
      res.status(201).json(toArticleClient(doc));
    }),
  );

  router.delete(
    route,
    ...admin,
    validate({ params: idParams }),
    handle(async (req, res) => {
      const { id } = req.params as z.infer<typeof idParams>;
      const doc = await EnglishHubArticle.findById(id).exec();
      if (!doc) throw AppError.notFound('Article not found');
      const current = doc.musicVideo ?? {};
      clearFile(current.filePath);
      doc.musicVideo = { ...toMusicVideoClient(current), source: 'link', fileUrl: '', filePath: '' };
      doc.markModified('musicVideo');
      await doc.save();
      res.json(toArticleClient(doc));
    }),
  );
}
