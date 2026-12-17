import {
  IoCalendarOutline,
  IoPeopleOutline,
  IoSettingsOutline,
  IoDiamondOutline,
} from 'react-icons/io5';
import { ButtonLink } from '../../../ui';
import { useSubscriptionStatus } from '../hooks';
import { childSlotsForPlan, formatGbp, PARENT_CHECKOUT_PLANS } from '../subscriptionPlans';
import styles from './ParentHub.module.css';

const PLAN_LABELS: Record<string, string> = {
  'family-access': 'Family Access',
  'full-access': 'Full Access',
  'one-subject': 'One Subject',
};

const PLAN_PRICE: Record<string, { monthly: string; yearly: string }> = {
  'family-access': {
    monthly: `${formatGbp(PARENT_CHECKOUT_PLANS['family-access'].monthly)} / month`,
    yearly: `${formatGbp(PARENT_CHECKOUT_PLANS['family-access'].yearly)} / year`,
  },
  'full-access': {
    monthly: `${formatGbp(PARENT_CHECKOUT_PLANS['full-access'].monthly)} / month`,
    yearly: `${formatGbp(PARENT_CHECKOUT_PLANS['full-access'].yearly)} / year`,
  },
  'one-subject': { monthly: '£6.99 / month', yearly: '£69.99 / year' },
};

function planLabel(plan?: string | null): string {
  if (!plan) return 'Subscription';
  return PLAN_LABELS[plan] ?? plan.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function priceLabel(plan?: string | null, billing?: string): string {
  if (!plan) return '';
  const prices = PLAN_PRICE[plan];
  if (!prices) return '';
  return billing === 'yearly' ? prices.yearly : prices.monthly;
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function MembershipCard({ childCount }: { childCount: number }) {
  const subscription = useSubscriptionStatus();
  const status = subscription.data;
  const planKnown = subscription.isSuccess;
  const plan = status?.plan ?? null;
  const slots = childSlotsForPlan(plan);
  const active = Boolean(status?.hasActiveSubscription);
  const billing = status?.subscription?.billing;
  const nextPayment = status?.subscription?.currentPeriodEnd ?? status?.expiresAt;

  return (
    <section className={styles.membership} aria-label="Your membership">
      <div className={styles.membershipLead}>
        <span className={styles.membershipCrown} aria-hidden>
          <IoDiamondOutline />
        </span>
        <div>
          <p className={styles.membershipEyebrow}>Your membership</p>
          <div className={styles.membershipTitleRow}>
            <h2 className={styles.membershipTitle}>{planLabel(plan)}</h2>
            <span className={active ? styles.badgeActive : styles.badgeInactive}>
              {active ? 'Active' : 'Inactive'}
            </span>
          </div>
          <p className={styles.membershipPrice}>{priceLabel(plan, billing)}</p>
        </div>
      </div>

      <div className={styles.membershipMeta}>
        <p className={styles.membershipMetaItem}>
          <IoPeopleOutline aria-hidden />
          <span>
            <strong>
              {planKnown ? `${childCount} of ${slots}` : '…'}
            </strong>{' '}
            Child profiles used
          </span>
        </p>
        <p className={styles.membershipMetaItem}>
          <IoCalendarOutline aria-hidden />
          <span>
            <strong>{formatDate(nextPayment)}</strong> Next payment
          </span>
        </p>
      </div>

      {active ? (
        <ButtonLink to="/parent/subscription" leadingIcon={<IoSettingsOutline aria-hidden />}>
          Manage membership
        </ButtonLink>
      ) : (
        <ButtonLink to="/parent/subscription" leadingIcon={<IoDiamondOutline aria-hidden />}>
          Unlock Premium
        </ButtonLink>
      )}
    </section>
  );
}
