/**
 * English Hub full text (#925): storing an import, serving it scene by scene, reading progress.
 *
 * The import itself runs in the engine (#924) as a job. Starting one records the job id on the
 * article's text; the admin's page polls, and the first poll that sees the job finished stores the
 * draft — once, however many times it is polled. A stored import is always a **draft**: a text a
 * learner could read becomes unreadable again until an admin publishes the new one.
 */

import type { Types } from 'mongoose';
import type { EngineGateway, EngineUserContext } from '../../../core/engineGateway/index.js';
import { AppError } from '../../../core/errors/index.js';
import {
  EnglishHubFullText,
  EnglishHubReadProgress,
  EnglishHubScene,
  type FullTextDoc,
  type LineAttrs,
  type NoteAttrs,
  type SceneAttrs,
  type SceneDoc,
} from './model.js';
import { importDraft, type ImportDraft } from './schemas.js';

export const IMPORT_PATH = '/tools/english-hub/import';
export const PARSE_PATH = '/tools/english-hub/parse';

export const notFound = () =>
  new AppError('ENGLISH_HUB_FULL_TEXT_NOT_FOUND', 404, 'This text is not available yet');

// —— views ——

export function contentsOf(text: FullTextDoc) {
  return text.parts.map((part) => ({
    key: part.key,
    label: part.label,
    scenes: part.scenes.map((s) => ({ key: s.key, label: s.label, title: s.title })),
  }));
}

export function sceneView(scene: SceneAttrs) {
  return {
    key: scene.key,
    label: scene.label,
    title: scene.title,
    location: scene.location ?? '',
    lines: scene.lines.map((line) => ({
      id: line.id,
      kind: line.kind,
      ...(line.speaker ? { speaker: line.speaker } : {}),
      text: line.text,
      ...(line.noteId ? { noteId: line.noteId } : {}),
    })),
    notes: scene.notes.map((n) => ({
      id: n.id,
      quote: n.quote,
      meaning: n.meaning,
      simpleEnglish: n.simpleEnglish,
      whyItMatters: n.whyItMatters,
      ...(n.analysis ? { analysis: n.analysis } : {}),
      related: n.related.map((r) => ({ kind: r.kind, label: r.label, sectionKey: r.sectionKey })),
    })),
    recap: scene.recap
      ? {
          whatHappened: scene.recap.whatHappened,
          whyItMatters: scene.recap.whyItMatters,
          quote: scene.recap.quote,
          checkHref: scene.recap.checkHref ?? null,
        }
      : null,
  };
}

/** Where a scene sits: neighbours by reading order, 1-based index, total. */
export async function position(articleId: Types.ObjectId | string, order: number) {
  const [prev, next, total] = await Promise.all([
    EnglishHubScene.findOne({ articleId, order: { $lt: order } }).sort({ order: -1 }).select('key').lean(),
    EnglishHubScene.findOne({ articleId, order: { $gt: order } }).sort({ order: 1 }).select('key').lean(),
    EnglishHubScene.countDocuments({ articleId }),
  ]);
  return {
    prevSceneKey: (prev as { key?: string } | null)?.key ?? null,
    nextSceneKey: (next as { key?: string } | null)?.key ?? null,
    index: order + 1,
    total,
  };
}

export function adminView(text: FullTextDoc) {
  return {
    status: text.status,
    kind: text.kind,
    parts: contentsOf(text),
    stats: text.stats,
    warnings: text.warnings,
    publishedAt: text.publishedAt,
    import: {
      status: text.importStatus,
      jobId: text.importJobId || null,
      percent: text.importPercent,
      stage: text.importStage,
      error: text.importError || null,
      source: text.importSource || null,
    },
  };
}

// —— storing a draft ——

/** Replace the article's text with this draft. Learners lose access until it is published. */
export async function saveDraft(articleId: Types.ObjectId | string, draft: ImportDraft, jobId: string) {
  const scenes = draft.parts.flatMap((part) => part.scenes.map((scene) => ({ part, scene })));
  await EnglishHubScene.deleteMany({ articleId });
  await EnglishHubScene.insertMany(
    scenes.map(({ part, scene }, order) => ({
      articleId,
      key: scene.key,
      order,
      partKey: part.key,
      label: scene.label,
      title: scene.title,
      location: scene.location ?? '',
      lines: scene.lines,
      notes: scene.notes,
      recap: scene.recap ?? null,
    })),
  );
  await EnglishHubFullText.updateOne(
    { articleId },
    {
      $set: {
        kind: draft.kind,
        status: 'draft',
        publishedAt: null,
        parts: draft.parts.map((part) => ({
          key: part.key,
          label: part.label,
          scenes: part.scenes.map((s) => ({ key: s.key, label: s.label, title: s.title })),
        })),
        stats: {
          parts: draft.parts.length,
          scenes: scenes.length,
          lines: scenes.reduce((n, { scene }) => n + scene.lines.length, 0),
          notes: scenes.reduce((n, { scene }) => n + scene.notes.length, 0),
        },
        warnings: draft.warnings,
        importStatus: 'succeeded',
        importedJobId: jobId,
        importPercent: 100,
        importStage: 'done',
        importError: '',
      },
    },
    { upsert: true },
  );
}

