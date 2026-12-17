/**
 * `/api/auth` — one session for every role (spec: ADR-0004).
 *
 *   POST /api/auth/register     create an account and sign in
 *   POST /api/auth/login        sign in
 *   POST /api/auth/refresh      rotate the refresh token, mint a new access token
 *   POST /api/auth/logout       end this device's session
 *   POST /api/auth/logout-all   end every session this account has
 *   GET  /api/auth/me           who is signed in
 *   PUT  /api/auth/profile      change the display name
 *
 * The access token is short-lived and never looked up; the refresh token is opaque, rotates on
 * every use, and a replay revokes the whole family (`core/auth`). While the legacy routers still
 * read `student_token`, a session also sets that cookie — it goes when they do (#29, #30).
 */

import crypto from 'node:crypto';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import {
  DEFAULT_SCHOOL_ID,
  LOGIN_FAILURES_PER_ADDRESS,
  authenticateCredentials,
  clearLegacyCookies,
  clearSessionCookies,
  publicUser,
  REFRESH_COOKIE,
  revokeAllForUser,
  revokeFamily,
  roleOf,
  rotateSession,
  sessionEnded,
  setLegacyAdminCookie,
  setLegacyCookie,
  setSessionCookies,
  signAccessToken,
  startSession,
  type AuthContext,
  type UserRecord,
} from '../../core/auth/index.js';
import { hashPassword } from '../../core/auth/passwords.js';
import { passwordProblem } from '../../core/auth/passwordPolicy.js';
import { authOf, optionalAuth, requireAuth } from '../../core/auth/middleware.js';
import type { Config } from '../../core/config/index.js';
import { AppError } from '../../core/errors/index.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { limitFailures, rateLimit } from '../../core/http/rateLimit.js';
import { logger } from '../../core/logger/index.js';
import { redact } from '../../core/mailer/index.js';
import { renderEmail } from '../../core/mailer/template.js';
import { validate } from '../../core/validation/index.js';
import {
  assertDisplayName,
  displayNameKey,
  displayNameTaken,
  ensureStudentIdentity,
} from '../../core/identity/index.js';
import User from '../../legacy/models/User.js';
// Registration is the only moment an account comes into being, so the referral hook lives here
// rather than in the referrals module, which has no route of its own that sees a sign-up (#628).
import {
  AFFILIATE_COOKIE,
  LEGACY_REFERRAL_COOKIE,
  attribute,
  markVerified as markReferralVerified,
} from '../affiliates/service.js';
import type { MeResponse, Role, SessionUser } from '../../types/index.js';
import type { ModuleContext, ServerModule } from '../types.js';
import { forgotPasswordSchema, loginSchema, profileSchema, registerSchema, resetPasswordSchema } from './schemas.js';
import { sendWelcomeEmail } from '../../core/mailer/welcome.js';

// `roleOf` and `DEFAULT_SCHOOL_ID` now live in `core/auth/credentials.ts` — shared with mobile
// login (#mobile-token-auth) — and are re-exported here unchanged so nothing importing them from
// this module (including this module's own tests) has to change.
export { DEFAULT_SCHOOL_ID, LOGIN_FAILURES_PER_ADDRESS, roleOf };

/** How long a verification link is good for. Long enough to survive a weekend. */
export const VERIFY_TOKEN_HOURS = 48;
/**
 * An hour, against the verification link's 48 (#883).
 *
 * A reset link is a key to the account: anybody holding it is the account holder until it
 * expires. A verification link proves an address and grants nothing, so it can afford to wait
 * for somebody to check their email tomorrow. This one cannot.
 */
export const RESET_TOKEN_HOURS = 1;

/** Only the hash of a verification token is ever stored, so a database read is not a free login. */
function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

const verifySchema = z.object({ token: z.string().trim().min(16).max(200) });

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

function deviceOf(req: Request) {
  return { ip: req.ip, userAgent: req.get('user-agent') ?? undefined };
}

function secretsOf(config: Config): { access: string; refresh: string } {
  return {
    access: config.auth.accessSecret ?? config.jwtSecret,
    refresh: config.auth.refreshSecret ?? config.jwtSecret,
  };
}

/** Roles that keep concurrent sessions — by default `platform_admin`, so admins do not evict each other. */
function exemptFromSingleDevice(config: Config, role: Role): boolean {
  return config.auth.singleDeviceExemptRoles.includes(role);
}

