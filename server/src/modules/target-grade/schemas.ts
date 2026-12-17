import { z } from 'zod';
import { BOARDS, QUALIFICATIONS } from './boundaries.js';

const year = z.coerce.number().int().min(2000).max(2100);
const code = z.string().trim().min(1).max(12).regex(/^[A-Za-z0-9]+$/, 'A course code is letters and numbers');

export const searchQuerySchema = z.object({
  board: z.enum(BOARDS),
  qualification: z.enum(QUALIFICATIONS),
  year: year.optional(),
  q: z.string().max(80).optional().default(''),
});

export const specParamsSchema = z.object({
  board: z.enum(BOARDS),
  qualification: z.enum(QUALIFICATIONS),
  year,
  code: code.transform((value) => value.toUpperCase()),
});

/** A learner sits a dozen papers at most; AQA's longest list of options to choose from is 16. */
export const MAX_PAPERS = 24;

export const calculateBodySchema = z.object({
  board: z.enum(BOARDS),
  qualification: z.enum(QUALIFICATIONS),
  year,
  code: code.transform((value) => value.toUpperCase()),
  tier: z.enum(['F', 'H']).nullable(),
  option: z.string().trim().max(4).optional(),
  papers: z.array(z.string().max(24)).max(MAX_PAPERS).optional(),
  /** Raw marks on the papers already sat, by paper code. */
  marks: z.record(z.string().max(24), z.number().min(0).max(1000)).default({}),
});

export type CalculateBody = z.infer<typeof calculateBodySchema>;
