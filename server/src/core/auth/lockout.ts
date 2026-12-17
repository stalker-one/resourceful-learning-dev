/**
 * Account lockout with backoff (#631).
 *
 * A password spray is many guesses against one account. Counting them is cheap; the point of
 * locking is to make the next guess cost time rather than nothing, and to make that cost grow for
 * an account that keeps being attacked.
 *
 * Three rules worth stating, because each of them is a decision:
 *
 * - **A lock is refused the same way a wrong password is.** Same code, same message, same status.
 *   "This account is locked" tells an attacker the account exists and that they are close enough
 *   to be worth continuing.
 * - **The check happens before bcrypt.** That is most of the value: a locked account costs us a
 *   cache read instead of a 100 ms hash, so a spray cannot be used to flatten the server either.
 * - **A successful sign-in clears everything**, so the person whose account was sprayed is not
 *   left locked out by it once they get in.
 *
 * Keyed by the email as typed — lowercased by the schema before it reaches here — never by a
 * user id, because the lock has to work for an address that does not exist. An attacker learns
 * nothing from guessing an unknown address nine times.
 */

import crypto from 'node:crypto';
import type { Cache } from '../cache/index.js';

/** Wrong passwords inside the window before the account is locked. */
export const FAILURES_BEFORE_LOCK = 8;

/** How long failures are remembered when no lock is triggered. */
export const FAILURE_WINDOW_SECONDS = 15 * 60;

/**
 * How long each successive lock lasts. An account attacked once is locked for a minute; one still
 * being attacked an hour later is locked for an hour. The ladder is remembered for a day.
 */
export const LOCK_LADDER_SECONDS = [60, 5 * 60, 15 * 60, 60 * 60];
export const LOCK_HISTORY_SECONDS = 24 * 60 * 60;

/** An email is a plausible identifier but not a key we want in Redis. */
function bucket(email: string): string {
  return crypto.createHash('sha256').update(String(email ?? '').trim().toLowerCase()).digest('hex').slice(0, 24);
}

const failureKey = (email: string) => `lockout:fail:${bucket(email)}`;
const lockKey = (email: string) => `lockout:until:${bucket(email)}`;
const historyKey = (email: string) => `lockout:count:${bucket(email)}`;

export type LockState = { locked: boolean; retryAfterSeconds: number };

/** Is this account locked right now, and for how much longer? */
export async function lockState(cache: Cache, email: string): Promise<LockState> {
  const until = await cache.get<number>(lockKey(email));
  if (!until) return { locked: false, retryAfterSeconds: 0 };
  const remaining = Math.ceil((until - Date.now()) / 1000);
  if (remaining <= 0) {
    await cache.del(lockKey(email));
    return { locked: false, retryAfterSeconds: 0 };
  }
  return { locked: true, retryAfterSeconds: remaining };
}

/**
 * Remember a wrong password, and lock the account once there have been too many.
 *
 * Returns the lock it created, or a clear state when there is still room. The caller refuses the
 * request either way — this only decides what happens to the *next* attempt.
 */
export async function recordFailure(cache: Cache, email: string): Promise<LockState> {
  const failures = await cache.incr(failureKey(email), FAILURE_WINDOW_SECONDS);
  if (failures < FAILURES_BEFORE_LOCK) return { locked: false, retryAfterSeconds: 0 };

  const locks = await cache.incr(historyKey(email), LOCK_HISTORY_SECONDS);
  const step = Math.min(Math.max(locks, 1), LOCK_LADDER_SECONDS.length) - 1;
  const seconds = LOCK_LADDER_SECONDS[step];
  await cache.set(lockKey(email), Date.now() + seconds * 1000, seconds);
  // The window starts again, so the next lock needs another full run of wrong guesses.
  await cache.del(failureKey(email));
  return { locked: true, retryAfterSeconds: seconds };
}

/** A good sign-in forgets the failures and the ladder — the owner is back. */
export async function clearFailures(cache: Cache, email: string): Promise<void> {
  await Promise.all([
    cache.del(failureKey(email)),
    cache.del(lockKey(email)),
    cache.del(historyKey(email)),
  ]);
}
