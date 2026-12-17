import { useMemo } from 'react';
import { planLabel } from './plans';
import { useViewerPlan } from './viewerPlan';

/**
 * One Subject is bought *for* a subject, and this is the client's half of holding it to that.
 *
 * The server is the enforcement (`core/entitlements/subjects.ts`, 402 `PLAN_REQUIRED`); this only
 * stops a learner picking a subject that will be refused at submit. The rule has to agree with
 * the server's exactly, which is why the canonical mapping below mirrors
 * `legacy/utils/canonicalSubject.js` rather than reusing the Skill Quest one — that one keeps
 * Biology, Chemistry and Physics apart on purpose, because it is for showing cards, while a
 * subscription sold as "science" covers all three.
 */

/** The only plan whose access depends on which subject is asked for. */
export const SUBJECT_SCOPED_PLAN = 'one-subject';

/** A subject name or key reduced to what a subscription is sold against. */
export function canonicalSubjectKey(keyOrName = ''): string {
  const raw = String(keyOrName || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw === 'maths' || raw === 'english' || raw === 'science') return raw;
  if (raw.includes('math')) return 'maths';
  if (raw.includes('eng')) return 'english';
  // Combined, Triple, Biology, Chemistry and Physics are all the Science subscription.
  if (raw.includes('sci') || raw.includes('chem') || raw.includes('bio') || raw.includes('phys')) {
    return 'science';
  }
  return raw;
}

/**
 * May a learner on `plan`, entitled to `entitled`, work in `asked`?
 *
 * Every plan but One Subject covers everything. Fails **open** when either subject cannot be
 * identified, as the server does: a card the learner can press and a request the server refuses
 * is a worse answer than a lock we were not sure about, and the server has the last word anyway.
 */
export function subjectAllowed(
  plan: string | undefined,
  entitled: string | undefined,
  asked: string | undefined,
): boolean {
  if (plan !== SUBJECT_SCOPED_PLAN) return true;
  const mine = canonicalSubjectKey(entitled);
  const theirs = canonicalSubjectKey(asked);
  if (!mine || !theirs) return true;
  return mine === theirs;
}

/** What a subject grid needs to lock the subjects this viewer's plan does not cover. */
export type SubjectLock = {
  locked?: (subject: { name: string }) => boolean;
  lockedHint?: string;
};

/**
 * The lock for the signed-in viewer, ready to spread onto a `SubjectGrid`.
 *
 * Empty for everyone whose plan covers every subject, which is almost everyone — so the common
 * case adds no props and renders exactly as before.
 */
export function useSubjectLock(): SubjectLock {
  const { plan, subject, planKnown } = useViewerPlan();

  return useMemo<SubjectLock>(() => {
    if (!planKnown || plan !== SUBJECT_SCOPED_PLAN || !subject) return {};
    const mine = canonicalSubjectKey(subject);
    return {
      locked: (option) => !subjectAllowed(plan, subject, option.name),
      lockedHint: `Your plan covers ${titleCase(mine)} only. ${planLabel('full-access')} unlocks every subject.`,
    };
  }, [plan, subject, planKnown]);
}

function titleCase(subject: string): string {
  return subject ? subject.charAt(0).toUpperCase() + subject.slice(1) : subject;
}
