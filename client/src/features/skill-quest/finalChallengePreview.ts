/**
 * Who may open Final Challenge without finishing every topic (#810).
 * Used so admin / owner accounts can check EYFS → GCSE units and trophies.
 * Prefer role / isOwner; a small email allowlist covers the admin learner login.
 */
const PREVIEW_EMAILS = Object.freeze([
  'haseebsajjadio670@gmail.com',
]);

export type FinalChallengePreviewUser = {
  role?: string | null;
  isOwner?: boolean | null;
  email?: string | null;
};

export function canPreviewFinalChallenge(user: FinalChallengePreviewUser | null | undefined): boolean {
  if (!user) return false;
  if (user.isOwner) return true;
  const role = String(user.role || '').trim().toLowerCase();
  if (role === 'admin' || role === 'platform_admin') return true;
  const email = String(user.email || '').trim().toLowerCase();
  return Boolean(email) && PREVIEW_EMAILS.includes(email);
}

/** Unlock when a challenge exists and topics are done — or the signed-in user may preview. */
export function finalChallengeUnlocked(opts: {
  hasChallenge: boolean;
  topicsComplete: boolean;
  preview: boolean;
}): boolean {
  if (!opts.hasChallenge) return false;
  if (opts.preview) return true;
  return opts.topicsComplete;
}
