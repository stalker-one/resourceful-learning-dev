import { useEffect, useState } from 'react';
import {
  IoArrowBack,
  IoCheckmarkCircle,
  IoCloudOfflineOutline,
  IoInformationCircle,
  IoSettingsSharp,
  IoWarning,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { Button, ButtonLink, Card, Toggle, cx } from '../../../ui';
import { useSession } from '../../../core/session';
import { BillingHistory } from '../components/BillingHistory';
import { BillingSkeleton } from '../components/BillingSkeleton';
import { CancelFlow, type CancelStep } from '../components/CancelFlow';
import {
  BenefitsPanel,
  DiscountPanel,
  IntervalPanel,
  ShortcutsPanel,
} from '../components/ControlPanels';
import { PlanCard } from '../components/PlanCard';
import { useBilling } from '../hooks';
import { changePlanPath, freeTrialLabel, isActiveFreeTrial, leadFor } from '../presentation';
import styles from '../Billing.module.css';

/** Child profiles the plan pays for. Only Family Access sells more than one. */
const CHILD_SLOTS: Record<string, number> = { 'family-access': 3 };

/**
 * Subscription & Billing, for whoever is signed in (#780).
 *
 * One page for every role, because a subscription is a subscription whether a parent, a teacher
 * or a school admin bought it — and the differences that do matter are differences in the
 * *account*, not the role: a complimentary membership, a plan an admin granted, a child reading
 * their parent's. Those are what the page branches on.
 *
 * It is reachable without a plan on purpose. The person who most needs a billing page is the one
 * whose payment just failed.
 */
export default function BillingPage() {
  const { user } = useSession();
  const billing = useBilling();
  const { view } = billing;
  const [step, setStep] = useState<CancelStep>('closed');

  // Close the dialogs once an action has landed, so the page underneath is what they read next.
  useEffect(() => {
    if (billing.notice) setStep('closed');
  }, [billing.notice]);

  const backTo = user?.role === 'parent' ? '/parent' : '/settings';
  const backLabel = user?.role === 'parent' ? 'Back to your children' : 'Back to Settings';

  // Shaped like the page rather than a line of text in an empty screen, so nothing jumps when
  // the data lands and the page is never mostly header and footer.
  if (billing.loading) return <BillingSkeleton />;

  if (!view) {
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Subscription &amp; Billing</h1>
        <p className={styles.error} role="alert">
          {billing.error || 'We could not load your billing details. Please try again shortly.'}
        </p>
        <div>
          <Button type="button" onClick={() => void billing.reload()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const childSlots = view.plan ? (CHILD_SLOTS[view.plan] ?? null) : null;
  const changeTo = changePlanPath(user?.role);
  const emptyNote = view.manageable
    ? 'No payments yet. Your first invoice will appear here once it is paid.'
    : view.source === 'complimentary'
      ? 'Nothing has been charged — your membership is free, so there are no invoices.'
      : view.source === 'family'
        ? 'Payments for this plan are on the account that bought it.'
        : 'There are no payments on this account yet.';

  return (
    <div className={styles.page}>
      <Link to={backTo} className={styles.back}>
        <IoArrowBack aria-hidden /> {backLabel}
      </Link>

      <header>
        <h1 className={styles.title}>Subscription &amp; Billing</h1>
        <p className={styles.lead}>{leadFor(view)}</p>
      </header>

      {billing.error ? (
        <p className={styles.error} role="alert">
          {billing.error}
        </p>
      ) : null}

      {billing.notice ? (
        <p className={cx(styles.banner, styles.bannerOk)} role="status">
          <IoCheckmarkCircle className={styles.bannerIcon} aria-hidden />
          <span>{billing.notice}</span>
        </p>
      ) : null}

      {/* Only for a genuine connection failure. A subscription Stripe says does not exist is a
          different thing entirely, and the plan card says so in its own words. */}
      {view.stale ? (
        <p className={cx(styles.banner, styles.bannerWarn)} role="status">
          <IoCloudOfflineOutline className={styles.bannerIcon} aria-hidden />
          <span>
            We could not reach our payment provider just now, so these details may be a little
            behind. Nothing has changed on your account.
          </span>
        </p>
      ) : null}

      {isActiveFreeTrial(view) ? (
        <p className={cx(styles.banner, styles.bannerOk)} role="status">
          <IoInformationCircle className={styles.bannerIcon} aria-hidden />
          <span>
            This account is on a <strong>{freeTrialLabel(view)}</strong>
            {view.trialEndsAt || view.endsAt
              ? <> until {new Date(view.trialEndsAt || view.endsAt || '').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</>
              : null}
            . Premium features are unlocked for the trial — nothing is charged until it ends.
          </span>
        </p>
      ) : view.source === 'detached' ? (
        <p className={cx(styles.banner, styles.bannerWarn)} role="status">
          <IoInformationCircle className={styles.bannerIcon} aria-hidden />
          <span>
            Your access is active, but this membership is no longer linked to a live payment
            profile — <strong>nothing will be charged and it will not renew</strong>. Choose a plan
            to set billing up again whenever you are ready.
          </span>
        </p>
      ) : null}

      <PlanCard
        view={view}
        childCount={null}
        childSlots={childSlots}
        changePlanTo={changeTo}
        renewing={billing.busy}
        onRenewNow={() => void billing.setAutoRenew(true)}
      />

      <div className={styles.pair}>
        <DiscountPanel view={view} />
        <IntervalPanel
          view={view}
          busy={billing.busy}
          onSwitch={(interval) => void billing.switchInterval(interval)}
        />
        <BenefitsPanel view={view} />
        <ShortcutsPanel view={view} role={user?.role} />
      </div>

      <BillingHistory
        invoices={billing.invoices}
        loading={billing.invoicesLoading}
        emptyNote={emptyNote}
      />

      <Card as="section" aria-label="Manage your membership">
        <div className={styles.manageRow}>
          <div className={styles.panelHead}>
            <span className={cx(styles.panelIcon, styles.iconCard)} aria-hidden>
              <IoSettingsSharp />
            </span>
            <div>
              <h2 className={styles.panelTitle}>Manage your membership</h2>
              {/* Not `view.notice` again — the lead at the top of the page already says it, and
                  the same sentence twice reads like a mistake. */}
              <p className={styles.panelSub}>
                {isActiveFreeTrial(view)
                  ? 'Subscribe before the trial ends to keep premium access.'
                  : view.manageable
                    ? 'Change your plan or cancel whenever you like.'
                    : view.source === 'family'
                      ? 'Ask the grown-up who set up your account to make changes.'
                      : view.source === 'complimentary'
                        ? 'There is nothing to pay and nothing to cancel.'
                        : 'Get in touch if you need this changed.'}
              </p>
            </div>
          </div>
          <div className={styles.manageButtons}>
            <ButtonLink to={changeTo} variant="secondary">
              {view.hasPlan ? 'Change plan' : 'Choose a plan'}
            </ButtonLink>
            {view.manageable && !view.cancelAtPeriodEnd ? (
              <Button
                type="button"
                variant="danger"
                leadingIcon={<IoWarning aria-hidden />}
                onClick={() => setStep('confirm')}
                disabled={billing.busy}
              >
                Cancel membership
              </Button>
            ) : null}
          </div>
        </div>

        {view.manageable ? (
          <div className={styles.renewToggle}>
            <Toggle
              label="Automatic renewal"
              hint={
                view.autoRenew
                  ? 'Your membership renews itself so your learning never stops.'
                  : 'Your membership will not renew. Turn this back on to keep it.'
              }
              checked={view.autoRenew}
              disabled={billing.busy}
              onChange={(next) => void billing.setAutoRenew(next)}
            />
          </div>
        ) : null}
      </Card>

      <CancelFlow
        view={view}
        step={step}
        onStep={setStep}
        busy={billing.busy}
        onCancel={async () => {
          await billing.cancel();
        }}
        onAcceptOffer={async () => {
          await billing.acceptOffer();
        }}
      />
    </div>
  );
}
