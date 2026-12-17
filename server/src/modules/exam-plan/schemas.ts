import { z } from 'zod';

/** A learner sits a handful of exam seasons, not dozens. */
export const MAX_PLANS = 12;
export const MAX_EXAMS = 60;
/** The longest season, GCSE to A Level, is under two months; half a year leaves room for resits. */
export const MAX_PLAN_DAYS = 182;

const DAY_MS = 86_400_000;

function realDate(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Whole days, both ends counted. Dates are calendar days, so the sum is done in UTC. */
export function planDays(startDate: string, endDate: string): number {
  return Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / DAY_MS) + 1;
}

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'A date is YYYY-MM-DD')
  .refine(realDate, 'That date does not exist');

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'A time is HH:MM');

/** The Resource Hub's key stages. Kept on the plan so every device offers the same subjects. */
const keyStageSchema = z.enum(['KS1', 'KS2', 'KS3', 'KS4', 'KS5']);

export const keyStageBodySchema = z.object({ keyStage: keyStageSchema });

export const planBodySchema = z
  .object({
    name: z.string().trim().min(1, 'Give your plan a name').max(60),
    startDate: dateSchema,
    endDate: dateSchema,
    // Left as it is when an edit does not send one.
    keyStage: keyStageSchema.optional(),
  })
  .refine((body) => body.endDate >= body.startDate, {
    message: 'The last exam cannot be before the first',
    path: ['endDate'],
  })
  .refine((body) => planDays(body.startDate, body.endDate) <= MAX_PLAN_DAYS, {
    message: 'A plan can cover up to 26 weeks',
    path: ['endDate'],
  });

export const examBodySchema = z
  .object({
    subject: z.string().trim().min(1, 'Choose a subject').max(80),
    paper: z.string().trim().max(120).default(''),
    // What it covers, by name, from the Resource Hub. Both are optional.
    unitName: z.string().trim().max(200).default(''),
    topic: z.string().trim().max(200).default(''),
    date: dateSchema,
    startTime: timeSchema,
    durationMinutes: z.coerce.number().int().min(10).max(360),
  })
  .refine(
    (body) => {
      const [hours = 0, minutes = 0] = body.startTime.split(':').map(Number);
      return hours * 60 + minutes + body.durationMinutes <= 24 * 60;
    },
    { message: 'An exam has to finish the same day', path: ['durationMinutes'] },
  );

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'not an id');

export const planParamsSchema = z.object({ id: objectId });
export const examParamsSchema = z.object({ id: objectId, examId: objectId });

export type PlanBody = z.infer<typeof planBodySchema>;
export type ExamBody = z.infer<typeof examBodySchema>;
