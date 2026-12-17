import type { ReactNode } from 'react';
import { IoDocumentText, IoLockClosed } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { ButtonLink, EmptyState, SkeletonText } from '../../ui';
import { unlockedByLabel } from './plans';
import { useViewerPlan } from './viewerPlan';
import styles from './RequirePlan.module.css';

/**
 * A page behind a plan.
 *
 * The hub already shows a tool the plan does not include as locked (#563), but a url is a url:
 * typed, bookmarked or shared, it would otherwise open a tool whose every request the API
 * refuses with 402 (#564). This is the same answer as the card, a page wide.
 *
 * Nothing is refused until the plan is known, and the enforcement stays on the server — this only
 * replaces a dead end with the way out of it.
 */
export function RequirePlan({
  plans,
  children,
}: {
  /** The plans that include this page, from the feature flag. Empty means everyone. */
  plans: string[];
  children?: ReactNode;
}) {
  const { plan, planKnown } = useViewerPlan();

  if (plans.length === 0) return children;

  if (!planKnown) {
    return (
      <div className={styles.waiting} aria-busy="true">
        <SkeletonText lines={3} />
      </div>
    );
  }

  if (plan && plans.includes(plan)) return children;

  const unlocks = unlockedByLabel(plans);
  return (
    <div className={styles.locked}>
      <EmptyState
        icon={<IoLockClosed />}
        title={unlocks ? `Included in ${unlocks}` : 'Included in a paid plan'}
        description="This tool is part of a plan. Pick one and it opens straight away — everything you have done so far is kept."
        action={(
          <ButtonLink to={plans[0] ? `/pricing?plan=${encodeURIComponent(plans[0])}` : '/pricing'}>
            See the plans
          </ButtonLink>
        )}
        secondaryAction={<ButtonLink variant="secondary" to="/tools">Back to Tools &amp; Games</ButtonLink>}
      />
      {/* Somewhere to go today without a plan (#1130). */}
      <p className={styles.free}>
        <IoDocumentText aria-hidden />
        <span>
          <strong>Past Papers are free.</strong> Practise real exam papers with no plan needed.{' '}
          <Link to="/past-papers">Open Past Papers</Link>
        </span>
      </p>
    </div>
  );
}
