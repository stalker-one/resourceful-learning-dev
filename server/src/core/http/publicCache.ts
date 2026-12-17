/**
 * Short-lived cache for public, read-only JSON routes.
 *
 * MongoDB is URL-based (Atlas), so a round trip from a developer's machine — or from the VPS to
 * another region — costs hundreds of milliseconds, and the shell asks for the same handful of
 * documents on every page. These answers are the same for everybody and change only when an
 * admin edits them, so they are cached for a few seconds and concurrent misses are collapsed
 * into one query.
 *
 * Only for anonymous, non-personalised GETs: anything behind `studentAuth`/`adminAuth`, or whose
 * body depends on the caller, must not be listed here.
 */

import type { Cache } from '../cache/index.js';
import type { NextFunction, Request, RequestHandler, Response } from '../http.js';
import { logger } from '../logger/index.js';

export type PublicCacheOptions = {
  cache: Cache;
  /** Exact paths (as seen by the router, e.g. `/api/site-settings`) and their TTL in seconds. */
  routes: Record<string, number>;
  /**
   * Fingerprint of the configuration these answers were built from. It is part of every key, so
   * restarting with different settings (a new feature flag, say) cannot be served a stale body
   * from a cache that outlived the process.
   */
  namespace?: string;
};

type Captured = { status: number; body: unknown };

export function publicCache({ cache, routes, namespace = '' }: PublicCacheOptions): RequestHandler {
  const inflight = new Map<string, Promise<Captured | undefined>>();
  const prefix = namespace ? `public:${namespace}:` : 'public:';

  return (req: Request, res: Response, next: NextFunction): void => {
    const ttl = req.method === 'GET' ? routes[req.path] : undefined;
    if (!ttl) {
      next();
      return;
    }
    const key = `${prefix}${req.originalUrl}`;

    void (async () => {
      const hit = await cache.get<Captured>(key).catch(() => undefined);
      if (hit) {
        res.setHeader('X-Cache', 'HIT');
        res.status(hit.status).json(hit.body);
        return;
      }

      const pending = inflight.get(key);
      if (pending) {
        const shared = await pending.catch(() => undefined);
        if (shared) {
          res.setHeader('X-Cache', 'COALESCED');
          res.status(shared.status).json(shared.body);
          return;
        }
      }

      let settle: (value: Captured | undefined) => void = () => {};
      inflight.set(key, new Promise<Captured | undefined>((resolve) => { settle = resolve; }));
      res.setHeader('X-Cache', 'MISS');

      const originalJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        const captured: Captured = { status: res.statusCode, body };
        if (res.statusCode < 400) {
          void cache.set(key, captured, ttl).catch((err: unknown) => {
            logger.debug({ key, reason: String(err) }, 'public cache write failed');
          });
        }
        settle(res.statusCode < 400 ? captured : undefined);
        inflight.delete(key);
        return originalJson(body);
      }) as Response['json'];

      res.on('close', () => {
        settle(undefined);
        inflight.delete(key);
      });
      next();
    })();
  };
}