// `sessionEnded` now lives in `core/auth/credentials.ts`, shared with mobile refresh
// (#mobile-token-auth) — imported above, not redefined here.

/** Everything a successful sign-in does: start a family, set the cookies, answer with the user. */
async function issueSession(
  res: Response,
  req: Request,
  ctx: ModuleContext,
  user: SessionUser,
  status = 200,
): Promise<void> {
  const secrets = secretsOf(ctx.config);
  const { familyId, refresh } = await startSession(user.id, {
    pepper: secrets.refresh,
    refreshTtl: ctx.config.auth.refreshTtl,
    device: deviceOf(req),
    // The website's own surface (#mobile-token-auth) — eviction below only reaches other web
    // sessions, never a signed-in mobile device.
    clientType: 'web',
    // Signing in here ends this account's other sessions, unless the role is exempt (#481).
    singleDevice: ctx.config.auth.singleDevice && !exemptFromSingleDevice(ctx.config, user.role),
    cache: ctx.cache,
  });
  const access = signAccessToken(
    { sub: user.id, role: user.role, schoolId: user.schoolId, fam: familyId, email: user.email },
    secrets.access,
    ctx.config.auth.accessTtl,
  );
  const secure = ctx.config.isProduction;
  setSessionCookies(res, { access, refresh: refresh.token }, {
    secure,
    accessTtl: ctx.config.auth.accessTtl,
    refreshTtl: ctx.config.auth.refreshTtl,
  });
  // Temporary: the legacy routers still read these cookies, so one sign-in satisfies both the
  // learner pages and the admin console until every router moves to `requireAuth` (#29, #30).
  setLegacyCookie(
    res,
    jwt.sign({ id: user.id, email: user.email }, ctx.config.jwtSecret, { expiresIn: '7d' }),
    { secure, ttl: '7d' },
  );
  if (user.role === 'platform_admin') {
    setLegacyAdminCookie(
      res,
      jwt.sign({ userId: user.id }, ctx.config.jwtSecret, { expiresIn: '1d' }),
      { secure, ttl: '1d' },
    );
  }
  res.status(status).json({ success: true, user });
}

