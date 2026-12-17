/**
 * Zod schemas for the English Hub full text (#925). The learner shapes are the #923 contract the
 * client renders (`client/src/features/english-hub/types.ts`); the import shape is what the
 * engine's `english-hub` tool returns (#924), checked again here before anything is stored.
 */

import { z } from 'zod';

/** English Hub section keys a note may link to (the seeded learner nav). */
export const SECTION_KEYS = [
  'overview',
  'full-text',
  'act-by-act',
  'characters',
  'themes',
  'context',
  'quotations',
  'essay-plans',
  'extract-walkthrough',
] as const;

const text = (max: number) => z.string().trim().max(max);

export const lineKind = z.enum(['speech', 'direction', 'paragraph']);
export const relatedKind = z.enum(['theme', 'context', 'quotation', 'character']);

export const related = z.object({
  kind: relatedKind,
  label: text(120).min(1),
  sectionKey: z.enum(SECTION_KEYS),
});

export const line = z.object({
  id: z.string().min(1).max(20),
  kind: lineKind,
  speaker: text(80).nullish(),
  text: z.string().max(4000),
  noteId: z.string().max(20).nullish(),
});

export const note = z.object({
  id: z.string().min(1).max(20),
  quote: text(1000),
  meaning: text(2000),
  simpleEnglish: text(2000),
  whyItMatters: text(2000),
  analysis: text(3000).nullish(),
  related: z.array(related).max(6).default([]),
});

export const recap = z.object({
  whatHappened: text(3000),
  whyItMatters: text(2000),
  quote: text(1000),
  checkHref: z.string().max(300).nullish(),
});

export const scene = z.object({
  key: z.string().min(1).max(40),
  label: text(80),
  title: text(120),
  location: text(300).default(''),
  lines: z.array(line).min(1).max(5000),
  notes: z.array(note).max(200).default([]),
  recap: recap.nullable().default(null),
});

export const part = z.object({
  key: z.string().min(1).max(40),
  label: text(80),
  scenes: z.array(scene).min(1).max(200),
});

/** The engine's draft (`FullTextImport`, #924). Unknown fields are ignored. */
export const importDraft = z.object({
  articleTitle: z.string(),
  kind: z.enum(['play', 'novel']),
  status: z.literal('draft'),
  parts: z.array(part).min(1).max(100),
  stats: z.object({
    parts: z.number().int(),
    scenes: z.number().int(),
    lines: z.number().int(),
    notes: z.number().int(),
  }),
  warnings: z.array(z.string()).default([]),
});

export type ImportDraft = z.infer<typeof importDraft>;
export type SceneInput = z.infer<typeof scene>;

// —— admin bodies ——

/** Multipart fields alongside the optional `file`. */
export const importFields = z.object({
  kind: z.enum(['play', 'novel']).default('play'),
  text: z.string().max(3_000_000).optional(),
  withNotes: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => (v === undefined ? true : v === true || v === 'true' || v === '1')),
});

export const publishBody = z.object({ published: z.boolean() });

export const sceneEdit = z
  .object({
    title: text(120).min(1).optional(),
    location: text(300).optional(),
    recap: recap.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'nothing to change');

export const lineEdit = z
  .object({
    text: z.string().trim().min(1).max(4000).optional(),
    speaker: text(80).nullable().optional(),
    kind: lineKind.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'nothing to change');

/** A note as the admin saves it: which line it belongs to, and its text. */
export const noteEdit = note.omit({ id: true }).extend({ lineId: z.string().min(1).max(20) });

export const progressBody = z.object({ sceneKey: z.string().trim().min(1).max(40) });

export const slugParams = z.object({ slug: z.string().trim().min(1).max(140) });
export const slugSceneParams = slugParams.extend({ sceneKey: z.string().trim().min(1).max(40) });
export const articleParams = z.object({ articleId: z.string().regex(/^[a-f0-9]{24}$/i, 'not an id') });
export const articleSceneParams = articleParams.extend({ sceneKey: z.string().trim().min(1).max(40) });
export const articleLineParams = articleSceneParams.extend({ lineId: z.string().min(1).max(20) });
export const articleNoteParams = articleSceneParams.extend({ noteId: z.string().min(1).max(20) });
