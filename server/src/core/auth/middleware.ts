/**
 * `requireAuth` — the one gate every new route uses.
 *
 * It reads the access token, checks the session family has not been revoked, and puts the result
 * on `res.locals.auth`. The permission matrix arrives with #29; until then `requireRole` covers
 * the cases that cannot wait.
 */

import type { Cache } from '../cache/index.js';
import type { Config } from '../config/index.js';
import { AppError } from '../errors/index.js';
import type { NextFunction, Request, RequestHandler, Response } from '../http.js';
import type { Role } from '../../types/index.js';
import { ACCESS_COOKIE } from './cookies.js';
import { isFamilyRevoked } from './sessions.js';
import { verifyAccessToken, type AccessClaims } from './tokens.js';

export type AuthContext = {
  userId: string;
  role: Role;
  schoolId: string;
  familyId: string;
  email?: string;
};

export function authOf(res: Response): AuthContext {
  const auth = res.locals.auth as AuthContext | undefined;
  if (!auth) throw AppError.unauthorized();
  return auth;
}

function claimsFrom(req: Request, secret: string): AccessClaims | null {
  const cookie = req.cookies?.[ACCESS_COOKIE];
  if (typeof cookie === 'string' && cookie) return verifyAccessToken(cookie, secret);
  // A bearer token is accepted too, for service-to-service calls and tests.
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return verifyAccessToken(header.slice(7), secret);
  }
  return null;
}

export type AuthDeps = { config: Config; cache: Cache };

/** 401 unless a live session presents a valid access token. */
export function requireAuth({ config, cache }: AuthDeps): RequestHandler {
  const secret = config.auth.accessSecret ?? config.jwtSecret;
  return (req: Request, res: Response, next: NextFunction): void => {
    const claims = claimsFrom(req, secret);
    if (!claims) {
      next(AppError.unauthorized());
      return;
    }
    isFamilyRevoked(claims.fam, cache)
      .then((revoked) => {
        if (revoked) {
          next(AppError.unauthorized());
          return;
        }
        res.locals.auth = {
          userId: claims.sub,
          role: claims.role,
          schoolId: claims.schoolId,
          familyId: claims.fam,
          email: claims.email,
        } satisfies AuthContext;
        req.user = { role: claims.role };
        next();
      })
      .catch(next);
  };
}

/** Attaches the session when there is one, and carries on when there is not. */
export function optionalAuth({ config, cache }: AuthDeps): RequestHandler {
  const secret = config.auth.accessSecret ?? config.jwtSecret;
  return (req: Request, res: Response, next: NextFunction): void => {
    const claims = claimsFrom(req, secret);
    if (!claims) {
      next();
      return;
    }
    isFamilyRevoked(claims.fam, cache)
      .then((revoked) => {
        if (!revoked) {
          res.locals.auth = {
            userId: claims.sub,
            role: claims.role,
            schoolId: claims.schoolId,
            familyId: claims.fam,
            email: claims.email,
          } satisfies AuthContext;
          req.user = { role: claims.role };
        }
        next();
      })
      .catch(() => next());
  };
}

/** Role gate for the few routes that cannot wait for the permission matrix (#29). */
export function requireRole(...roles: Role[]): RequestHandler {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const auth = res.locals.auth as AuthContext | undefined;
    if (!auth) {
      next(AppError.unauthorized());
      return;
    }
    if (!roles.includes(auth.role)) {
      next(new AppError('FORBIDDEN', 403, 'You do not have access to this'));
      return;
    }
    next();
  };
}
