import { useState } from 'react';
import { IoHeart, IoWarning } from 'react-icons/io5';
import { Button, Modal } from '../../../ui';
import { formatDate, formatMoney, freeTrialLabel, intervalSuffix, isActiveFreeTrial } from '../presentation';
import type { BillingOverview } from '../types';
import styles from '../Billing.module.css';

/**
 * Which part of cancelling we are on.
 *
 * `confirm` → are you sure. `offer` → the discount, shown only once they have confirmed, because
 * dangling it in front of somebody who clicked Cancel by accident is a dark pattern. `closed` is
 * both the start and the end.
 */
export type CancelStep = 'closed' | 'confirm' | 'offer';

/**
 * Cancelling, with one chance to change their mind (#780).
 *
 * The rules this screen keeps: cancelling is always reachable in two clicks, the offer is
 * *skipped entirely* when none is configured, and "No thank you" always cancels — it never loops
 * back to another offer. Access runs to the end of the period they have already paid for, and
 * the dialog says the date so nobody cancels expecting an immediate refund.
 *
 * **A trial is a different conversation (#899).** Nothing has been paid, so "the period you have
 * already paid for" is false and frightening, and the retention discount is aimed at a customer
 * who does not exist yet — offering money off a thing they have not bought reads as a trick. On
 * a trial the dialog says what actually happens: access to the end of the trial, no charge, and
 * the card is never taken. Stripe agrees: cancelling sets `cancel_at_period_end`, which during a
 * trial ends the subscription at `trial_end` without raising an invoice.
 */
export function CancelFlow({
  view,
  step,
  onStep,
  onCancel,
  onAcceptOffer,
  busy,
}: {
  view: BillingOverview;
  step: CancelStep;
  onStep: (step: CancelStep) => void;
  onCancel: () => Promise<void>;
  onAcceptOffer: () => Promise<void>;
  busy: boolean;
}) {
  const [working, setWorking] = useState<'cancel' | 'offer' | null>(null);
  const percent = view.offerPercentOff;
  const trialling = isActiveFreeTrial(view);
  const endsOn = formatDate(trialling ? (view.trialEndsAt ?? view.endsAt) : view.endsAt);

  const run = async (which: 'cancel' | 'offer', action: () => Promise<void>) => {
    setWorking(which);
    try {
      await action();
    } finally {
      setWorking(null);
    }
  };

  /** Confirmed: offer the discount if there is one, otherwise cancel there and then. */
  const confirmed = async () => {
    // No discount dangled at somebody mid-trial: they have paid nothing, so there is nothing to
    // win them back from, and a money-off offer here reads as a trick rather than a kindness.
    if (view.offerAvailable && !trialling) {
      onStep('offer');
      return;
    }
    await run('cancel', onCancel);
  };

  return (
    <>
      <Modal
        open={step === 'confirm'}
        onClose={() => onStep('closed')}
        title={trialling ? 'Cancel your free trial?' : 'Are you sure?'}
        description={
          trialling
            ? 'You have not been charged, and you will not be.'
            : 'You can come back at any time, but your learning will pause.'
        }
        // A destructive confirmation should be answered, not dismissed by a stray click.
        closeOnBackdrop={false}
        size="sm"
        footer={
          <div className={styles.dialogActions}>
            <Button type="button" variant="secondary" onClick={() => onStep('closed')} disabled={busy}>
              {trialling ? 'Keep my trial' : 'Keep my membership'}
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={working === 'cancel'}
              onClick={() => void confirmed()}
            >
              {trialling ? 'Yes, end my trial' : 'Yes, cancel'}
            </Button>
          </div>
        }
      >
        <div className={styles.dialogBody}>
          {trialling ? (
            <>
              <p>
                Your {freeTrialLabel(view)} of <strong>{view.planLabel}</strong> runs until{' '}
                <strong>{endsOn}</strong>. Ending it now keeps everything working until then.
              </p>
              <ul className={styles.dialogList}>
                <li>
                  <strong>No payment is taken</strong> — not now, and not when the trial ends
                </li>
                <li>Paid lessons, quizzes and revision tools stop on {endsOn}</li>
                <li>Progress and achievements are kept, ready for when you return</li>
              </ul>
            </>
          ) : (
            <>
              <p>
                If you cancel, <strong>{view.planLabel}</strong> stays available until{' '}
                <strong>{endsOn}</strong> — the end of the period you have already paid for. After
                that:
              </p>
              <ul className={styles.dialogList}>
                <li>Paid lessons, quizzes and revision tools stop</li>
                <li>Progress and achievements are kept, ready for when you return</li>
                <li>You will not be charged again</li>
              </ul>
            </>
          )}
        </div>
      </Modal>

      <Modal
        open={step === 'offer'}
        onClose={() => onStep('closed')}
        title="Before you go — stay for less"
        description="We would rather keep you than lose you."
        closeOnBackdrop={false}
        size="sm"
        footer={
          <div className={styles.dialogActions}>
            <Button
              type="button"
              variant="secondary"
              loading={working === 'cancel'}
              onClick={() => void run('cancel', onCancel)}
            >
              No thank you, cancel
            </Button>
            <Button
              type="button"
              loading={working === 'offer'}
              onClick={() => void run('offer', onAcceptOffer)}
            >
              Apply my discount
            </Button>
          </div>
        }
      >
        <div className={styles.dialogBody}>
          <div className={styles.offerFigure}>
            <span className={styles.offerPercent}>{percent ? `${percent}%` : 'Discount'}</span>
            <span className={styles.offerCaption}>off your next payment</span>
          </div>
          <p>
            Keep <strong>{view.planLabel}</strong>
            {percent && view.listPrice.amount !== null ? (
              <>
                {' '}for{' '}
                <strong>
                  {formatMoney({
                    amount: Math.round(view.listPrice.amount * (1 - percent / 100)),
                    currency: view.listPrice.currency,
                  })}
                  {intervalSuffix(view.interval)}
                </strong>{' '}
                instead of {formatMoney(view.listPrice)}
                {intervalSuffix(view.interval)}.
              </>
            ) : (
              ' at a reduced price.'
            )}
          </p>
          <p>
            <IoHeart aria-hidden /> Nothing else changes — same plan, same access, and you can still
            cancel whenever you like.
          </p>
        </div>
      </Modal>
    </>
  );
}

/** The warning triangle the Cancel button carries, so it never looks like an ordinary action. */
export function CancelIcon() {
  return <IoWarning aria-hidden />;
}
