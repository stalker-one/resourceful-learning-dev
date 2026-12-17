/**
 * What the affiliate programme decides (#808).
 *
 * The rules, in one place:
 *
 * - **Who may apply is decided here, not in the UI.** A student seeing no button is presentation;
 *   the server refusing them is the control.
 * - **Approval is what creates a code.** A pending or rejected application has nothing to hand
 *   out, so there is no window where an unapproved affiliate is quietly attributing sign-ups.
 * - **Suspension stops attribution without erasing history.** The rows already counted stay; new
 *   ones are not taken.
 * - **A sign-up is never refused over attribution.** An unknown code, a suspended affiliate, or a
 *   failure in this file records nothing and lets the person through.
 * - **Counted or held, never silently dropped.** Nobody is paid here, so the only thing worth
 *   protecting is whether the number means anything — and the person best placed to game it is
 *   the affiliate themselves, so the three things they would actually try each have a rule.
 */

import crypto from 'node:crypto';
import { AppError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import User from '../../legacy/models/User.js';
import { Affiliate, AffiliateReferral } from './model.js';

/** How long the cookie lives, and how long a code stays attributable. */
export const ATTRIBUTION_DAYS = 30;

/** The cookie an arriving visitor carries until they sign up. Marketing code, not a credential. */
export const AFFILIATE_COOKIE = 'rl_aff';

/**
 * The cookie the retired school links set (#628).
 *
 * Still read at sign-up so a link already printed, or already followed by somebody who has not
 * signed up yet, is honoured through the changeover. It resolves against the same codes as
 * everything else, because the school codes were migrated into this collection (#810).
 */
export const LEGACY_REFERRAL_COOKIE = 'rl_ref';

/** More sign-ups than this from one address inside the window, and the rest of the burst is held. */
export const BURST_LIMIT = 3;
export const BURST_WINDOW_MINUTES = 60;

/**
 * Who may be an affiliate.
 *
 * Parents, teachers and school admins have an audience that is actually ours to reach. A student
 * does not, and `platform_admin` referring people to their own platform is not a programme, it is
 * a conflict — admins approve affiliates, they do not become them.
 */
export const ELIGIBLE_ROLES = ['parent', 'teacher', 'school_admin'] as const;

export type AffiliateStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export function canApply(role: string | null | undefined): boolean {
  return (ELIGIBLE_ROLES as readonly string[]).includes(String(role ?? ''));
}

// No I, O, 0 or 1: these get read down a phone and typed off a slide.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newCode(length = 7): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

export function normaliseCode(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .slice(0, 16);
}

/** An email reduced to the mailbox it actually reaches — plus-tags and Gmail dots removed. */
export function mailbox(email: string): string {
  const clean = String(email ?? '')
    .trim()
    .toLowerCase();
  const at = clean.lastIndexOf('@');
  if (at < 1) return clean;
  let local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  const plus = local.indexOf('+');
  if (plus > 0) local = local.slice(0, plus);
  if (domain === 'gmail.com' || domain === 'googlemail.com') local = local.split('.').join('');
  return `${local}@${domain}`;
}

/** A salted hash of the sign-up address: enough to spot a burst, useless to a database reader. */
export function sourceHash(ip: string | undefined): string {
  const value = String(ip ?? '').trim();
  if (!value) return '';
  return crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'affiliate-salt')
    .update(value)
    .digest('hex')
    .slice(0, 32);
}

export type ApplicationInput = {
  companyName: string;
  contactName?: string;
  contactEmail?: string;
  website?: string;
  country?: string;
  audience?: string;
  audienceSize?: string;
};

/** What the applicant and the admin both see about an application. */
export function viewApplication(row: Record<string, unknown>) {
  return {
    id: String(row._id),
    /** A school never applied, so the page must not offer it an application form. */
    kind: String(row.kind ?? 'partner') as 'school' | 'partner',
    status: String(row.status ?? 'pending') as AffiliateStatus,
    companyName: String(row.companyName ?? ''),
    contactName: String(row.contactName ?? ''),
    contactEmail: String(row.contactEmail ?? ''),
    website: String(row.website ?? ''),
    country: String(row.country ?? ''),
    audience: String(row.audience ?? ''),
    audienceSize: String(row.audienceSize ?? ''),
    code: row.code ? String(row.code) : null,
    decisionReason: String(row.decisionReason ?? ''),
    decidedAt: row.decidedAt ?? null,
    appliedAt: row.createdAt ?? null,
  };
}

