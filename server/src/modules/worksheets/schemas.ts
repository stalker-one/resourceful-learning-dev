/**
 * Request contracts for `/api/worksheets`, mirroring the engine's `WorksheetInput`
 * (`engine/app/tools/worksheet_builder/schemas.py`) so a body that passes here is accepted there.
 */

import { z } from 'zod';

/**
 * What the worksheet is about: a topic, or a whole unit (#1109).
 *
 * `topicId` was required, so a teacher who wanted a sheet on a unit had to pick one topic of it
 * and repeat the whole thing for each of the others. Either identifies the work, and neither is
 * refused here rather than at the engine, where the message would be a validation error about a
 * field the teacher never saw.
 */
export const curriculumRefSchema = z
  .object({
    keyStage: z.string().trim().min(2).max(8),
    yearGroup: z.string().trim().min(1).max(32),
    subjectId: z.coerce.number().int().positive(),
    unitId: z.coerce.number().int().positive().optional(),
    topicId: z.coerce.number().int().positive().optional(),
    skill: z.string().trim().max(200).optional(),
    examBoard: z.string().trim().max(32).optional(),
  })
  .refine((ref) => ref.topicId != null || ref.unitId != null, {
    message: 'Choose a topic or a unit',
    path: ['topicId'],
  });

export const includeSchema = z
  .object({
    workedExample: z.boolean().default(false),
    answerSheet: z.boolean().default(true),
    challenge: z.boolean().default(true),
    hints: z.boolean().default(false),
    // "How did you find this?" — the key stage decides by default; the learner can force it.
    selfAssessment: z.boolean().optional(),
  })
  .default({ workedExample: false, answerSheet: true, challenge: true, hints: false });

export const worksheetInputSchema = z.object({
  curriculum: curriculumRefSchema,
  purpose: z.enum(['practice', 'homework', 'revision', 'assessment']).default('practice'),
  lengthMinutes: z.coerce.number().int().min(5).max(120).default(20),
  difficulty: z.enum(['foundation', 'mixed', 'higher']).default('mixed'),
  questionMix: z.enum(['rl_recommended', 'mcq', 'short', 'exam_style', 'mixed']).default('rl_recommended'),
  include: includeSchema,
  style: z.enum(['printer_friendly', 'colourful']).default('printer_friendly'),
  notes: z.string().trim().max(200).default(''),
  weakAreas: z.boolean().default(false),
});

export type WorksheetInput = z.infer<typeof worksheetInputSchema>;

export const WORKSHEET_STATUSES = ['queued', 'running', 'ready', 'failed'] as const;
export type WorksheetStatus = (typeof WORKSHEET_STATUSES)[number];

export const listQuerySchema = z.object({
  /** `mine` (default) lists what the caller created; `assigned` what was assigned to them. */
  scope: z.enum(['mine', 'assigned']).default('mine'),
  status: z.enum(WORKSHEET_STATUSES).optional(),
  subjectId: z.coerce.number().int().positive().optional(),
  keyStage: z.string().trim().max(8).optional(),
  yearGroup: z.string().trim().max(32).optional(),
  /** Matches the title or the topic — a teacher remembers one or the other, rarely both (#191). */
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type ListQuery = z.infer<typeof listQuerySchema>;

export const idParamsSchema = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, 'not a worksheet id') });

/** Rename (#191). The questions are the engine's; the name on the list is the teacher's. */
export const renameBodySchema = z.object({ title: z.string().trim().min(1).max(120) }).strict();

export const htmlQuerySchema = z.object({
  answers: z
    .enum(['true', 'false', '1', '0'])
    .default('false')
    .transform((value) => value === 'true' || value === '1'),
  theme: z.enum(['printer_friendly', 'colourful']).optional(),
});

export const pdfQuerySchema = z.object({
  answers: z
    .enum(['true', 'false', '1', '0'])
    .default('false')
    .transform((value) => value === 'true' || value === '1'),
  theme: z.enum(['printer_friendly', 'colourful']).optional(),
  download: z
    .enum(['true', 'false', '1', '0'])
    .default('true')
    .transform((value) => value === 'true' || value === '1'),
});

export const assignBodySchema = z.object({
  studentIds: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).min(1).max(50),
  dueAt: z.coerce.date().optional(),
  message: z.string().trim().max(300).optional(),
});

export type AssignBody = z.infer<typeof assignBodySchema>;
