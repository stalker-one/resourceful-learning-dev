import { Link } from 'react-router-dom';
import { FaCrown } from 'react-icons/fa6';
import { IoArrowForward, IoCheckmarkCircle, IoGameController, IoStatsChart } from 'react-icons/io5';
import { TbTargetArrow } from 'react-icons/tb';
import { useSubscription } from '../SubscriptionGuard';
import { TRIAL_PLAN_PATH, trialOnOffer, useTrialDays } from './trial';
import styles from './TrialBanner.module.css';

const HIGHLIGHTS = [
  { icon: TbTargetArrow, label: 'Build confidence', tone: styles.tonePink },
  { icon: IoStatsChart, label: 'Track real progress', tone: styles.toneViolet },
  { icon: IoGameController, label: 'Learn with games', tone: styles.toneBlue },
];

/**
 * "Try Premium Free for 30 Days", under the home page hero (#1075); the length is the server's (#1305). Only shown while a trial is
 * on offer: not to subscribers, not to staff with full access, not to an account that has used
 * its trial — and nothing at all until the check has answered, so it never flashes.
 */
export function TrialBanner() {
  const { loading, hasAccess, subscription } = useSubscription();
  const days = useTrialDays();
  if (loading || hasAccess || !trialOnOffer(subscription)) return null;

  return (
    <section className={styles.band} aria-labelledby="trial-banner-title">
      <div className={styles.card}>
        <img
          className={styles.art}
          src="/images/7-day-trial.png"
          alt=""
          aria-hidden
          loading="lazy"
          width={1717}
          height={916}
        />
        <div className={styles.copy}>
          <h2 id="trial-banner-title" className={styles.title}>
            Try Premium Free for <span className={styles.days}>{days} Days</span>
          </h2>
          <p className={styles.text}>
            Unlock full access to lessons, practice, revision and fun learning games (e.g. Family
            Party Games) — no commitment, cancel anytime.
          </p>
        </div>
        <ul className={styles.highlights}>
          {HIGHLIGHTS.map(({ icon: Icon, label, tone }) => (
            <li key={label}>
              <span className={`${styles.highlightIcon} ${tone}`} aria-hidden>
                <Icon />
              </span>
              {label}
            </li>
          ))}
        </ul>
        <div className={styles.cta}>
          <Link to={TRIAL_PLAN_PATH} className={styles.button}>
            <FaCrown aria-hidden className={styles.crown} />
            Start {days}-Day Free Trial
            <IoArrowForward aria-hidden />
          </Link>
          <p className={styles.trust}>
            <IoCheckmarkCircle aria-hidden />
            Trusted by thousands of learners &amp; parents
          </p>
        </div>
      </div>
    </section>
  );
}
