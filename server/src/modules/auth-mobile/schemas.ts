import { z } from 'zod';

/**
 * No `role` field, deliberately (#mobile-token-auth): mobile sign-in is student-only, decided by
 * the server from the account's own record, never by anything the app sends.
 */
export const mobileLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
});

/** Refresh and logout both take the token in the body — never the URL, never a cookie. */
export const mobileRefreshSchema = z.object({
  refreshToken: z.string().trim().min(16).max(200),
});

export const mobileLogoutSchema = z.object({
  // Optional: a caller with a live Bearer access token can still end the session without it
  // (mirrors the website's own logout, which falls back the same way).
  refreshToken: z.string().trim().min(16).max(200).optional(),
});

export type MobileLoginInput = z.infer<typeof mobileLoginSchema>;
