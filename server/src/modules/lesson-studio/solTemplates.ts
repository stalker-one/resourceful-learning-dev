/**
 * Scheme of learning templates (#1267): a school's own Word SOL, filled week by week.
 *
 *   GET    /api/lesson-studio/sol-templates              the teacher's uploads
 *   POST   /api/lesson-studio/sol-templates              upload a .docx (multipart `file`, `name`)
 *   GET    /api/lesson-studio/sol-templates/:id/preview  what the file holds, in order
 *   GET    /api/lesson-studio/sol-templates/:id/file     the original file, as uploaded
 *   DELETE /api/lesson-studio/sol-templates/:id
 *
 * The engine finds the week table and matches its columns by their headings (no AI call). A file
 * without such a table is refused (422 `LESSON_STUDIO_TEMPLATE_UNREADABLE`). Schemes download
 * into these through `POST /schemes/:id/download` (schemes.ts).
 */

import type { Router } from 'express';
import multer from 'multer';
import { requireEngine, type EngineGateway } from '../../core/engineGateway/index.js';
import { AppError } from '../../core/errors/index.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { ENGINE_TOOL, handle, idParam, ownerOf, userOf } from './access.js';
import { sendFile } from './lessons.js';
import { StudioSolTemplate, type SolField, type SolTemplateDoc } from './solTemplateModel.js';
import { MAX_TEMPLATE_BYTES, bytesOf, kindOf } from './templates.js';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_TEMPLATE_BYTES, files: 1, fields: 4 } });

const uploadErrors = ((err: unknown, _req: Request, _res: Response, next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    next(
      err.code === 'LIMIT_FILE_SIZE'
        ? AppError.badRequest('TEMPLATE_TOO_LARGE', 'The file is too large (max 10 MB)')
        : AppError.badRequest('TEMPLATE_UPLOAD_FAILED', 'Upload one Word (.docx) file'),
    );
    return;
  }
  next(err);
}) as unknown as RequestHandler;

export type SolColumn = { index: number; header: string; field: SolField | null };

export type SolTemplateView = {
  id: string;
  name: string;
  filename: string;
  size: number;
  columns: SolColumn[];
  /** How many columns a download fills. */
  filled: number;
  createdAt: string;
};

export function toSolView(doc: SolTemplateDoc): SolTemplateView {
  const columns = (doc.columns ?? []).map((column) => ({
    index: column.index,
    header: column.header ?? '',
    field: (column.field ?? null) as SolField | null,
  }));
  return {
    id: doc._id.toString(),
    name: doc.name,
    filename: doc.filename ?? '',
    size: doc.size ?? 0,
    columns,
    filled: columns.filter((column) => column.field).length,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt ?? ''),
  };
}

/** One of the teacher's SOL templates, with its file when asked; anyone else's is 404. */
export async function findOwnSol(ownerId: string, id: string, withFile = false): Promise<SolTemplateDoc> {
  const query = StudioSolTemplate.findOne({ _id: id, ownerId });
  const doc = await (withFile ? query.select('+file') : query).lean<SolTemplateDoc | null>().catch(() => null);
  if (!doc) throw AppError.notFound('That scheme of learning template was not found');
  return doc;
}

export const solFileOf = (doc: SolTemplateDoc) => ({
  kind: 'docx' as const,
  filename: doc.filename || `${doc.name}.docx`,
  contentBase64: bytesOf(doc.file).toString('base64'),
});

export function solTemplateRoutes(router: Router, engine: EngineGateway | null): void {
  router.get(
    '/sol-templates',
    handle(async (_req, res) => {
      const docs = await StudioSolTemplate.find({ ownerId: ownerOf(res) }).sort({ createdAt: -1 }).lean<SolTemplateDoc[]>();
      res.json({ templates: docs.map(toSolView) });
    }),
  );

  router.post(
    '/sol-templates',
    upload.single('file') as unknown as RequestHandler,
    uploadErrors,
    handle(async (req, res) => {
      const file = (req as unknown as { file?: Express.Multer.File }).file;
      if (!file) throw AppError.badRequest('TEMPLATE_NO_FILE', 'Choose a Word (.docx) file to upload');
      if (kindOf(file) !== 'docx') throw AppError.badRequest('TEMPLATE_FILE_TYPE', 'A scheme of learning template must be a Word (.docx) file');
      const user = userOf(res);
      const filename = file.originalname.slice(0, 200);
      const found = await requireEngine(engine).post<{ tableIndex: number; headerRow: number; columns: SolColumn[]; tableCount: number }>(
        `${ENGINE_TOOL}/analyse-sol-template`,
        { body: { kind: 'docx', filename, contentBase64: file.buffer.toString('base64') }, user, timeoutMs: 60_000 },
      );
      const typed = String((req.body as { name?: unknown } | undefined)?.name ?? '').trim();
      const doc = await StudioSolTemplate.create({
        ownerId: user.userId,
        name: (typed || filename.replace(/\.docx$/i, '')).slice(0, 80) || 'My SOL template',
        filename,
        size: file.size,
        file: file.buffer,
        tableIndex: found.tableIndex,
        headerRow: found.headerRow,
        tableCount: found.tableCount,
        columns: found.columns.slice(0, 60),
      });
      res.status(201).json(toSolView(doc.toObject() as SolTemplateDoc));
    }),
  );

  router.get(
    '/sol-templates/:id/preview',
    handle(async (req, res) => {
      const doc = await findOwnSol(ownerOf(res), idParam(req, 'id', 'That template'), true);
      const outline = await requireEngine(engine).post<unknown>(`${ENGINE_TOOL}/preview-template`, { body: solFileOf(doc), user: userOf(res) });
      res.json(outline);
    }),
  );

  router.get(
    '/sol-templates/:id/file',
    handle(async (req, res) => {
      const doc = await findOwnSol(ownerOf(res), idParam(req, 'id', 'That template'), true);
      sendFile(res, { filename: doc.filename || `${doc.name}.docx`, mime: DOCX_MIME, contentBase64: bytesOf(doc.file).toString('base64') });
    }),
  );

  router.delete(
    '/sol-templates/:id',
    handle(async (req, res) => {
      const ownerId = ownerOf(res);
      const doc = await findOwnSol(ownerId, idParam(req, 'id', 'That template'));
      await StudioSolTemplate.deleteOne({ _id: doc._id, ownerId });
      res.status(204).end();
    }),
  );
}
