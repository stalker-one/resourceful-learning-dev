/**
 * Complimentary (tester) family access.
 *
 * Prefer `COMPLIMENTARY_ACCESS_EMAILS` (comma-separated) in the root `.env`.
 * Built-in addresses are beta testers who help with Parent Hub / product QA.
 */

const BUILTIN_EMAILS = Object.freeze([
  'saira19786@hotmail.com',
]);

function parseEnvEmails(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

/** Lowercased emails with complimentary family access. */
export function complimentaryEmails(env = process.env) {
  return new Set([...BUILTIN_EMAILS, ...parseEnvEmails(env.COMPLIMENTARY_ACCESS_EMAILS)]);
}

export function isComplimentaryEmail(email, env = process.env) {
  if (!email) return false;
  return complimentaryEmails(env).has(String(email).trim().toLowerCase());
}

/**
 * Effective subscription for paywall / engine context.
 * Children linked via `familyOwnerId` inherit the parent's family access.
 */
export async function resolveSubscriptionAccess(user, { User }) {
  if (!user) {
    return { hasActiveSubscription: false, plan: null, subject: null, expiresAt: null, complimentary: false };
  }

  if (user.isOwner || user.role === 'admin') {
    return {
      hasActiveSubscription: true,
      plan: 'full-access',
      subject: null,
      expiresAt: null,
      complimentary: false,
      isOwner: !!user.isOwner,
    };
  }

  if (isComplimentaryEmail(user.email)) {
    return {
      hasActiveSubscription: true,
      plan: 'family-access',
      subject: null,
      expiresAt: null,
      complimentary: true,
    };
  }

  if (user.familyOwnerId) {
    const owner = await User.findById(user.familyOwnerId)
      .select('email role isOwner hasActiveSubscription subscriptionPlan subscriptionSubject subscriptionExpiresAt')
      .lean();
    if (owner) {
      if (isComplimentaryEmail(owner.email) || owner.isOwner || owner.role === 'admin') {
        return {
          hasActiveSubscription: true,
          plan: 'family-access',
          subject: null,
          expiresAt: null,
          complimentary: true,
          inheritedFromFamily: true,
        };
      }
      const ownerActive =
        owner.hasActiveSubscription === true &&
        (!owner.subscriptionExpiresAt || new Date(owner.subscriptionExpiresAt) > new Date()) &&
        (owner.subscriptionPlan === 'family-access' || owner.subscriptionPlan === 'full-access');
      if (ownerActive) {
        return {
          hasActiveSubscription: true,
          plan: owner.subscriptionPlan || 'family-access',
          subject: owner.subscriptionSubject || null,
          expiresAt: owner.subscriptionExpiresAt || null,
          complimentary: false,
          inheritedFromFamily: true,
        };
      }
    }
  }

  const active =
    user.hasActiveSubscription === true &&
    (!user.subscriptionExpiresAt || new Date(user.subscriptionExpiresAt) > new Date());

  return {
    hasActiveSubscription: active,
    plan: active ? user.subscriptionPlan || null : null,
    subject: active ? user.subscriptionSubject || null : null,
    expiresAt: user.subscriptionExpiresAt || null,
    complimentary: false,
  };
}
