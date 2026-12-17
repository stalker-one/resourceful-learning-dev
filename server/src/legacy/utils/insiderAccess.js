/**
 * Who may buy the £1 insider plan (#696).
 *
 * The plan exists to exercise the **real** paid path — Checkout, the webhook, the subscription
 * lifecycle — which complimentary access (`complimentaryAccess.js`) deliberately does not: that
 * hands out family-access for free and never touches Stripe. Both are useful; they are not the
 * same tool.
 *
 * `INSIDER_ACCESS_EMAILS` in the root `.env`, comma-separated. Env rather than a list in here so
 * the addresses stay out of the repository and the team changes without a deploy.
 *
 * **The check belongs on the server.** Hiding the card on the pricing page is presentation; a £1
 * plan that unlocks everything is one crafted request away from every customer unless checkout
 * itself refuses. Unset means nobody — a missing variable must not open the plan to the world.
 */

function parseEmails(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

/** Lowercased addresses allowed to buy the insider plan. Empty when the variable is unset. */
export function insiderEmails(env = process.env) {
  return new Set(parseEmails(env.INSIDER_ACCESS_EMAILS));
}

export function isInsiderEmail(email, env = process.env) {
  if (!email) return false;
  return insiderEmails(env).has(String(email).trim().toLowerCase());
}

/** The plan id, in one place so the server and the pricing page cannot drift apart. */
export const INSIDER_PLAN = 'insider';
