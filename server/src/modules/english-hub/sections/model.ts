/**
 * English Hub section content (#961): each study page's content for an article, imported from its
 * own document by the engine and reviewed by an admin. `data` is the page's content in the shape
 * the client renders (the same shape as its bundled Macbeth content); learners see it only once
 * it is published.
 */

import mongoose, { Schema, type HydratedDocument, type Types } from 'mongoose';

export const SECTION_KEYS = [
  // The Overview's AI draft (#989): published by writing it into the Overview's own fields.
  'overview',
  'act-by-act',
  'characters',
  'themes',
  'context',
  'quotations',
  'essay-plans',
  'extract-walkthrough',
  'final-quiz',
] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export type SectionContentAttrs = {
  articleId: Types.ObjectId;
  sectionKey: SectionKey;
  status: 'draft' | 'published';
  data: Record<string, unknown> | null;
  /** What learners see (#1186): set on publish, so a new draft does not take the page down. */
  liveData: Record<string, unknown> | null;
  warnings: string[];
  importStatus: 'idle' | 'running' | 'succeeded' | 'failed';
  importJobId: string;
  savedJobId: string;
  importPercent: number;
  importStage: string;
  importError: string;
  importSource: string;
  publishedAt: Date | null;
};

const SectionContentSchema = new Schema<SectionContentAttrs>(
  {
    articleId: { type: Schema.Types.ObjectId, ref: 'EnglishHubArticle', required: true },
    sectionKey: { type: String, enum: SECTION_KEYS, required: true },
    status: { type: String, enum: ['draft', 'published'], default: 'draft' },
    data: { type: Schema.Types.Mixed, default: null },
    liveData: { type: Schema.Types.Mixed, default: null },
    warnings: { type: [String], default: [] },
    importStatus: { type: String, enum: ['idle', 'running', 'succeeded', 'failed'], default: 'idle' },
    importJobId: { type: String, default: '' },
    savedJobId: { type: String, default: '' },
    importPercent: { type: Number, default: 0 },
    importStage: { type: String, default: '' },
    importError: { type: String, default: '' },
    importSource: { type: String, default: '' },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true, minimize: false },
);
SectionContentSchema.index({ articleId: 1, sectionKey: 1 }, { unique: true });

export const EnglishHubSectionContent =
  mongoose.models.EnglishHubSectionContent ||
  mongoose.model<SectionContentAttrs>('EnglishHubSectionContent', SectionContentSchema);

export type SectionContentDoc = HydratedDocument<SectionContentAttrs>;
