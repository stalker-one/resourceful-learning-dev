/**
 * Small JSON cache: Redis when `REDIS_URL` is set and reachable, an in-process map otherwise.
 *
 * Only for data that is cheap to recompute and safe to serve slightly stale (the curriculum
 * mirror, feature catalogues). Never for sessions or anything correctness depends on. Every
 * operation swallows Redis failures — a cache outage must degrade to "slower", never to errors.
 */

import type { Redis } from 'ioredis';
import { logger } from '../logger/index.js';

export type Cache = {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  /**
   * Add one to a counter and return the new value, setting the window's expiry on first use.
   *
   * The only operation here that has to be atomic, because two sign-in attempts arriving together
   * must count as two (#631). Redis does it with `INCR`; the memory backend is single-threaded, so
   * a read-modify-write is already atomic within one process. A Redis failure answers `0`, which
   * reads as "below any limit" — a counter outage must make us slower to notice, never locked out.
   */
  incr(key: string, ttlSeconds: number): Promise<number>;
  del(key: string): Promise<void>;
  /** Removes every key with the prefix (used by tests and admin refreshes). */
  clear(prefix?: string): Promise<void>;
  readonly backend: 'redis' | 'memory';
  close(): Promise<void>;
};

export type CacheOptions = {
  redisUrl?: string;
  keyPrefix?: string;
  /** Upper bound on in-memory entries; oldest are evicted first. */
  maxEntries?: number;
};

export function createMemoryCache(options: { maxEntries?: number } = {}): Cache {
  const maxEntries = options.maxEntries ?? 2_000;
  const store = new Map<string, { value: string; expiresAt: number }>();
  return {
    backend: 'memory',
    async get<T>(key: string) {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= Date.now()) {
        store.delete(key);
        return undefined;
      }
      return JSON.parse(entry.value) as T;
    },
    async set(key, value, ttlSeconds) {
      if (ttlSeconds <= 0) return;
      store.delete(key);
      store.set(key, { value: JSON.stringify(value), expiresAt: Date.now() + ttlSeconds * 1000 });
      while (store.size > maxEntries) {
        const oldest = store.keys().next().value;
        if (oldest === undefined) break;
        store.delete(oldest);
      }
    },
    async incr(key, ttlSeconds) {
      const entry = store.get(key);
      const live = entry && entry.expiresAt > Date.now() ? entry : undefined;
      const next = (live ? Number(JSON.parse(live.value)) || 0 : 0) + 1;
      // The window belongs to the first hit: a later one must not push the expiry out.
      const expiresAt = live ? live.expiresAt : Date.now() + Math.max(1, ttlSeconds) * 1000;
      store.set(key, { value: JSON.stringify(next), expiresAt });
      return next;
    },
    async del(key) {
      store.delete(key);
    },
    async clear(prefix = '') {
      for (const key of [...store.keys()]) if (key.startsWith(prefix)) store.delete(key);
    },
    async close() {
      store.clear();
    },
  };
}

export async function createRedisCache(redisUrl: string, keyPrefix = 'rl:'): Promise<Cache> {
  const { Redis: RedisClient } = await import('ioredis');
  const client: Redis = new RedisClient(redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    connectTimeout: 2_000,
    retryStrategy: (times: number) => Math.min(times * 500, 5_000),
  });
  client.on('error', (err: Error) => logger.warn({ err: err.message }, 'redis cache error'));
  await client.connect();

  const wrap = async <T>(operation: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await operation();
    } catch (err) {
      logger.warn({ err: err instanceof Error ? err.message : String(err) }, 'redis cache call failed');
      return fallback;
    }
  };

  return {
    backend: 'redis',
    get: <T>(key: string) =>
      wrap(async () => {
        const raw = await client.get(keyPrefix + key);
        return raw == null ? undefined : (JSON.parse(raw) as T);
      }, undefined),
    set: (key, value, ttlSeconds) =>
      wrap(async () => {
        if (ttlSeconds <= 0) return;
        await client.set(keyPrefix + key, JSON.stringify(value), 'EX', ttlSeconds);
      }, undefined),
    incr: (key, ttlSeconds) =>
      wrap(async () => {
        const count = await client.incr(keyPrefix + key);
        // Only the hit that created the counter sets the window, so it cannot be pushed out.
        if (count === 1) await client.expire(keyPrefix + key, Math.max(1, ttlSeconds));
        return count;
      }, 0),
    del: (key) => wrap(async () => { await client.del(keyPrefix + key); }, undefined),
    clear: (prefix = '') =>
      wrap(async () => {
        let cursor = '0';
        do {
          const [next, keys] = await client.scan(cursor, 'MATCH', `${keyPrefix}${prefix}*`, 'COUNT', 200);
          if (keys.length > 0) await client.del(...keys);
          cursor = next;
        } while (cursor !== '0');
      }, undefined),
    close: async () => {
      await client.quit().catch(() => undefined);
    },
  };
}

/** Redis when configured and reachable at startup, otherwise memory — never a startup failure. */
export async function createCache(options: CacheOptions = {}): Promise<Cache> {
  if (options.redisUrl) {
    try {
      const cache = await createRedisCache(options.redisUrl, options.keyPrefix);
      logger.info('cache: redis');
      return cache;
    } catch (err) {
      logger.warn({ err: err instanceof Error ? err.message : String(err) }, 'cache: redis unreachable, using memory');
    }
  }
  return createMemoryCache({ maxEntries: options.maxEntries });
}
