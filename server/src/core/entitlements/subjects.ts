/**
 * A One Subject plan is bought *for a subject*, and this is what holds it to that.
 *
 * Every other plan covers everything, so this only ever has an opinion about `one-subject`.
 * `User.canAccessSubject()` has expressed the same rule on the model since before the tools
 * existed and no route ever called it; the difference here is that the tools speak in the hub's
 * numeric `subjectId` while a subscription is sold against the words "maths" or "science", so
 * the id has to be resolved to a name before the two can be compared at all.
 *
 * The resolution goes through the same cached `/curriculum/subjects` read the picker uses, so a
 * check costs a Redis hit rather than an engine call on all but the first request after a sync.
 */

import type { Cache } from '../cache/index.js';
import type { EngineGateway } from '../engineGateway/index.js';
import type { EngineUserContext } from '../engineGateway/types.js';
import { AppError } from '../errors/index.js';
import { logger } from '../logger/index.js';
import { canonicalQuizSubject } from '../../legacy/utils/canonicalSubject.js';

/** The only plan whose access depends on which subject is being asked for. */
const SCOPED_PLAN = 'one-subject';

/** How long a subject id → name map is held. The mirror only changes when a sync runs. */
const SUBJECTS_TTL_SECONDS = 300;

type EngineSubject = { id: number; name: string };

export type SubjectVerdict = 'ok' | 'wrong-subject' | 'unknown';

/**
 * May a learner on `plan`, entitled to `entitled`, work in `asked`?
 *
 * Pure, so the rule can be read and tested without a curriculum behind it. `unknown` means we
 * could not identify one of the two subjects — the caller decides what to do about that.
 */
export function subjectVerdict(
  plan: string | undefined,
  entitled: string | undefined,
  asked: string | undefined,
): SubjectVerdict {
  if (plan !== SCOPED_PLAN) return 'ok';
  const mine = canonicalQuizSubject(entitled ?? '');
  const theirs = canonicalQuizSubject(asked ?? '');
  if (!mine || !theirs) return 'unknown';
  return mine === theirs ? 'ok' : 'wrong-subject';
}

export type SubjectDeps = { engine: EngineGateway | null; cache: Cache };

/** The hub's name for a subject id, or `undefined` when it cannot be resolved. */
export async function subjectNameFor(
  subjectId: number,
  { engine, cache }: SubjectDeps,
): Promise<string | undefined> {
  if (!engine || !Number.isFinite(subjectId)) return undefined;
  const key = 'entitlements:subject-names';
  let names = await cache.get<Record<string, string>>(key).catch(() => undefined);
  if (!names) {
    const subjects = await engine.get<EngineSubject[]>('/curriculum/subjects').catch(() => null);
    if (!subjects) return undefined;
    names = Object.fromEntries(subjects.map((s) => [String(s.id), s.name]));
    await cache.set(key, names, SUBJECTS_TTL_SECONDS).catch(() => undefined);
  }
  return names[String(subjectId)];
}

/**
 * Refuse the request when the learner's plan does not cover this subject.
 *
 * Fails **open** when either subject cannot be identified, and says so in the log. Blocking a
 * paying customer because a curriculum lookup was briefly unavailable is the worse of the two
 * mistakes, and an unresolvable subject id does not generate anything useful anyway — the tool
 * refuses it a moment later for being unknown.
 */
export async function assertSubjectAllowed(
  user: EngineUserContext,
  subjectId: number | undefined,
  deps: SubjectDeps,
): Promise<void> {
  if (user.plan !== SCOPED_PLAN || subjectId === undefined) return;

  const asked = await subjectNameFor(subjectId, deps);
  const verdict = subjectVerdict(user.plan, user.subject, asked);

  if (verdict === 'unknown') {
    logger.warn(
      { userId: user.userId, subjectId, entitled: user.subject },
      'subject check skipped: the subject could not be identified',
    );
    return;
  }
  if (verdict === 'wrong-subject') {
    throw new AppError('PLAN_REQUIRED', 402, 'Your plan does not include this subject', {
      subject: canonicalQuizSubject(asked ?? ''),
      allowed: canonicalQuizSubject(user.subject ?? ''),
      plans: ['full-access', 'family-access'],
    });
  }
}

/**
 * As `assertSubjectAllowed`, for a request that names several subjects at once.
 *
 * The Revision Roulette builds a wheel from a list, and one unentitled subject on it is enough
 * to make the whole spin a way around the plan. The name map is cached after the first lookup,
 * so checking a dozen costs one round trip.
 */
export async function assertSubjectsAllowed(
  user: EngineUserContext,
  subjectIds: number[] | undefined,
  deps: SubjectDeps,
): Promise<void> {
  if (user.plan !== SCOPED_PLAN) return;
  for (const id of subjectIds ?? []) {
    await assertSubjectAllowed(user, id, deps);
  }
}
