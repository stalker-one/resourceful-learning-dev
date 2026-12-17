/**
 * `/api/auth/mobile` — token login for the native app, on the same accounts as the website
 * (#mobile-token-auth).
 *
 *   POST /api/auth/mobile/login     sign in; student accounts only
 *   POST /api/auth/mobile/refresh   rotate the refresh token, mint a new access token
 *   POST /api/auth/mobile/logout    end this device's session
 *
 * Deliberately separate from `/api/auth/*`: the website's login/refresh/logout keep setting
 * httpOnly cookies and returning no tokens in the body, exactly as before. These three routes
 * exist so a native client — which has no cookie jar it can rely on the way a browser does — gets
 * the access and refresh token directly, in JSON, and nothing here reads or sets a cookie at all.
 *
 * Every check a password goes through is the same one the website's `/auth/login` uses
 * (`authenticateCredentials` in `core/auth`) — not a second copy of it — and every session this
 * mints is rotated and revoked through the same `core/auth/sessions.ts` the website's sessions
 * are. The only two differences from the website are: tokens travel in the response body instead
 * of cookies, and a session here is tagged `clientType: 'mobile'`, so signing in on the app can
 * never evict the website's session, and the reverse (`core/auth/sessions.ts`).
 */

import { Router } from 'express';
import { z } from 'zod';
import {
  authenticateCredentials,
  publicUser,
  revokeFamily,
  rotateSession,
  sessionEnded,
  signAccessToken,
  startSession,
  ttlToMs,
  type AuthContext,
  type UserRecord,
} from '../../core/auth/index.js';
import { optionalAuth } from '../../core/auth/middleware.js';
import { AppError } from '../../core/errors/index.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import type { Config } from '../../core/config/index.js';
import { validate } from '../../core/validation/index.js';
import User from '../../legacy/models/User.js';
import type { SessionUser } from '../../types/index.js';
import type { ModuleContext, ServerModule } from '../types.js';
import { mobileLoginSchema, mobileLogoutSchema, mobileRefreshSchema } from './schemas.js';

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

type TokenPair = { accessToken: string; refreshToken: string; expiresIn: number; user: SessionUser };

/** Mint a fresh access + refresh pair for a session that has just started or rotated. */
function tokensFor(user: SessionUser, familyId: string, refreshToken: string, ctx: ModuleContext): TokenPair {
  const secrets = secretsOf(ctx.config);
  const accessToken = signAccessToken(
    { sub: user.id, role: user.role, schoolId: user.schoolId, fam: familyId, email: user.email },
    secrets.access,
    ctx.config.auth.accessTtl,
  );
  return {
    accessToken,
    refreshToken,
    // Seconds, the conventional unit for an OAuth-style `expiresIn` (ttlToMs gives ms).
    expiresIn: Math.floor(ttlToMs(ctx.config.auth.accessTtl) / 1000),
    user,
  };
}

export const authMobileModule: ServerModule = {
  key: 'auth-mobile',
  mount(app, ctx) {
    const router = Router();
    const authed: RequestHandler = optionalAuth({ config: ctx.config, cache: ctx.cache });

    router.post(
      '/auth/mobile/login',
      validate({ body: mobileLoginSchema }),
      handle(async (req, res) => {
        const body = req.body as z.infer<typeof mobileLoginSchema>;
        // The same check the website's own login uses (#mobile-token-auth) — rate limit,
        // lockout, verifyPassword, rehash — with the role fixed to `student` on the server; the
        // request has no `role` field for this to read even by mistake. A non-student account
        // gets the exact error the website gives for signing in as the wrong role.
        const { session } = await authenticateCredentials(ctx, req, res, body, {
          expectedRole: 'student',
        });

        const secrets = secretsOf(ctx.config);
        const { familyId, refresh } = await startSession(session.id, {
          pepper: secrets.refresh,
          refreshTtl: ctx.config.auth.refreshTtl,
          device: deviceOf(req),
          clientType: 'mobile',
          // One phone at a time, the same rule and the same admin exemption the website has
          // (#481) — scoped to `mobile`, so this never touches a session the same account has
          // open on the website.
          singleDevice:
            ctx.config.auth.singleDevice && !ctx.config.auth.singleDeviceExemptRoles.includes(session.role),
          cache: ctx.cache,
        });
        res.json(tokensFor(session, familyId, refresh.token, ctx));
      }),
    );

    router.post(
      '/auth/mobile/refresh',
      validate({ body: mobileRefreshSchema }),
      handle(async (req, res) => {
        const { refreshToken } = req.body as z.infer<typeof mobileRefreshSchema>;
        const secrets = secretsOf(ctx.config);
        const result = await rotateSession(refreshToken, {
          pepper: secrets.refresh,
          refreshTtl: ctx.config.auth.refreshTtl,
          maxLifetime: ctx.config.auth.maxLifetime,
          cache: ctx.cache,
          device: deviceOf(req),
          // A website refresh token must not work here (#mobile-token-auth) — falls into the
          // generic 401 below, same as a token that never existed.
          expectedClientType: 'mobile',
        });
        if (result.status !== 'ok') {
          // The reason travels with the 401 so the app can say what happened (#481) — the same
          // typed reasons the website's own refresh failure carries.
          throw sessionEnded(result.status === 'revoked' ? result.reason : undefined);
        }
        const record = (await User.findById(result.userId)) as unknown as UserRecord | null;
        if (!record) {
          await revokeFamily(result.familyId, ctx.cache, 'logout');
          throw AppError.unauthorized();
        }
        const user = publicUser(record);
        res.json(tokensFor(user, result.familyId, result.refresh.token, ctx));
      }),
    );

    router.post(
      '/auth/mobile/logout',
      authed,
      validate({ body: mobileLogoutSchema }),
      handle(async (req, res) => {
        const auth = res.locals.auth as AuthContext | undefined;
        const { refreshToken } = req.body as z.infer<typeof mobileLogoutSchema>;
        if (auth?.familyId) {
          await revokeFamily(auth.familyId, ctx.cache, 'logout');
        } else if (refreshToken) {
          // No access token (it may have expired); the refresh token still names the family.
          // Not scoped to `mobile` here — a token real enough to look up is real enough to end,
          // and `rotateSession`'s own type check only ever refuses a *wrong-surface* token, which
          // would mean nothing to revoke on this one anyway.
          const rotated = await rotateSession(refreshToken, {
            pepper: secretsOf(ctx.config).refresh,
            refreshTtl: ctx.config.auth.refreshTtl,
            cache: ctx.cache,
            expectedClientType: 'mobile',
          });
          if (rotated.status === 'ok') await revokeFamily(rotated.familyId, ctx.cache, 'logout');
        }
        res.json({ success: true });
      }),
    );

    app.use('/api', router);
  },
};
