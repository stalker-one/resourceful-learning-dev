/** Zod schemas for English Hub quizzes (#928): the engine's output (#927) and the admin bodies. */

import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max);

export const quizTag = z.enum(['Recall', 'Understanding', 'Analysis', 'Context']);

export const question = z.object({
  id: z.string().min(1).max(20),
  tag: quizTag,
  prompt: text(600).min(1),
  options: z
    .array(z.object({ id: z.string().min(1).max(4), label: text(400).min(1) }))
    .min(2)
    .max(6),
  answerId: z.string().min(1).max(4),
  explanation: text(1200),
  takeaway: text(400).nullish(),
  sceneKey: z.string().max(40).nullish(),
});

export const engineQuiz = z.object({
  key: z.string().min(1).max(40),
  kind: z.enum(['check', 'final']),
  title: text(160),
  questions: z.array(question).min(1).max(30),
});

/** The engine's `QuizSet` (#927). */
export const quizSet = z.object({
  quizzes: z.array(engineQuiz),
  warnings: z.array(z.string()).default([]),
});

export const attemptBody = z.object({
  answers: z
    .array(z.object({ questionId: z.string().min(1).max(20), optionId: z.string().min(1).max(4) }))
    // An uploaded Final Challenge keeps every question in its document (#1231).
    .max(500),
});

export const generateBody = z.object({ includeFinal: z.boolean().default(true) });

export const quizEdit = z
  .object({
    published: z.boolean().optional(),
    title: text(160).min(1).optional(),
    /** Every question id, in the new order. */
    order: z.array(z.string().min(1).max(20)).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'nothing to change');

export const questionEdit = question
  .omit({ id: true, sceneKey: true })
  .refine((q) => q.options.some((o) => o.id === q.answerId), 'answerId must be one of the options')
  .refine((q) => new Set(q.options.map((o) => o.label.toLowerCase())).size === q.options.length, 'options must differ');

export const slugQuizParams = z.object({
  slug: z.string().trim().min(1).max(140),
  quizKey: z.string().trim().min(1).max(40),
});
export const slugActParams = z.object({
  slug: z.string().trim().min(1).max(140),
  actKey: z.string().trim().min(1).max(40),
});
export const slugParams = z.object({ slug: z.string().trim().min(1).max(140) });
export const articleParams = z.object({ articleId: z.string().regex(/^[a-f0-9]{24}$/i, 'not an id') });
export const articleQuizParams = articleParams.extend({ quizKey: z.string().trim().min(1).max(40) });
export const articleQuestionParams = articleQuizParams.extend({ questionId: z.string().min(1).max(20) });
