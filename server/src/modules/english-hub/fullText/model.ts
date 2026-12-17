/**
 * English Hub full text (#925): what the engine import (#924) produces, stored for learners.
 *
 * Three collections rather than one document per article:
 *
 * - `EnglishHubFullText` — one per article: the contents (parts → scene summaries, in reading
 *   order), draft / published, and the state of the last import. Small, read on every page.
 * - `EnglishHubScene` — one per scene: lines, notes, recap. A learner reads one scene at a time and
 *   an admin edits one at a time, so a scene is the unit that is loaded and saved.
 * - `EnglishHubReadProgress` — one per learner per article: the scenes they have read.
 *
 * A text is only ever served to learners once an admin publishes it: the import is a draft
 * written by a model, and nothing it wrote reaches a child without review.
 */

import mongoose, { Schema, type HydratedDocument, type Types } from 'mongoose';

export type FullTextStatus = 'draft' | 'published';
export type ImportStatus = 'idle' | 'running' | 'succeeded' | 'failed';
export type LineKind = 'speech' | 'direction' | 'paragraph';
export type RelatedKind = 'theme' | 'context' | 'quotation' | 'character';

export type SceneSummaryAttrs = { key: string; label: string; title: string };
export type PartAttrs = { key: string; label: string; scenes: SceneSummaryAttrs[] };

export type FullTextAttrs = {
  articleId: Types.ObjectId;
  kind: 'play' | 'novel';
  status: FullTextStatus;
  parts: PartAttrs[];
  stats: { parts: number; scenes: number; lines: number; notes: number };
  warnings: string[];
  importStatus: ImportStatus;
  importJobId: string;
  /** The job whose draft is stored, so polling a finished job twice saves it once. */
  importedJobId: string;
  importPercent: number;
  importStage: string;
  importError: string;
  importSource: string;
  publishedAt: Date | null;
};

export type LineAttrs = {
  id: string;
  kind: LineKind;
  speaker?: string | null;
  text: string;
  noteId?: string | null;
};

export type RelatedAttrs = { kind: RelatedKind; label: string; sectionKey: string };

export type NoteAttrs = {
  id: string;
  quote: string;
  meaning: string;
  simpleEnglish: string;
  whyItMatters: string;
  analysis?: string | null;
  related: RelatedAttrs[];
};

export type RecapAttrs = {
  whatHappened: string;
  whyItMatters: string;
  quote: string;
  checkHref?: string | null;
};

export type SceneAttrs = {
  articleId: Types.ObjectId;
  key: string;
  /** Position across the whole text, 0-based: what prev / next and "n of total" are worked from. */
  order: number;
  partKey: string;
  label: string;
  title: string;
  location: string;
  lines: LineAttrs[];
  notes: NoteAttrs[];
  recap: RecapAttrs | null;
};

export type ReadProgressAttrs = {
  userId: string;
  articleId: Types.ObjectId;
  readSceneKeys: string[];
};

const SceneSummarySchema = new Schema<SceneSummaryAttrs>(
  { key: { type: String, required: true }, label: { type: String, default: '' }, title: { type: String, default: '' } },
  { _id: false },
);

const PartSchema = new Schema<PartAttrs>(
  {
    key: { type: String, required: true },
    label: { type: String, default: '' },
    scenes: { type: [SceneSummarySchema], default: [] },
  },
  { _id: false },
);

const FullTextSchema = new Schema<FullTextAttrs>(
  {
    articleId: { type: Schema.Types.ObjectId, ref: 'EnglishHubArticle', required: true, unique: true },
    kind: { type: String, enum: ['play', 'novel'], default: 'play' },
    status: { type: String, enum: ['draft', 'published'], default: 'draft' },
    parts: { type: [PartSchema], default: [] },
    stats: {
      parts: { type: Number, default: 0 },
      scenes: { type: Number, default: 0 },
      lines: { type: Number, default: 0 },
      notes: { type: Number, default: 0 },
    },
    warnings: { type: [String], default: [] },
    importStatus: { type: String, enum: ['idle', 'running', 'succeeded', 'failed'], default: 'idle' },
    importJobId: { type: String, default: '' },
    importedJobId: { type: String, default: '' },
    importPercent: { type: Number, default: 0 },
    importStage: { type: String, default: '' },
    importError: { type: String, default: '' },
    importSource: { type: String, default: '' },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

const LineSchema = new Schema<LineAttrs>(
  {
    id: { type: String, required: true },
    kind: { type: String, enum: ['speech', 'direction', 'paragraph'], required: true },
    speaker: { type: String, default: null },
    text: { type: String, required: true },
    noteId: { type: String, default: null },
  },
  { _id: false },
);

const RelatedSchema = new Schema<RelatedAttrs>(
  {
    kind: { type: String, enum: ['theme', 'context', 'quotation', 'character'], required: true },
    label: { type: String, required: true },
    sectionKey: { type: String, required: true },
  },
  { _id: false },
);

const NoteSchema = new Schema<NoteAttrs>(
  {
    id: { type: String, required: true },
    quote: { type: String, default: '' },
    meaning: { type: String, default: '' },
    simpleEnglish: { type: String, default: '' },
    whyItMatters: { type: String, default: '' },
    analysis: { type: String, default: null },
    related: { type: [RelatedSchema], default: [] },
  },
  { _id: false },
);

const RecapSchema = new Schema<RecapAttrs>(
  {
    whatHappened: { type: String, default: '' },
    whyItMatters: { type: String, default: '' },
    quote: { type: String, default: '' },
    checkHref: { type: String, default: null },
  },
  { _id: false },
);

const SceneSchema = new Schema<SceneAttrs>(
  {
    articleId: { type: Schema.Types.ObjectId, ref: 'EnglishHubArticle', required: true },
    key: { type: String, required: true },
    order: { type: Number, required: true },
    partKey: { type: String, required: true },
    label: { type: String, default: '' },
    title: { type: String, default: '' },
    location: { type: String, default: '' },
    lines: { type: [LineSchema], default: [] },
    notes: { type: [NoteSchema], default: [] },
    recap: { type: RecapSchema, default: null },
  },
  { timestamps: true },
);
SceneSchema.index({ articleId: 1, key: 1 }, { unique: true });
SceneSchema.index({ articleId: 1, order: 1 });

const ReadProgressSchema = new Schema<ReadProgressAttrs>(
  {
    userId: { type: String, required: true },
    articleId: { type: Schema.Types.ObjectId, ref: 'EnglishHubArticle', required: true },
    readSceneKeys: { type: [String], default: [] },
  },
  { timestamps: true },
);
ReadProgressSchema.index({ userId: 1, articleId: 1 }, { unique: true });

export const EnglishHubFullText =
  mongoose.models.EnglishHubFullText ||
  mongoose.model<FullTextAttrs>('EnglishHubFullText', FullTextSchema);
export const EnglishHubScene =
  mongoose.models.EnglishHubScene || mongoose.model<SceneAttrs>('EnglishHubScene', SceneSchema);
export const EnglishHubReadProgress =
  mongoose.models.EnglishHubReadProgress ||
  mongoose.model<ReadProgressAttrs>('EnglishHubReadProgress', ReadProgressSchema);

export type FullTextDoc = HydratedDocument<FullTextAttrs>;
export type SceneDoc = HydratedDocument<SceneAttrs>;