/** Keep the contents' scene titles and the note count in step after an edit. */
export async function refreshSummary(articleId: Types.ObjectId | string) {
  const scenes = (await EnglishHubScene.find({ articleId })
    .sort({ order: 1 })
    .select('key partKey label title lines notes')
    .lean()) as Pick<SceneAttrs, 'key' | 'partKey' | 'label' | 'title' | 'lines' | 'notes'>[];
  const text = (await EnglishHubFullText.findOne({ articleId }).exec()) as FullTextDoc | null;
  if (!text) return;
  const titles = new Map(scenes.map((s) => [s.key, s.title]));
  text.parts = text.parts.map((part) => ({
    key: part.key,
    label: part.label,
    scenes: part.scenes.map((s) => ({ key: s.key, label: s.label, title: titles.get(s.key) ?? s.title })),
  }));
  text.stats = {
    parts: text.parts.length,
    scenes: scenes.length,
    lines: scenes.reduce((n, s) => n + s.lines.length, 0),
    notes: scenes.reduce((n, s) => n + s.notes.length, 0),
  };
  await text.save();
}

// —— the engine import ——

export type ImportSource = { kind: 'play' | 'novel'; withNotes: boolean } & (
  | { text: string; file?: undefined }
  | { text?: undefined; file: { originalname: string; buffer: Buffer } }
);

export function adminContext(adminId: string): EngineUserContext {
  return { userId: adminId, role: 'platform_admin', schoolId: 'platform' };
}

export function engineBody(articleTitle: string, source: ImportSource) {
  return {
    articleTitle,
    kind: source.kind,
    withNotes: source.withNotes,
    ...(source.file
      ? { document: { filename: source.file.originalname, contentBase64: source.file.buffer.toString('base64') } }
      : { text: source.text }),
  };
}

export async function startImport(
  engine: EngineGateway,
  article: { _id: Types.ObjectId; title: string },
  source: ImportSource,
  user: EngineUserContext,
) {
  const accepted = await engine.post<{ jobId: string }>(IMPORT_PATH, {
    body: engineBody(article.title, source),
    user,
  });
  if (!accepted?.jobId) {
    throw new AppError('ENGLISH_HUB_IMPORT_FAILED', 502, 'The import could not be started');
  }
  await EnglishHubFullText.updateOne(
    { articleId: article._id },
    {
      $set: {
        importStatus: 'running',
        importJobId: accepted.jobId,
        importPercent: 0,
        importStage: 'queued',
        importError: '',
        importSource: source.file?.originalname ?? 'text',
      },
      $setOnInsert: { kind: source.kind, status: 'draft' },
    },
    { upsert: true },
  );
  return accepted.jobId;
}

type EngineJob = {
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
  stage?: string | null;
  percent?: number | null;
  result?: { output?: unknown } | null;
  error?: { message?: string } | null;
};

/**
 * Bring the stored import state up to date with the engine's job, saving the draft the first
 * time the job is seen finished. Returns the text as the admin sees it.
 */
export async function pollImport(engine: EngineGateway, text: FullTextDoc, user: EngineUserContext) {
  if (text.importStatus !== 'running' || !text.importJobId) return text;
  const jobId = text.importJobId;
  const job = await engine.get<EngineJob>(`/jobs/${encodeURIComponent(jobId)}`, { user });

  if (job.status === 'succeeded') {
    const parsed = importDraft.safeParse(job.result?.output);
    if (!parsed.success) {
      text.importStatus = 'failed';
      text.importError = 'The import came back in a shape the hub cannot store';
      await text.save();
      return text;
    }
    if (text.importedJobId !== jobId) await saveDraft(text.articleId, parsed.data, jobId);
    return (await EnglishHubFullText.findById(text._id).exec()) as FullTextDoc;
  }
  if (job.status === 'failed' || job.status === 'cancelled') {
    text.importStatus = 'failed';
    text.importError = job.error?.message || (job.status === 'cancelled' ? 'The import was cancelled' : 'The import failed');
    await text.save();
    return text;
  }
  text.importPercent = Number(job.percent ?? 0);
  text.importStage = String(job.stage ?? job.status);
  await text.save();
  return text;
}

// —— learner progress ——

export async function readSceneKeys(userId: string, articleId: Types.ObjectId | string) {
  const row = (await EnglishHubReadProgress.findOne({ userId, articleId }).lean()) as {
    readSceneKeys?: string[];
  } | null;
  return row?.readSceneKeys ?? [];
}

export async function markRead(userId: string, articleId: Types.ObjectId | string, sceneKey: string) {
  const row = (await EnglishHubReadProgress.findOneAndUpdate(
    { userId, articleId },
    { $addToSet: { readSceneKeys: sceneKey }, $setOnInsert: { userId, articleId } },
    { upsert: true, new: true },
  ).lean()) as { readSceneKeys?: string[] } | null;
  return row?.readSceneKeys ?? [sceneKey];
}

// —— admin edits ——

export async function loadScene(articleId: string, sceneKey: string): Promise<SceneDoc> {
  const scene = (await EnglishHubScene.findOne({ articleId, key: sceneKey }).exec()) as SceneDoc | null;
  if (!scene) throw AppError.notFound('Scene not found');
  return scene;
}

/** The next free note id in a scene (`n1`, `n2`, …). */
export function nextNoteId(notes: NoteAttrs[]): string {
  const used = new Set(notes.map((n) => n.id));
  let n = notes.length + 1;
  while (used.has(`n${n}`)) n += 1;
  return `n${n}`;
}

/** Put a note on `lineId`, moving it off any line it was on before. */
export function attachNote(lines: LineAttrs[], noteId: string, lineId: string): LineAttrs[] {
  if (!lines.some((l) => l.id === lineId)) {
    throw AppError.badRequest('ENGLISH_HUB_UNKNOWN_LINE', 'That line is not in this scene');
  }
  return lines.map((l) => {
    if (l.id === lineId) return { ...l, noteId };
    if (l.noteId === noteId) return { ...l, noteId: null };
    return l;
  });
}
