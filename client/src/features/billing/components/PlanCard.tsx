import {
  IoAlertCircle,
  IoCalendarClear,
  IoCheckmarkCircle,
  IoDiamond,
  IoPeople,
  IoPricetag,
  IoRepeat,
  IoTime,
} from 'react-icons/io5';
import { Badge, Button, ButtonLink, Card, cx } from '../../../ui';
import {
  formatDate,
  formatMoney,
  intervalLabel,
  intervalSuffix,
  nextDateLabel,
  nextDateValue,
  showsListPrice,
  statusChip,
  type StatusTone,
} from '../presentation';
import type { BillingOverview } from '../types';
import styles from '../Billing.module.css';

const TONE_TO_BADGE = {
  ok: 'success',
  warn: 'warn',
  bad: 'danger',
  muted: 'neutral',
} as const satisfies Record<StatusTone, 'success' | 'warn' | 'danger' | 'neutral'>;

function Fact({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className={styles.fact}>
      <span className={styles.factIcon} aria-hidden>
        {icon}
      </span>
      <div>
        <p className={styles.factLabel}>{label}</p>
        <p className={styles.factValue}>{children}</p>
      </div>
    </div>
  );
}

/**
 * The plan, its dates and what it costs — the four things somebody opens this page to read.
 *
 * The price shown is what they will actually be charged. Where a discount makes that differ from
 * the list price, the list price is struck through beside it rather than hidden: a member on
 * 100% off should be able to see what the plan is worth, and a member on a campaign discount
 * should be able to see what it goes back to.
 */
export function PlanCard({
  view,
  childCount,
  childSlots,
  changePlanTo,
  onRenewNow,
  renewing,
}: {
  view: BillingOverview;
  childCount: number | null;
  childSlots: number | null;
  changePlanTo: string;
  onRenewNow: () => void;
  renewing: boolean;
}) {
  const chip = statusChip(view);
  const lapsed = !view.hasPlan && view.source !== 'none';
  const payLabel = view.interval === 'one-time' ? 'Paid' : 'You pay';

  return (
    <Card className={styles.planCard} as="section" aria-label="Your plan">
      <div className={styles.planTop}>
        <div className={styles.planIdentity}>
          <span className={styles.planGem} aria-hidden>
            <IoDiamond />
          </span>
          <div>
            <h2 className={styles.planName}>
              {view.planLabel}
              <Badge tone={TONE_TO_BADGE[chip.tone]} dot>
                {chip.label}
              </Badge>
            </h2>
            <p className={styles.planSub}>
              {view.subject
                ? `${view.subject.charAt(0).toUpperCase()}${view.subject.slice(1)} only`
                : view.planLabel === 'Family Access'
                  ? 'Full access for up to 3 child profiles'
                  : 'Your Resourceful Learning membership'}
            </p>
          </div>
        </div>
        <div className={styles.planActions}>
          <ButtonLink to={changePlanTo} variant={view.hasPlan ? 'secondary' : 'primary'}>
            {view.hasPlan ? 'Change plan' : 'Choose a plan'}
          </ButtonLink>
          {/* Renewing a plan that is still running is turning renewal back on; a lapsed one has
              to go back through checkout, which is the page `changePlanTo` points at. */}
          {view.manageable && view.cancelAtPeriodEnd ? (
            <Button type="button" onClick={onRenewNow} loading={renewing}>
              Renew now
            </Button>
          ) : null}
        </div>
      </div>

      {view.cancelAtPeriodEnd ? (
        <p className={cx(styles.banner, styles.bannerWarn)}>
          <IoTime className={styles.bannerIcon} aria-hidden />
          <span>
            Your membership ends on <strong>{formatDate(view.endsAt)}</strong>. You keep everything
            until then, and <strong>Renew now</strong> puts it back exactly as it was.
          </span>
        </p>
      ) : null}

      {view.status === 'past_due' ? (
        <p className={cx(styles.banner, styles.bannerBad)}>
          <IoAlertCircle className={styles.bannerIcon} aria-hidden />
          <span>Your last payment did not go through. Update your card to keep your access.</span>
        </p>
      ) : null}

      {view.discount && !view.cancelAtPeriodEnd ? (
        <p className={cx(styles.banner, styles.bannerOk)}>
          <IoCheckmarkCircle className={styles.bannerIcon} aria-hidden />
          <span>
            Your {view.discount.percentOff !== null ? `${view.discount.percentOff}% ` : ''}discount is
            active. You are currently paying <strong>{formatMoney(view.nextPayment)}</strong>
            {intervalSuffix(view.interval)}.
          </span>
        </p>
      ) : null}

      {lapsed ? (
        <p className={cx(styles.banner, styles.bannerWarn)}>
          <IoAlertCircle className={styles.bannerIcon} aria-hidden />
          <span>This plan is no longer active. Choose a plan to pick up where you left off.</span>
        </p>
      ) : null}

      <div className={styles.facts}>
        {childSlots !== null ? (
          <Fact icon={<IoPeople />} label="Child profiles">
            {childCount ?? 0} of {childSlots}
          </Fact>
        ) : (
          <Fact icon={<IoRepeat />} label="Billing">
            {intervalLabel(view.interval)}
          </Fact>
        )}

        <Fact icon={<IoCalendarClear />} label={nextDateLabel(view)}>
          {nextDateValue(view)}
        </Fact>

        <Fact icon={<IoPricetag />} label="Regular price">
          {formatMoney(view.listPrice)}
          {view.listPrice.amount === null ? '' : intervalSuffix(view.interval)}
        </Fact>

        <Fact icon={<IoTime />} label={payLabel}>
          {showsListPrice(view) ? (
            <span className={styles.strike}>
              {formatMoney(view.listPrice)}
              {intervalSuffix(view.interval)}
            </span>
          ) : null}
          {formatMoney(view.nextPayment)}
          {view.nextPayment.amount === null ? '' : intervalSuffix(view.interval)}
        </Fact>
      </div>
    </Card>
  );
}
