/**
 * Worksheets and papers kept in Google Docs / Drive, served as a PDF from our own address (#1045).
 *
 *   GET /api/files/google?kind=document&id=…            the PDF, inline (print it from the viewer)
 *   GET /api/files/google?kind=document&id=…&download=1 the same, as a download
 *
 * Linking to the document itself sent customers to Google's editor, which offers "Request edit
 * access" and shows the owner's Drive email. Here the browser only ever talks to us, and gets a
 * PDF it can print or save — nothing it can ask to edit.
 *
 * Not an open proxy: only a document our own content links to (a topic's worksheets, a resource,
 * a past paper, a study pack) is fetched, and only from Google's export endpoints.
 */

import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import PastPaper from '../../legacy/models/PastPaper.js';
import Resource from '../../legacy/models/Resource.js';
import StudyPack from '../../legacy/models/StudyPack.js';
import Topic from '../../legacy/models/Topic.js';
import type { ServerModule } from '../types.js';

const FEATURE = 'file-proxy';

/** Google's own id alphabet; long enough that it cannot match by accident. */
const ID = /^[A-Za-z0-9_-]{20,128}$/;

export const googleQuery = z.object({
  kind: z.enum(['document', 'spreadsheets', 'presentation', 'file']),
  id: z.string().regex(ID, 'not a Google document id'),
  download: z.enum(['0', '1']).optional(),
  name: z.string().trim().max(120).optional(),
});

/** Where Google exports each kind as a PDF (a Drive file comes as it was uploaded). */
export function exportUrl(kind: z.infer<typeof googleQuery>['kind'], id: string): string {
  if (kind === 'file') return `https://drive.google.com/uc?export=download&id=${id}`;
  return `https://docs.google.com/${kind}/d/${id}/export?format=pdf`;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Is this document one our own content links to? */
export async function linkedByUs(id: string): Promise<boolean> {
  const has = new RegExp(escapeRegex(id));
  const found = await Promise.all([
    Topic.exists({ 'resources.worksheets.url': has }),
    Resource.exists({ url: has }),
    PastPaper.exists({ $or: [{ examPaperUrl: has }, { markSchemeUrl: has }, { url: has }] }),
    StudyPack.exists({ 'links.url': has }),
  ]);
  return found.some(Boolean);
}

/** A file name a browser will accept: letters, digits, spaces, dashes. */
function fileName(name: string | undefined, kind: string): string {
  const clean = (name || '').replace(/[^\w\s.-]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 100);
  return clean || (kind === 'file' ? 'resource' : 'worksheet');
}

/** What the preview frame shows when the file is not a PDF it can display (#1047). */
function notPreviewable(downloadHref: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Preview not available</title>
<style>body{margin:0;display:grid;min-height:100vh;place-items:center;font-family:system-ui,sans-serif;background:#f8fafc;color:#334155}
main{max-width:26rem;padding:2rem;text-align:center}h1{font-size:1.1rem;margin:0 0 .5rem}p{margin:0 0 1.25rem;font-size:.95rem}
a{display:inline-block;padding:.65rem 1.4rem;border-radius:999px;background:#2563eb;color:#fff;font-weight:700;text-decoration:none}</style></head>
<body><main><h1>This worksheet can't be previewed here</h1><p>Download it to open and print it.</p><a href="${downloadHref}" download>Download</a></main></body></html>`;
}

/** A PDF starts with `%PDF`, whatever label Google put on it. */
function isPdf(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

export const fileProxyModule: ServerModule = {
  key: FEATURE,
  feature: FEATURE,
  mount(app) {
    const router = Router();

    router.get(
      '/files/google',
      requireFeature(FEATURE),
      validate({ query: googleQuery }),
      handle(async (req, res) => {
        const { kind, id, download, name } = req.query as unknown as z.infer<typeof googleQuery>;
        if (!(await linkedByUs(id))) throw AppError.notFound('File not found');

        const upstream = await fetch(exportUrl(kind, id), { redirect: 'follow' }).catch(() => null);
        const type = upstream?.headers.get('content-type') || '';
        // A document that is not shared returns Google's sign-in page as HTML, not the file.
        if (!upstream || !upstream.ok || !upstream.body || type.startsWith('text/html')) {
          throw new AppError('FILE_UNAVAILABLE', 404, 'This file is not available to download right now');
        }

        // Decide by the file's first bytes, not Google's label: Drive often sends a PDF as
        // `application/octet-stream`, and a Word file uploaded to Drive is not a PDF at all (#1047).
        const reader = upstream.body.getReader();
        const first = await reader.read();
        const head = first.value ?? new Uint8Array();
        const pdf = isPdf(head);
        const wantsDownload = download === '1';

        res.setHeader('Cache-Control', 'private, max-age=300');
        res.setHeader('X-Content-Type-Options', 'nosniff');

        // The preview frame asks without `download`: it must never be handed an attachment, or
        // opening the Practice tab downloads the file every time.
        if (!pdf && !wantsDownload) {
          await reader.cancel().catch(() => undefined);
          const params = new URLSearchParams({ kind, id, download: '1', ...(name ? { name } : {}) });
          res.status(200).type('html').send(notPreviewable(`/api/files/google?${params.toString()}`));
          return;
        }

        const base = fileName(name, kind);
        const extension = pdf ? '.pdf' : '';
        res.setHeader('Content-Type', pdf ? 'application/pdf' : type || 'application/octet-stream');
        res.setHeader(
          'Content-Disposition',
          `${wantsDownload ? 'attachment' : 'inline'}; filename="${base.endsWith(extension) ? base : `${base}${extension}`}"`,
        );
        const length = upstream.headers.get('content-length');
        if (length) res.setHeader('Content-Length', length);
        if (head.length) res.write(Buffer.from(head));
        for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
          if (!res.write(Buffer.from(chunk.value))) await new Promise((resolve) => res.once('drain', resolve));
        }
        res.end();
      }),
    );

    app.use('/api', router);
  },
};