/** The extra an admin gets: who applied, and who decided. */
export function viewForAdmin(row: Record<string, unknown>) {
  return {
    ...viewApplication(row),
    userId: String(row.userId ?? ''),
    userRole: String(row.userRole ?? ''),
    userEmail: String(row.userEmail ?? ''),
    decidedByEmail: String(row.decidedByEmail ?? ''),
  };
}

/** This account's application, or null. */
export async function applicationFor(userId: string) {
  const row = (await Affiliate.findOne({ userId }).lean()) as Record<string, unknown> | null;
  return row;
}

/**
 * A school's own affiliate row, made the first time it is wanted (#810).
 *
 * A school is not asked to apply. It already has a relationship with us, so its link exists the
 * moment it is asked for and is approved on sight — which is exactly how the school referrals of
 * #628 behaved, kept intact while the storage behind it became the one shared system.
 *
 * Idempotent: a school has one code and keeps it, so a link printed on a newsletter in September
 * still works in June. Returns null for an account with no school.
 */
export async function schoolAffiliate(
  userId: string,
  school: { id: string; name: string } | null,
  user: { role: string; email: string },
): Promise<Record<string, unknown> | null> {
  if (!school) return null;

  const existing = (await Affiliate.findOne({ userId }).lean()) as Record<string, unknown> | null;
  if (existing) return existing;

  const created = await Affiliate.create({
    userId,
    userRole: user.role,
    userEmail: user.email,
    kind: 'school',
    schoolId: school.id,
    schoolName: school.name,
    companyName: school.name || 'Our school',
    status: 'approved',
    code: await allocateCode(),
    decidedAt: new Date(),
    decisionReason: 'Schools join the programme automatically.',
  });
  logger.info({ userId, schoolId: school.id }, 'school affiliate created');
  return created.toObject();
}

/**
 * Apply to the programme.
 *
 * Refuses a role that may not apply and a second application from the same account. Re-applying
 * after a rejection is allowed — the application is reset to `pending` and the old reason cleared,
 * because a rejection is usually "tell us more", not "never".
 */
export async function apply(
  user: { id: string; role: string; email: string; emailVerified: boolean },
  input: ApplicationInput,
): Promise<Record<string, unknown>> {
  if (!canApply(user.role)) {
    throw new AppError(
      'NOT_ELIGIBLE',
      403,
      'The affiliate programme is for parents, teachers and schools.',
    );
  }

  /**
   * A verified address, enforced here (#814).
   *
   * The page hides the form from an unverified account, and that is presentation — this is the
   * control. An affiliate's address is the one we contact them on and the one the anti-gaming
   * rules compare against (`mailbox()` catches a second mailbox of their own), so an address
   * nobody has proved they own undermines both at once. Anybody who can read the network tab
   * could otherwise register a company on an address that does not exist.
   */
  if (!user.emailVerified) {
    throw new AppError(
      'EMAIL_NOT_VERIFIED',
      403,
      'Confirm your email address before registering a company.',
    );
  }

  const existing = (await Affiliate.findOne({ userId: user.id })) as Record<string, unknown> | null;
  if (existing) {
    const status = String(existing.status);
    if (status === 'pending') {
      throw new AppError('ALREADY_APPLIED', 409, 'Your application is already with us.');
    }
    if (status === 'approved' || status === 'suspended') {
      throw new AppError('ALREADY_AFFILIATE', 409, 'This account is already in the programme.');
    }
    // Rejected: let them try again rather than making a second account the only way back in.
    const updated = await Affiliate.findOneAndUpdate(
      { userId: user.id },
      {
        $set: {
          ...clean(input),
          status: 'pending',
          decisionReason: '',
          decidedBy: null,
          decidedByEmail: '',
          decidedAt: null,
        },
      },
      { new: true },
    ).lean();
    logger.info({ userId: user.id }, 'affiliate application resubmitted');
    return updated as Record<string, unknown>;
  }

  const created = await Affiliate.create({
    userId: user.id,
    userRole: user.role,
    userEmail: user.email,
    ...clean(input),
    status: 'pending',
  });
  logger.info({ userId: user.id }, 'affiliate application received');
  return created.toObject();
}

