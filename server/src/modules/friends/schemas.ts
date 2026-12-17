import { z } from 'zod';
import { DISPLAY_NAME_PATTERN } from '../../core/identity/index.js';

export const lookupQuerySchema = z.object({
  q: z.string().trim().min(2).max(32),
});

export const sendRequestSchema = z
  .object({
    query: z.string().trim().min(2).max(32),
  })
  .strict();

export const displayNameSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .regex(DISPLAY_NAME_PATTERN, 'Use 3–20 letters, numbers or underscores, starting with a letter.'),
  })
  .strict();

export const privacySchema = z
  .object({
    friendRequestsEnabled: z.boolean(),
  })
  .strict();
