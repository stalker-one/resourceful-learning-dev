import { z } from 'zod';

export const SCOPES = ['friends', 'class', 'year', 'all'] as const;
export type LeaderboardScope = (typeof SCOPES)[number];

export const boardQuerySchema = z.object({
  scope: z.enum(SCOPES).optional().default('friends'),
  childId: z.string().trim().max(40).optional(),
});

export const privacyBodySchema = z.object({
  all: z.boolean().optional(),
  year: z.boolean().optional(),
  class: z.boolean().optional(),
  yearGroup: z.string().trim().max(40).optional(),
});

export const friendsBodySchema = z.object({
  friendIds: z.array(z.string().trim().min(1).max(40)).max(100),
});
