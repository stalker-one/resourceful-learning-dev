/**
 * A counter in front of the endpoints people attack (#631).
 *
 * One limiter for every route that needs one, backed by the shared cache — Redis in production,
 * an in-process map in development and in tests.
 *
 * **Why the buckets are what they are.** The obvious design, "N requests per IP", is wrong here:
 * a secondary school is one address, and thirty pupils signing in at nine o'clock would trip any
 * limit worth having. So this counts *what went wrong*, not what arrived:
 *
 * - `limitFailures` is told about a request only after it failed, so a class signing in
 *   successfully never moves the counter.
 * - the per-account bucket does the real work, because a password spray is many attempts against
 *   one email, and that is cheap to spot without punishing a shared address.
 *
 * Request-counting mode (`rateLimit`) is still right where every request is expensive and
 * unsolicited — registration is the example, and it is the same hole a school would use to
 * manufacture referrals.
 *
 * A cache outage answers 0 from `incr`, which reads as "below the limit". That is deliberate: a
 * Redis blip must make us slower to notice an attack, never lock the front door.
 */

import type { Cache } from '../cache/index.js';
import { AppError } from '../errors/index.js';
import type { NextFunction, Request, RequestHandler, Response } from '../http.js';

export type RateLimitDeps = { cache: Cache };

export type RateLimitOptions = {
  /** Namespace for the counters; appears in no response, only in the cache keys. */
  name: string;
  /** How many are allowed inside the window. The one that exceeds it is refused. */
  limit: number;
  windowSeconds: number;
  /** The message the caller sees. Says what to do, never how the limit works. */
  message?: string;
  /**
   * Extra buckets beyond the caller's address — the email on a sign-in, for instance. Each is
   * counted on its own and the first to exceed its limit refuses the request.
   */
  buckets?: (req: Request) => string[];
};

/** `x-forwarded-for` is only trusted because `trust proxy` is set for our own nginx. */
export function callerAddress(req: Request): string {
  return String(req.ip || 'unknown');
}

function keysFor(options: RateLimitOptions, req: Request): string[] {
  const extra = options.buckets?.(req) ?? [];
  return [`rate:${options.name}:ip:${callerAddress(req)}`, ...extra.filter(Boolean).map((part) => `rate:${options.name}:${part}`)];
}

function refuse(message: string, retryAfterSeconds: number): never {
  throw new AppError('TOO_MANY_REQUESTS', 429, message, { retryAfterSeconds });
}

/**
 * Count every request that arrives, and refuse the ones past the limit.
 *
 * For endpoints where an unsolicited request is itself the cost: registration, a password-reset
 * mail, anything that writes a row or sends a message on a stranger's say-so.
 */
export function rateLimit(deps: RateLimitDeps, options: RateLimitOptions): RequestHandler {
  const message = options.message ?? 'Too many attempts. Please wait a few minutes and try again.';
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.all(keysFor(options, req).map((key) => deps.cache.incr(key, options.windowSeconds)))
      .then((counts) => {
        if (counts.some((count) => count > options.limit)) {
          res.setHeader('Retry-After', String(options.windowSeconds));
          refuse(message, options.windowSeconds);
        }
        next();
      })
      .catch(next);
  };
}

export type FailureLimiter = {
  /** Refuses when one of the buckets is already over its limit; counts nothing. */
  check(req: Request, res: Response): Promise<void>;
  /** Called after a request failed, and only then. */
  record(req: Request): Promise<void>;
  /** Called after it succeeded, so one good sign-in clears the slate. */
  clear(req: Request): Promise<void>;
};

/**
 * Count only failures, and refuse once there have been too many.
 *
 * The route calls `check` before doing the expensive work and `record` on the way out when it
 * did not work. Nothing a legitimate caller does ever reaches `record`, which is the whole point.
 */
export function limitFailures(deps: RateLimitDeps, options: RateLimitOptions): FailureLimiter {
  const message = options.message ?? 'Too many attempts. Please wait a few minutes and try again.';
  return {
    async check(req, res) {
      const counts = await Promise.all(
        keysFor(options, req).map((key) => deps.cache.get<number>(key).then((value) => Number(value) || 0)),
      );
      if (counts.some((count) => count >= options.limit)) {
        res.setHeader('Retry-After', String(options.windowSeconds));
        refuse(message, options.windowSeconds);
      }
    },
    async record(req) {
      await Promise.all(keysFor(options, req).map((key) => deps.cache.incr(key, options.windowSeconds)));
    },
    async clear(req) {
      await Promise.all(keysFor(options, req).map((key) => deps.cache.del(key)));
    },
  };
}
