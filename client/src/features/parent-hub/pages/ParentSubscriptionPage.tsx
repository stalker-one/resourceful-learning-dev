import { useEffect, useMemo, useState } from 'react';
import {
  IoArrowBack,
  IoCheckmarkCircle,
  IoLockClosed,
  IoPeopleOutline,
  IoRefreshCircleOutline,
  IoShieldCheckmark,
} from 'react-icons/io5';
import { Link, useSearchParams } from 'react-router-dom';
import { MARKETING_IMAGES } from '../../../utils/marketingImages.js';
import { changeBillingPlan, createCheckoutSession, getSubscriptionStatus } from '../../../utils/api.js';
import { Button, ButtonLink } from '../../../ui';
import { useChildren, browser } from '../hooks';
import { ParentGuard } from '../components/ParentGuard';
import { SubscriptionSkeleton } from '../components/SubscriptionSkeleton';
import {
  formatGbp,
  monthlyEquivalent,
  PARENT_CHECKOUT_PLANS,
  PARENT_PLAN_ORDER,
  RECOMMENDED_PLAN,
  type BillingInterval,
  type ParentCheckoutPlan,
  yearlySavingsPct,
  childSlotsForPlan,
} from '../subscriptionPlans';
import hubStyles from '../components/ParentHub.module.css';
import styles from '../components/ParentSubscription.module.css';

type SubscriptionPayload = {
  hasActiveSubscription?: boolean;
  plan?: string | null;
  expiresAt?: string | null;
  subscription?: {
    billing?: string;
    currentPeriodEnd?: string | null;
    status?: string;
    cancelAtPeriodEnd?: boolean;
  } | null;
};