function clean(input: ApplicationInput) {
  return {
    companyName: String(input.companyName ?? '').trim(),
    contactName: String(input.contactName ?? '').trim(),
    contactEmail: String(input.contactEmail ?? '').trim().toLowerCase(),
    website: String(input.website ?? '').trim(),
    country: String(input.country ?? '').trim(),
    audience: String(input.audience ?? '').trim(),
    audienceSize: String(input.audienceSize ?? '').trim(),
  };
}

/**
 * Decide an application.
 *
 * Approval is where a code is allocated, and only there. Re-approving a suspended affiliate keeps
 * the code they already had, so a link printed on a flyer in March still works in September.
 */
export async function decide(
  affiliateId: string,
  decision: Exclude<AffiliateStatus, 'pending'>,
  reviewer: { id?: string; email?: string },
  reason = '',
): Promise<Record<string, unknown> | null> {
  const row = (await Affiliate.findById(affiliateId)) as Record<string, unknown> | null;
  if (!row) return null;

  const update: Record<string, unknown> = {
    status: decision,
    decisionReason: String(reason ?? '').trim(),
    decidedBy: reviewer.id ?? null,
    decidedByEmail: reviewer.email ?? '',
    decidedAt: new Date(),
  };

  if (decision === 'approved' && !row.code) update.code = await allocateCode();

  const updated = await Affiliate.findByIdAndUpdate(affiliateId, { $set: update }, { new: true }).lean();
  logger.info({ affiliateId, decision }, 'affiliate application decided');
  return updated as Record<string, unknown> | null;
}

async function allocateCode(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = newCode();
    if (await Affiliate.findOne({ code }).lean()) continue;
    return code;
  }
  throw new Error('could not allocate an affiliate code');
}

/** The affiliate behind a code, only while they are approved. */
export async function activeAffiliate(code: string): Promise<Record<string, unknown> | null> {
  const clean = normaliseCode(code);
  if (!clean) return null;
  return (await Affiliate.findOne({ code: clean, status: 'approved' }).lean()) as Record<
    string,
    unknown
  > | null;
}

export type AttributionContext = { ip?: string };

/**
 * Record that a new account came through an affiliate's link.
 *
 * Returns the referral, or null when there is nothing to record. Called once, at sign-up, and it
 * must never throw into the registration path: the account matters more than the attribution.
 */
export async function attribute(
  userId: string,
  code: string,
  context: AttributionContext = {},
): Promise<Record<string, unknown> | null> {
  const affiliate = await activeAffiliate(code);
  if (!affiliate) return null;
  if (await AffiliateReferral.findOne({ userId }).lean()) return null;

  const user = (await User.findById(userId).select('email name role').lean()) as Record<
    string,
    unknown
  > | null;
  if (!user) return null;

  const hash = sourceHash(context.ip);
  const { status, holdReason } = await judge({
    userId,
    userEmail: String(user.email ?? ''),
    affiliateUserId: String(affiliate.userId ?? ''),
    hash,
  });

  const referral = await AffiliateReferral.create({
    affiliateId: affiliate._id,
    code: String(affiliate.code ?? ''),
    userId,
    userName: String(user.name ?? ''),
    userRole: String(user.role ?? 'student'),
    status,
    holdReason,
    sourceHash: hash,
  });

  logger.info({ userId, code: affiliate.code, status }, 'affiliate referral recorded');
  return referral.toObject();
}

/**
 * Do we believe this one?
 *
 * Three rules, in the order somebody would actually try them. None refuses the sign-up; each puts
 * the row in front of a human instead of into the total.
 */