export const authModule: ServerModule = {
  key: 'auth',
  mount(app, ctx) {
    const router = Router();
    const authed: RequestHandler = requireAuth({ config: ctx.config, cache: ctx.cache });

    /**
     * Registration counts **created accounts**, not every attempt (#778). Failed password /
     * email checks must not burn the family quota — the hole we care about is still many real
     * accounts from one address (#630 / #631).
     */
    const registerQuota = limitFailures(ctx, {
      name: 'register',
      limit: ctx.config.auth.registerPerHour,
      windowSeconds: 60 * 60,
      message:
        'Too many accounts have been created from this network. Please try again in about an hour.',
    });

    // Sign-in's own rate limit/lockout now lives inside `authenticateCredentials`
    // (#mobile-token-auth) — built there with the same bucket name, so web and mobile share it.

    router.post(
      '/auth/register',
      validate({ body: registerSchema }),
      handle(async (req, res) => {
        await registerQuota.check(req, res);

        const body = req.body as z.infer<typeof registerSchema>;
        const existing = await User.findOne({ email: body.email }).lean();
        if (existing) throw new AppError('EMAIL_IN_USE', 409, 'That email is already registered');

        let displayName: string | undefined;
        if (body.role === 'student' && body.displayName) {
          try {
            displayName = assertDisplayName(body.displayName);
          } catch (err) {
            const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : 'DISPLAY_NAME_INVALID';
            throw new AppError(code, 400, err instanceof Error ? err.message : 'Invalid username.');
          }
          if (await displayNameTaken(displayName)) {
            throw new AppError('DISPLAY_NAME_IN_USE', 409, 'That username is already taken.');
          }
        }

        const created = await User.create({
          email: body.email,
          password_hash: await hashPassword(body.password),
          name: body.name,
          role: body.role,
          ...(body.role === 'school_admin' && body.schoolName
            ? { organisationName: body.schoolName }
            : {}),
          ...(displayName
            ? { displayName, displayNameKey: displayNameKey(displayName) }
            : {}),
        });
        try {
          if (body.role === 'student') await ensureStudentIdentity(created);
        } catch (err) {
          await User.deleteOne({ _id: created._id });
          throw err;
        }

        // A school's link gets the credit for the sign-up it brought in (#628). This is the one
        // place an account is created, so it is the only place attribution can hook into.
        //
        // It never refuses an account. An unknown code, a switched-off school, or a failure in
        // the attribution path itself records nothing and the registration carries on — the
        // account matters more than the marketing.
        //
        // **One referrer per account** (#810). Schools and partners are the same programme now,
        // so there is one code to find and one row to write. Running two attribution paths — as
        // #808 first did — meant a visitor carrying both cookies was credited twice, once to each
        // programme, and a count that can be inflated by clearing a cookie is not a count.
        //
        // The order is the order of intent: a code typed into the sign-up link beats a cookie,
        // and the current cookie beats the one left by the retired school links. The legacy
        // `rl_ref` is still read so that a link already printed or already followed is honoured
        // through the changeover; it resolves against the same codes as everything else.
        try {
          const body = req.body as { aff?: unknown; ref?: unknown };
          const code = String(
            body?.aff ??
              body?.ref ??
              req.cookies?.[AFFILIATE_COOKIE] ??
              req.cookies?.[LEGACY_REFERRAL_COOKIE] ??
              '',
          );
          if (code) await attribute(created._id.toString(), code, { ip: req.ip });
        } catch (err) {
          logger.warn(
            { reason: err instanceof Error ? err.message : String(err) },
            'referral attribution failed',
          );
        }

        await registerQuota.record(req);
        // Not awaited: the new member should not wait on a mail server, and a failed send is
        // logged by the mailer rather than costing them the account (#1084).
        void sendWelcomeEmail(
          ctx.mailer,
          { email: body.email, name: body.name },
          ctx.config.clientUri || 'http://localhost:5173',
        );
        await issueSession(res, req, ctx, publicUser(created as unknown as UserRecord), 201);
      }),
    );

    router.post(
      '/auth/login',
      validate({ body: loginSchema }),
      handle(async (req, res) => {
        const body = req.body as z.infer<typeof loginSchema>;
        // One shared check for every surface (#mobile-token-auth): rate limit, lockout, the
        // dummy-hash comparison, verifyPassword, the role check and the opportunistic rehash all
        // live in `authenticateCredentials` now, not copied into the mobile login handler too.
        const { session } = await authenticateCredentials(ctx, req, res, body, {
          expectedRole: body.role,
        });
        await issueSession(res, req, ctx, session);
      }),
    );

    router.post(
      '/auth/refresh',
      handle(async (req, res) => {
        const token = req.cookies?.[REFRESH_COOKIE];
        const secure = ctx.config.isProduction;
        if (typeof token !== 'string' || !token) {
          clearSessionCookies(res, { secure });
          throw AppError.unauthorized();
        }
        const secrets = secretsOf(ctx.config);
        const result = await rotateSession(token, {
          pepper: secrets.refresh,
          refreshTtl: ctx.config.auth.refreshTtl,
          maxLifetime: ctx.config.auth.maxLifetime,
          cache: ctx.cache,
          device: deviceOf(req),
          // A mobile refresh token must not work here (#mobile-token-auth) — falls into the
          // generic 401 below, the same as a token that never existed.
          expectedClientType: 'web',
        });
        if (result.status !== 'ok') {
          clearSessionCookies(res, { secure });
          clearLegacyCookies(res);
          // The reason travels with the 401 so the client can say what happened (#481).
          throw sessionEnded(result.status === 'revoked' ? result.reason : undefined);
        }

        const record = (await User.findById(result.userId)) as unknown as UserRecord | null;
        if (!record) {
          await revokeFamily(result.familyId, ctx.cache, 'logout');
          clearSessionCookies(res, { secure });
          throw AppError.unauthorized();
        }
        const user = publicUser(record);
        const access = signAccessToken(
          { sub: user.id, role: user.role, schoolId: user.schoolId, fam: result.familyId, email: user.email },
          secrets.access,
          ctx.config.auth.accessTtl,
        );
        setSessionCookies(res, { access, refresh: result.refresh.token }, {
          secure,
          accessTtl: ctx.config.auth.accessTtl,
          refreshTtl: ctx.config.auth.refreshTtl,
        });
        // The legacy cookies are renewed with the session, so the older pages (Skill Quest,
        // packs) never sign someone out a week after login while their session is still alive.
        setLegacyCookie(
          res,
          jwt.sign({ id: user.id, email: user.email }, ctx.config.jwtSecret, { expiresIn: '7d' }),
          { secure, ttl: '7d' },
        );
        if (user.role === 'platform_admin') {
          setLegacyAdminCookie(
            res,
            jwt.sign({ userId: user.id }, ctx.config.jwtSecret, { expiresIn: '1d' }),
            { secure, ttl: '1d' },
          );
        }
        res.json({ success: true, user });
      }),
    );

    router.post(
      '/auth/logout',
      optionalAuth({ config: ctx.config, cache: ctx.cache }),
      handle(async (req, res) => {
        const secure = ctx.config.isProduction;
        const auth = res.locals.auth as AuthContext | undefined;
        const token = req.cookies?.[REFRESH_COOKIE];
        if (auth?.familyId) {
          await revokeFamily(auth.familyId, ctx.cache, 'logout');
        } else if (typeof token === 'string' && token) {
          // No access token (it may have expired); the refresh token still names the family.
          const rotated = await rotateSession(token, {
            pepper: secretsOf(ctx.config).refresh,
            refreshTtl: ctx.config.auth.refreshTtl,
            cache: ctx.cache,
            expectedClientType: 'web',
          });
          if (rotated.status === 'ok') await revokeFamily(rotated.familyId, ctx.cache, 'logout');
        }
        clearSessionCookies(res, { secure });
        clearLegacyCookies(res);
        res.json({ success: true });
      }),
    );

    router.post(
      '/auth/logout-all',
      authed,
      handle(async (_req, res) => {
        const auth = authOf(res);
        const families = await revokeAllForUser(auth.userId, ctx.cache);
        clearSessionCookies(res, { secure: ctx.config.isProduction });
        clearLegacyCookies(res);
        res.json({ success: true, sessionsEnded: families });
      }),
    );

    // "Nobody is signed in" is an answer here, not an error, so this route asks rather than gates.
    router.get(
      '/auth/me',
      optionalAuth({ config: ctx.config, cache: ctx.cache }),
      handle(async (_req, res) => {
        const answer = (body: MeResponse, status = 200) => res.status(status).json(body);
        const auth = res.locals.auth as AuthContext | undefined;
        const record = auth ? ((await User.findById(auth.userId)) as unknown as UserRecord | null) : null;
        if (!auth || !record) {
          answer({ loggedIn: false }, 401);
          return;
        }
        if (record.role === 'student' || (!record.role && !record.isOwner)) {
          await ensureStudentIdentity(record);
        }
        answer({ loggedIn: true, user: publicUser(record) });
      }),
    );

    router.put(
      '/auth/profile',
      authed,
      validate({ body: profileSchema }),
      handle(async (req, res) => {
        const { name } = req.body as z.infer<typeof profileSchema>;
        const updated = (await User.findByIdAndUpdate(
          authOf(res).userId,
          { $set: { name } },
          { new: true },
        )) as unknown as UserRecord | null;
        if (!updated) throw AppError.notFound('User not found');
        res.json({ success: true, user: publicUser(updated) });
      }),
    );

    /**
     * Forgot your password, step one (#883).
     *
     * **Always 202, whether or not the address has an account.** Anything that distinguishes the
     * two — a 404, a different message, even a different shape of response — answers "does this
     * person have an account here", which is the question a credential-stuffing list most wants
     * answered. The owner of the address finds out by reading their email; nobody else finds out
     * at all.
     *
     * The same reasoning covers a mailer that fails: it is logged loudly for us and answered 202
     * for the visitor, because a 502 that only ever happens for real accounts is the same oracle
     * wearing a different hat. `EMAIL_DISABLED` is the one refusal that leaks nothing — it is
     * true for every address alike, and it is better than telling somebody to watch an inbox for
     * a message the server knows it cannot send.
     */
    router.post(
      '/auth/password/forgot',
      rateLimit(ctx, {
        name: 'password-forgot',
        limit: 5,
        windowSeconds: 60 * 60,
        message: 'We have sent enough reset emails for now. Please try again later.',
      }),
      validate({ body: forgotPasswordSchema }),
      handle(async (req, res) => {
        const { email } = req.body as z.infer<typeof forgotPasswordSchema>;
        const accepted = { success: true, expiresInHours: RESET_TOKEN_HOURS };

        if (!ctx.config.emailEnabled) {
          throw new AppError(
            'EMAIL_DISABLED',
            503,
            'Email is not switched on yet, so we cannot send a reset link.',
          );
        }

        const record = (await User.findOne({ email })) as unknown as (UserRecord & {
          save: () => Promise<unknown>;
          passwordResetTokenHash?: string | null;
          passwordResetExpiresAt?: Date | null;
        }) | null;
        if (!record) {
          logger.info({ to: redact(email) }, 'password reset asked for an address with no account');
          res.status(202).json(accepted);
          return;
        }

        const token = crypto.randomBytes(32).toString('base64url');
        record.passwordResetTokenHash = sha256(token);
        record.passwordResetExpiresAt = new Date(Date.now() + RESET_TOKEN_HOURS * 60 * 60 * 1000);
        await record.save();

        const origin = (ctx.config.clientUri || 'http://localhost:5173').replace(/\/+$/, '');
        const link = `${origin}/reset-password?token=${encodeURIComponent(token)}`;
        const body = renderEmail({
          baseUrl: origin,
          heading: 'Reset your password',
          greeting: record.name ? `Hello ${record.name},` : 'Hello,',
          preheader: 'Choose a new password for your Resourceful Learning account.',
          paragraphs: [
            'Somebody asked to reset the password on this account. Choosing a new one signs out every device that is currently signed in, including whoever asked.',
          ],
          action: { label: 'Choose a new password', url: link },
          footnote: `The link works for ${RESET_TOKEN_HOURS} hour and can be used once. If you did not ask for it, ignore this message — your password does not change.`,
        });
        const sent = await ctx.mailer.send({
          to: String(record.email),
          subject: 'Reset your password',
          text: body.text,
          html: body.html,
        });

        if (!sent) {
          logger.error({ userId: record._id.toString() }, 'password reset email could not be sent');
        } else {
          logger.info({ userId: record._id.toString() }, 'password reset email sent');
        }
        res.status(202).json(accepted);
      }),
    );

    /**
     * Forgot your password, step two: the link (#883).
     *
     * Signed in or not — the token is the proof, and somebody who has lost their password is by
     * definition not signed in. One answer for a token that never existed, one that has been used
     * and one that has expired, for the same reason the verification route gives one: all three
     * mean "this link is no good", and saying which helps nobody honest.
     */
    router.post(
      '/auth/password/reset',
      rateLimit(ctx, { name: 'password-reset', limit: 20, windowSeconds: 60 * 60 }),
      validate({ body: resetPasswordSchema }),
      handle(async (req, res) => {
        const { token, password } = req.body as z.infer<typeof resetPasswordSchema>;
        const record = (await User.findOne({
          passwordResetTokenHash: sha256(token),
          passwordResetExpiresAt: { $gt: new Date() },
        })) as unknown as (UserRecord & {
          save: () => Promise<unknown>;
          passwordResetTokenHash?: string | null;
          passwordResetExpiresAt?: Date | null;
        }) | null;
        if (!record) {
          throw new AppError('RESET_TOKEN_INVALID', 400, 'That link is no longer valid. Ask for a new one.');
        }

        // Now that the token says whose account this is, the policy can see the whole picture —
        // a password built out of their own email address is refused here and nowhere earlier.
        const problem = passwordProblem(password, { email: record.email, name: record.name });
        if (problem) {
          throw new AppError('VALIDATION_ERROR', 400, problem, {
            issues: [{ path: 'body.password', message: problem }],
          });
        }

        record.password_hash = await hashPassword(password);
        record.passwordResetTokenHash = null;
        record.passwordResetExpiresAt = null;
        await record.save();

        // Everything signed in goes, including whoever it was that made the reset necessary.
        // Their refresh token is the thing a stolen password leaves behind.
        const families = await revokeAllForUser(record._id.toString(), ctx.cache, 'password-reset');
        logger.info({ userId: record._id.toString(), families }, 'password reset');

        res.json({ success: true, sessionsEnded: families });
      }),
    );

    /**
     * Ask for a verification link (#631).
     *
     * Rate-limited per address because each one is a mail we would send, and refused outright
     * while `EMAIL_ENABLED` is false — a 202 for a mail that cannot leave the building is how a
     * verified count ends up meaning nothing. Only the hash of the token is stored; the token
     * itself exists in the email and nowhere else.
     */
    router.post(
      '/auth/verify/request',
      authed,
      rateLimit(ctx, {
        name: 'verify-request',
        limit: 5,
        windowSeconds: 60 * 60,
        message: 'We have sent enough verification emails for now. Please try again later.',
      }),
      handle(async (_req, res) => {
        if (!ctx.config.emailEnabled) {
          throw new AppError('EMAIL_DISABLED', 503, 'Email is not switched on yet, so we cannot send the link.');
        }
        const record = (await User.findById(authOf(res).userId)) as unknown as (UserRecord & {
          save: () => Promise<unknown>;
          emailVerifyTokenHash?: string | null;
          emailVerifyExpiresAt?: Date | null;
        }) | null;
        if (!record) throw AppError.notFound('User not found');
        if (record.emailVerified === true) {
          res.json({ success: true, alreadyVerified: true });
          return;
        }

        const token = crypto.randomBytes(32).toString('base64url');
        record.emailVerifyTokenHash = sha256(token);
        record.emailVerifyExpiresAt = new Date(Date.now() + VERIFY_TOKEN_HOURS * 60 * 60 * 1000);
        await record.save();

        // The token is in the link and nowhere else — not in this response, not in the log. A
        // token an API hands back is a token anybody who can read the response can use, which
        // would make verification prove nothing (#636).
        // Built from `CLIENT_URI` here rather than borrowing `clientUrl` from the Stripe helper:
        // a billing utility is not where an auth link should come from. The trailing slash the
        // VPS has is stripped, or the link arrives with a double slash in it.
        const origin = (ctx.config.clientUri || 'http://localhost:5173').replace(/\/+$/, '');
        const link = `${origin}/verify-email?token=${encodeURIComponent(token)}`;
        // Laid out by the shared template (#871) so this reads like the product rather than a
        // wall of text, and so the next email we add does not reinvent the markup. `renderEmail`
        // returns both halves, which is why nothing here writes the plain text by hand.
        const body = renderEmail({
          baseUrl: origin,
          heading: 'Confirm your email address',
          greeting: record.name ? `Hello ${record.name},` : 'Hello,',
          preheader: 'One tap confirms your address and finishes setting up your account.',
          paragraphs: [
            'Confirming your address lets us reach you about your account, and unlocks registering a company for the affiliate programme.',
          ],
          action: { label: 'Confirm my email address', url: link },
          footnote: `The link works for ${VERIFY_TOKEN_HOURS} hours. If you did not ask for it, ignore this message — nothing changes.`,
        });
        const sent = await ctx.mailer.send({
          to: String(record.email),
          subject: 'Confirm your email address',
          text: body.text,
          html: body.html,
        });

        if (!sent) {
          // The token is already stored, so a retry will simply issue another one. Saying "sent"
          // here is the one thing that must not happen.
          logger.error({ userId: record._id.toString() }, 'verification email could not be sent');
          throw new AppError(
            'EMAIL_SEND_FAILED',
            502,
            'We could not send the email just now. Please try again in a moment.',
          );
        }

        logger.info({ userId: record._id.toString() }, 'verification email sent');
        res.status(202).json({ success: true, expiresInHours: VERIFY_TOKEN_HOURS });
      }),
    );

    /**
     * Follow the link. Signed in or not — the token is the proof, and a person who clicks a link
     * in their email on their phone is very often not signed in there.
     */
    router.post(
      '/auth/verify/confirm',
      rateLimit(ctx, { name: 'verify-confirm', limit: 20, windowSeconds: 60 * 60 }),
      validate({ body: verifySchema }),
      handle(async (req, res) => {
        const { token } = req.body as z.infer<typeof verifySchema>;
        const record = (await User.findOne({
          emailVerifyTokenHash: sha256(token),
          emailVerifyExpiresAt: { $gt: new Date() },
        })) as unknown as (UserRecord & {
          save: () => Promise<unknown>;
          emailVerified?: boolean;
          emailVerifiedAt?: Date | null;
          emailVerifyTokenHash?: string | null;
          emailVerifyExpiresAt?: Date | null;
        }) | null;
        // One answer for a token that never existed, one that was already used, and one that
        // expired: all three mean "this link is no good", and saying which helps nobody honest.
        if (!record) throw new AppError('VERIFY_TOKEN_INVALID', 400, 'That link is no longer valid. Ask for a new one.');

        record.emailVerified = true;
        record.emailVerifiedAt = new Date();
        record.emailVerifyTokenHash = null;
        record.emailVerifyExpiresAt = null;
        await record.save();

        // The other half of #636: a referred account that confirms its address is what makes the
        // affiliate's "Verified" number the honest one. Never allowed to fail the confirmation —
        // the person has proved their address either way, and the count can be corrected.
        try {
          await markReferralVerified(record._id.toString());
        } catch (err) {
          logger.warn(
            { reason: err instanceof Error ? err.message : String(err) },
            'referral could not be marked verified',
          );
        }

        res.json({ success: true, user: publicUser(record) });
      }),
    );

    app.use('/api', router);
  },
};
