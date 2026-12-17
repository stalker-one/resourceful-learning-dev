import {
  IoCheckmarkCircle,
  IoGift,
  IoInformationCircle,
  IoNotificationsOutline,
  IoPeopleOutline,
  IoRepeat,
  IoSparkles,
  IoSwapHorizontal,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { Button, Card, cx } from '../../../ui';
import {
  benefitsFor,
  discountValue,
  formatDate,
  formatMoney,
  intervalLabel,
  intervalOffer,
  intervalSuffix,
} from '../presentation';
import type { BillingOverview } from '../types';
import styles from '../Billing.module.css';

/** The discount running on the membership, if there is one. */
export function DiscountPanel({ view }: { view: BillingOverview }) {
  if (!view.discount) return null;
  return (
    <Card as="section" aria-label="Your membership discount">
      <div className={styles.panelHead}>
        <span className={cx(styles.panelIcon, styles.iconGift)} aria-hidden>
          <IoGift />
        </span>
        <div>
          <h2 className={styles.panelTitle}>Your membership discount</h2>
          <p className={styles.panelSub}>
            {view.discount.percentOff !== null
              ? `${view.discount.percentOff}% off ${view.planLabel}`
              : view.discount.name}
          </p>
        </div>
      </div>
      <dl className={styles.rows}>
        <div className={styles.row}>
          <dt className={styles.rowLabel}>Discount</dt>
          <dd className={styles.rowValue}>{discountValue(view.discount)}</dd>
        </div>
        <div className={styles.row}>
          <dt className={styles.rowLabel}>Valid until</dt>
          {/* A coupon with no end is "No expiry" rather than a blank somebody has to interpret. */}
          <dd className={styles.rowValue}>
            {view.discount.validUntil ? formatDate(view.discount.validUntil) : 'No expiry'}
          </dd>
        </div>
        <div className={styles.row}>
          <dt className={styles.rowLabel}>Renewal price</dt>
          <dd className={styles.rowValue}>
            {formatMoney(view.nextPayment)}
            {view.nextPayment.amount === null ? '' : intervalSuffix(view.interval)}
          </dd>
        </div>
      </dl>
      <p className={styles.note}>Your discount is applied to your subscription automatically.</p>
    </Card>
  );
}

/**
 * What they are actually paying for.
 *
 * "£15.99 a month" on its own is a number to resent. The list of what it buys is the other half
 * of the same fact, and it is the cheapest retention there is.
 */
export function BenefitsPanel({ view }: { view: BillingOverview }) {
  const benefits = benefitsFor(view.plan);
  if (benefits.length === 0) return null;
  return (
    <Card as="section" aria-label="What your plan includes">
      <div className={styles.panelHead}>
        <span className={cx(styles.panelIcon, styles.iconSpark)} aria-hidden>
          <IoSparkles />
        </span>
        <div>
          <h2 className={styles.panelTitle}>What’s included</h2>
          <p className={styles.panelSub}>Everything {view.planLabel} gives you.</p>
        </div>
      </div>
      <ul className={styles.benefits}>
        {benefits.map((benefit) => (
          <li key={benefit}>
            <IoCheckmarkCircle className={styles.benefitIcon} aria-hidden />
            {benefit}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * Billing period, monthly ↔ yearly.
 *
 * Only drawn when the other price actually exists and the swap is real, so a monthly-only plan
 * never shows a button that cannot work. The saving is worked out over a year by the server, so
 * "save 33%" means what a customer thinks it means rather than comparing a month to a year.
 */
export function IntervalPanel({
  view,
  onSwitch,
  busy,
}: {
  view: BillingOverview;
  onSwitch: (interval: 'monthly' | 'yearly') => void;
  busy: boolean;
}) {
  if (!view.manageable || !view.altInterval || !view.altPrice) return null;
  return (
    <Card as="section" aria-label="Billing period">
      <div className={styles.panelHead}>
        <span className={cx(styles.panelIcon, styles.iconSwap)} aria-hidden>
          <IoSwapHorizontal />
        </span>
        <div>
          <h2 className={styles.panelTitle}>Billing period</h2>
          <p className={styles.panelSub}>
            Currently {intervalLabel(view.interval).toLowerCase()}, at {formatMoney(view.nextPayment)}
            {intervalSuffix(view.interval)}.
          </p>
        </div>
      </div>
      <p className={styles.note}>{intervalOffer(view)}</p>
      <div className={styles.panelActions}>
        <Button
          type="button"
          variant="secondary"
          leadingIcon={<IoRepeat aria-hidden />}
          loading={busy}
          onClick={() => onSwitch(view.altInterval as 'monthly' | 'yearly')}
        >
          Switch to {view.altInterval}
        </Button>
      </div>
      <p className={styles.note}>
        You are charged the difference for the rest of this period, not a whole new one.
      </p>
    </Card>
  );
}

/** The things a member might want next that live elsewhere in the product. */
export function ShortcutsPanel({ view, role }: { view: BillingOverview; role?: string | null }) {
  const family = view.plan === 'family-access';
  return (
    <Card as="section" aria-label="More options">
      <div className={styles.panelHead}>
        <span className={cx(styles.panelIcon, styles.iconCard)} aria-hidden>
          <IoInformationCircle />
        </span>
        <div>
          <h2 className={styles.panelTitle}>More options</h2>
          <p className={styles.panelSub}>Other things you can change from here.</p>
        </div>
      </div>
      <ul className={styles.shortcuts}>
        {family && role === 'parent' ? (
          <li>
            <Link to="/parent">
              <IoPeopleOutline aria-hidden /> Manage child profiles
            </Link>
            <span>Add, remove or update the children on this plan.</span>
          </li>
        ) : null}
        <li>
          <Link to="/settings/notifications">
            <IoNotificationsOutline aria-hidden /> Payment and renewal reminders
          </Link>
          <span>Choose what we email you before a payment is taken.</span>
        </li>
        <li>
          <Link to="/settings/account">
            <IoInformationCircle aria-hidden /> Billing contact details
          </Link>
          <span>The name and email your invoices and receipts are sent to.</span>
        </li>
      </ul>
    </Card>
  );
}