const PLAN_LABELS: Record<string, string> = {
  'family-access': 'Family Access',
  'full-access': 'Full Access',
  'one-subject': 'One Subject',
};

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function planLabelFallback(plan?: string | null): string {
  if (!plan) return 'Subscription';
  return plan.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function SubscriptionContent() {
  const [searchParams] = useSearchParams();
  const children = useChildren();
  const childCount = children.data?.length ?? 0;

  const [status, setStatus] = useState<SubscriptionPayload | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [plan, setPlan] = useState<ParentCheckoutPlan>(RECOMMENDED_PLAN);
  /** One Subject needs one; the other plans ignore it. */
  const [subject, setSubject] = useState<'maths' | 'science'>('maths');
  const [billing, setBilling] = useState<BillingInterval>('yearly');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    getSubscriptionStatus()
      .then((payload: SubscriptionPayload) => {
        if (!cancelled) setStatus(payload);
      })
      .catch(() => {
        if (!cancelled) setStatus(null);
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (searchParams.get('cancelled') === 'true') {
      setError('Payment was cancelled. You can try again when you are ready.');
    }
  }, [searchParams]);

  const active = Boolean(status?.hasActiveSubscription);
  const selected = PARENT_CHECKOUT_PLANS[plan];
  const savings = yearlySavingsPct(selected.monthly, selected.yearly);

  /** They already hold exactly what the picker is offering, so there is nothing to buy. */
  const onThisPlan = active && status?.plan === plan && status?.subscription?.billing === billing;
  /** An existing member moving to something else: a swap, not a purchase. */
  const switching = active && !onThisPlan;

  const totalToday = useMemo(() => {
    if (billing === 'yearly') {
      return { amount: selected.yearly, period: 'year' as const };
    }
    return { amount: selected.monthly, period: 'month' as const };
  }, [billing, selected.monthly, selected.yearly]);

  /** Send a brand-new subscriber to Stripe's page. */
  const goToCheckout = async () => {
    const result = (await createCheckoutSession({
      plan,
      billing,
      // Sent only where it means something. The server refuses One Subject without it.
      subject: plan === 'one-subject' ? subject : null,
    })) as { url?: string };
    if (result?.url) {
      browser.assign(result.url);
      return;
    }
    setError('Could not start checkout. Please try again.');
  };

  /**
   * Buy a plan, or move to one (#788).
   *
   * An existing member does **not** go through Checkout again — that would create a second
   * subscription in Stripe and bill them twice. Their subscription's price is swapped instead,
   * prorated, which is what "Change plan" has to mean once they already have one.
   *
   * The exception is a membership Stripe no longer has (the detached case from #780): there is
   * nothing to swap, the server says so with `NEEDS_CHECKOUT`, and buying afresh is correct.
   */
  const startCheckout = async () => {
    setError('');
    setNotice('');
    setCheckoutLoading(true);
    try {
      if (active) {
        try {
          await changeBillingPlan({
            plan,
            billing,
            subject: plan === 'one-subject' ? subject : null,
          });
          setNotice(
            `You are now on ${selected.name}, billed ${billing}. Only the difference for the rest of this period has been charged.`,
          );
          const refreshed = (await getSubscriptionStatus()) as SubscriptionPayload;
          setStatus(refreshed);
          return;
        } catch (err: unknown) {
          const code = (err as { code?: string })?.code;
          if (code !== 'NEEDS_CHECKOUT') throw err;
          // Falls through: there is no live subscription to move, so buy one.
        }
      }
      await goToCheckout();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not start checkout. Please try again.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  const currentPlanLabel = PLAN_LABELS[status?.plan ?? ''] ?? planLabelFallback(status?.plan);
  const billingLabel = status?.subscription?.billing === 'yearly' ? 'Yearly' : 'Monthly';
  const nextPayment = status?.subscription?.currentPeriodEnd ?? status?.expiresAt;
  const childSlots = childSlotsForPlan(status?.plan);

  // The hero's own words depend on whether they already have a plan, so the whole page waits
  // rather than printing "Upgrade your plan" at somebody who is already on one and swapping it a
  // second later. Until then it is the page's shape, not an empty band between header and footer.
  if (statusLoading) return <SubscriptionSkeleton />;

  return (
    <div className={`${hubStyles.page} ${styles.page}`}>
      <Link to="/parent" className={`${hubStyles.back} ${styles.backLink}`}>
        <IoArrowBack aria-hidden /> Back to your children
      </Link>

      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>{active ? 'Your membership' : 'Upgrade your plan'}</p>
          <h1 className={styles.title}>
            {active
              ? 'Change your plan'
              : 'Give your children the best learning experience.'}
          </h1>
          <p className={styles.lead}>
            {active
              ? 'Move to a different plan whenever you like. Invoices, renewal and cancelling live in Subscription & Billing.'
              : 'Choose a plan that works for your family. You can add child profiles from your Parent Hub at any time.'}
          </p>
        </div>
        <img
          className={styles.heroArt}
          src={MARKETING_IMAGES.parentStudent}
          alt=""
        />
      </header>

      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}

      <>
          {/*
            * The plans are shown whether or not they already have one (#780).
            *
            * This page used to swap itself for a summary panel and a button out to Stripe once a
            * member was active — which made "Change plan", the one link that exists to bring them
            * here, a dead end. Managing an existing plan is `/billing`'s job now; this page's job
            * is choosing one, and somebody upgrading from Full Access to Family Access needs the
            * cards exactly as much as a newcomer does.
            */}
          {active ? (
            <section className={styles.managePanel} aria-label="Current subscription">
              <div>
                <p className={styles.eyebrow}>Current plan</p>
                <h2 className={styles.manageTitle}>{currentPlanLabel}</h2>
              </div>
              <div className={styles.manageMeta}>
                <p className={styles.manageMetaItem}>
                  Billing: <strong>{billingLabel}</strong>
                </p>
                <p className={styles.manageMetaItem}>
                  Next payment: <strong>{formatDate(nextPayment)}</strong>
                </p>
                <p className={styles.manageMetaItem}>
                  Child profiles:{' '}
                  <strong>
                    {childCount} of {childSlots}
                  </strong>
                  {childSlots === 1 ? '. Upgrade to Family Access to add another child.' : '.'}
                </p>
              </div>
              {status?.subscription?.cancelAtPeriodEnd ? (
                <p className={styles.lead}>
                  Your subscription will end after the current billing period.
                </p>
              ) : null}
              <ButtonLink to="/billing" variant="secondary">
                Manage billing and invoices
              </ButtonLink>
            </section>
          ) : null}

          {/* Interval first, then every plan re-priced by it. Asking which plan before showing a
              price made a parent choose blind and discover the number afterwards (#780). */}
          {/* Interval first, then every plan re-priced by it. Asking which plan before showing a
              price made a parent choose blind and discover the number afterwards (#780). */}
          <div className={styles.intervalBar} role="radiogroup" aria-label="Billing period">
            {(['monthly', 'yearly'] as const).map((interval) => (
              <button
                key={interval}
                type="button"
                role="radio"
                aria-checked={billing === interval}
                className={billing === interval ? styles.intervalBtnActive : styles.intervalBtn}
                onClick={() => setBilling(interval)}
              >
                {interval === 'yearly' ? 'Yearly' : 'Monthly'}
                {interval === 'yearly' && savings > 0 ? (
                  <span className={styles.saveTag}>Save {savings}%</span>
                ) : null}
              </button>
            ))}
          </div>

          <div className={styles.planGrid} role="radiogroup" aria-label="Choose a plan">
            {PARENT_PLAN_ORDER.map((id) => {
              const option = PARENT_CHECKOUT_PLANS[id];
              const price = billing === 'yearly' ? option.yearly : option.monthly;
              const chosen = plan === id;
              return (
                <div
                  key={id}
                  role="radio"
                  tabIndex={0}
                  aria-checked={chosen}
                  aria-label={option.name}
                  className={chosen ? styles.planCardSelected : styles.planCard}
                  onClick={() => setPlan(id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setPlan(id);
                    }
                  }}
                >
                  <div className={styles.planCardHead}>
                    <div>
                      <p className={styles.planCardName}>{option.name}</p>
                      <p className={styles.planCardTagline}>{option.tagline}</p>
                    </div>
                    {/* The plan they are on is labelled rather than sold back to them (#788). */}
                    {status?.plan === id ? (
                      <span className={styles.planCardCurrent}>Current plan</span>
                    ) : id === RECOMMENDED_PLAN ? (
                      <span className={styles.planBadge}>Most popular</span>
                    ) : null}
                  </div>

                  <div>
                    <p className={styles.planCardPrice}>
                      {formatGbp(price)}
                      <span className={styles.planCardPer}>
                        {billing === 'yearly' ? ' per year' : ' per month'}
                      </span>
                    </p>
                    {billing === 'yearly' ? (
                      <p className={styles.planCardEquiv}>
                        {formatGbp(Number(monthlyEquivalent(price)))} per month, billed once a year
                      </p>
                    ) : (
                      <p className={styles.planCardEquiv}>Billed every month</p>
                    )}
                  </div>

                  <ul className={styles.planCardFeatures}>
                    {option.features.map((feature) => (
                      <li key={feature}>
                        <IoCheckmarkCircle className={styles.featureIcon} aria-hidden />
                        {feature}
                      </li>
                    ))}
                  </ul>

                  {/* One Subject is bought for a subject, and the server refuses it without one,
                      so the card asks here rather than failing at checkout. */}
                  {option.needsSubject && chosen ? (
                    <div className={styles.subjectRow}>
                      <span className={styles.subjectLabel}>Which subject?</span>
                      {(['maths', 'science'] as const).map((value) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={subject === value}
                          className={subject === value ? styles.subjectBtnActive : styles.subjectBtn}
                          onClick={(event) => {
                            event.stopPropagation();
                            setSubject(value);
                          }}
                        >
                          {value === 'maths' ? 'Maths' : 'Science'}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className={styles.slotsNote}>
            <p className={styles.slotsCopy}>
              <strong>
                {plan === 'family-access'
                  ? `Includes up to ${selected.childSlots} child profiles`
                  : 'Includes access for one learner'}
              </strong>
              {childCount > 0
                ? `You already have ${childCount} child profile${childCount === 1 ? '' : 's'} linked.`
                : 'Add children from your Parent Hub after checkout.'}
            </p>
            <ButtonLink to="/parent" variant="secondary">
              Manage children
            </ButtonLink>
          </div>

          <div className={styles.checkoutBar}>
            <div>
              {/* An existing member is not paying a whole period today — they pay the difference,
                  so calling it "Total today" would be a number they never see (#788). */}
              <p className={styles.totalLabel}>{onThisPlan ? 'Your plan' : switching ? 'New price' : 'Total today'}</p>
              <p className={styles.totalValue}>
                {formatGbp(totalToday.amount)} per {totalToday.period}
              </p>
              <p className={styles.totalHint}>
                {selected.name} · {billing === 'yearly' ? 'Yearly billing' : 'Monthly billing'}
                {switching ? ' · you pay only the difference for the rest of this period' : ''}
              </p>
            </div>
            <div className={styles.checkoutActions}>
              <Button
                type="button"
                loading={checkoutLoading}
                disabled={onThisPlan}
                onClick={() => void startCheckout()}
              >
                {onThisPlan ? 'This is your plan' : switching ? `Switch to ${selected.name}` : 'Continue to payment →'}
              </Button>
              <p className={styles.secureNote}>
                <IoLockClosed aria-hidden />{' '}
                {switching ? 'Your card on file is used' : 'Secure payment with Stripe'}
              </p>
            </div>
          </div>

          <div className={styles.trustRow}>
            <div className={styles.trustItem}>
              <IoShieldCheckmark className={styles.trustIconGreen} aria-hidden />
              <div>
                <p className={styles.trustTitle}>Safe and secure payment</p>
                <p className={styles.trustText}>Your information is protected</p>
              </div>
            </div>
            <div className={styles.trustItem}>
              <IoRefreshCircleOutline className={styles.trustIconBlue} aria-hidden />
              <div>
                <p className={styles.trustTitle}>Cancel anytime</p>
                <p className={styles.trustText}>No long-term commitment</p>
              </div>
            </div>
            <div className={styles.trustItem}>
              <IoPeopleOutline className={styles.trustIconViolet} aria-hidden />
              <div>
                <p className={styles.trustTitle}>
                  {plan === 'family-access' ? 'Manage all your children' : 'One child profile'}
                </p>
                <p className={styles.trustText}>
                  {plan === 'family-access'
                    ? 'Add or update profiles whenever you need'
                    : 'A second child needs Family Access'}
                </p>
              </div>
            </div>
          </div>
        </>
    </div>
  );
}

export default function ParentSubscriptionPage() {
  return (
    <ParentGuard>
      <SubscriptionContent />
    </ParentGuard>
  );
}
