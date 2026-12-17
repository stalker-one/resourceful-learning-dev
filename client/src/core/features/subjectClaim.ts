import { createContext, useContext } from 'react';

/**
 * A paid page telling the guard above it which subject it turned out to be about.
 *
 * `SubscriptionGuard` decides before the page has fetched anything, but most paid pages only
 * learn their subject from the thing they fetched — a topic, a quiz, a pack — or from the 402
 * `PLAN_REQUIRED` the server answers with, which names the subject in its details. Rather than
 * fetch twice or wrap twice, the page claims the subject when it knows and the guard swaps the
 * content for the upgrade page (#562).
 */
export type ClaimSubject = (subject: string) => void;

/** Outside a guard this is the same function every time, so an effect that depends on it is stable. */
const noClaim: ClaimSubject = () => {};

export const SubjectClaimContext = createContext<ClaimSubject | null>(null);

/** Inside a `SubscriptionGuard`: tell it the subject of what you just loaded, or were refused. */
export function useSubjectClaim(): ClaimSubject {
  return useContext(SubjectClaimContext) ?? noClaim;
}