async function judge(input: {
  userId: string;
  userEmail: string;
  affiliateUserId: string;
  hash: string;
}): Promise<{ status: 'counted' | 'held'; holdReason: string }> {
  if (input.affiliateUserId && input.affiliateUserId === String(input.userId)) {
    return { status: 'held', holdReason: 'the affiliate signed up through their own link' };
  }

  const owner = (await User.findById(input.affiliateUserId).select('email').lean()) as Record<
    string,
    unknown
  > | null;
  const ownerMailbox = mailbox(String(owner?.email ?? ''));
  if (ownerMailbox && mailbox(input.userEmail) === ownerMailbox) {
    return { status: 'held', holdReason: 'the account shares a mailbox with the affiliate' };
  }

  if (input.hash) {
    const since = new Date(Date.now() - BURST_WINDOW_MINUTES * 60 * 1000);
    const recent = await AffiliateReferral.countDocuments({
      sourceHash: input.hash,
      createdAt: { $gte: since },
    });
    if (recent >= BURST_LIMIT) {
      return {
        status: 'held',
        holdReason: `${recent + 1} sign-ups from one address within ${BURST_WINDOW_MINUTES} minutes`,
      };
    }
  }

  return { status: 'counted', holdReason: '' };
}

/** Mark a referred account as verified, which is what makes the second number honest. */
export async function markVerified(userId: string): Promise<boolean> {
  const result = await AffiliateReferral.updateOne(
    { userId, verifiedAt: null },
    { $set: { verifiedAt: new Date() } },
  );
  return (result.modifiedCount ?? 0) > 0;
}

export type Totals = { joined: number; verified: number; held: number; rejected: number };

export async function totalsFor(affiliateId: string): Promise<Totals> {
  const [counted, verified, held, rejected] = await Promise.all([
    AffiliateReferral.countDocuments({ affiliateId, status: 'counted' }),
    AffiliateReferral.countDocuments({ affiliateId, status: 'counted', verifiedAt: { $ne: null } }),
    AffiliateReferral.countDocuments({ affiliateId, status: 'held' }),
    AffiliateReferral.countDocuments({ affiliateId, status: 'rejected' }),
  ]);
  return { joined: counted, verified, held, rejected };
}

/**
 * What an affiliate may see about the people who joined through their link.
 *
 * Name, role, when, and whether they have verified — **not email addresses**. Following a link is
 * not consent to appear on somebody's contact list, and the same rule already governs what a
 * school sees (#628).
 */
export function viewReferral(row: Record<string, unknown>) {
  return {
    id: String(row._id),
    name: String(row.userName ?? ''),
    role: String(row.userRole ?? ''),
    joinedAt: row.createdAt,
    verified: Boolean(row.verifiedAt),
    status: String(row.status ?? ''),
    holdReason: String(row.holdReason ?? ''),
  };
}

export async function referralsFor(affiliateId: string, limit = 200) {
  const rows = (await AffiliateReferral.find({ affiliateId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean()) as Record<string, unknown>[];
  return rows.map(viewReferral);
}

/** A held row, decided. Counting it or rejecting it are both deliberate acts, both recorded. */
export async function reviewReferral(
  referralId: string,
  decision: 'counted' | 'rejected',
  reviewer: { id?: string },
): Promise<Record<string, unknown> | null> {
  const row = await AffiliateReferral.findByIdAndUpdate(
    referralId,
    { status: decision, reviewedBy: reviewer.id ?? null, reviewedAt: new Date() },
    { new: true },
  ).lean();
  if (row) logger.info({ referralId, decision }, 'affiliate referral reviewed');
  return row as Record<string, unknown> | null;
}

/** Every application, newest first, each with its own totals. */
export async function listApplications(status?: AffiliateStatus, limit = 200) {
  const where = status ? { status } : {};
  const rows = (await Affiliate.find(where)
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean()) as Record<string, unknown>[];
  return Promise.all(
    rows.map(async (row) => ({
      ...viewForAdmin(row),
      totals: await totalsFor(String(row._id)),
    })),
  );
}

/** Everyone referred, across every affiliate, each row carrying the company that claimed it. */
export async function allReferrals(limit = 500) {
  const rows = (await AffiliateReferral.find({})
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean()) as Record<string, unknown>[];
  if (rows.length === 0) return [];

  const ids = [...new Set(rows.map((row) => String(row.affiliateId)))];
  const owners = (await Affiliate.find({ _id: { $in: ids } })
    .select('companyName')
    .lean()) as Record<string, unknown>[];
  const names = new Map(owners.map((row) => [String(row._id), String(row.companyName ?? '')]));

  return rows.map((row) => ({
    ...viewReferral(row),
    affiliateId: String(row.affiliateId),
    companyName: names.get(String(row.affiliateId)) ?? '',
    code: String(row.code ?? ''),
  }));
}
