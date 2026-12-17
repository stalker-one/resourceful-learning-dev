import { Link } from 'react-router-dom';
import { FaCrown } from 'react-icons/fa6';
import {
  IoArrowForward,
  IoCardOutline,
  IoCheckmark,
  IoFlashOutline,
  IoGameController,
  IoLayersOutline,
  IoShieldCheckmarkOutline,
} from 'react-icons/io5';
import { TRIAL_PLAN_PATH, useTrialDays } from './trial';
import styles from './UnlockPremium.module.css';

const FEATURES_LEFT = [
  'Unlimited access to all lessons',
  'SkillQuest learning journeys',
  'Points, trophies & leaderboards',
];

const FEATURES_RIGHT = [
  'Quizzes & practice worksheets',
  'Progress tracking & analytics',
  'Revision tools & AI quizzes',
];

type UnlockPremiumProps = {
  /** Set when the learner has a One Subject plan and opened a page in another subject. */
  wrongSubject?: { subject: string } | null;
  /** Whether the free trial is still on offer (no plan and the trial not yet used). */
  trialAvailable: boolean;
};

function Check() {
  return (
    <span className={styles.check} aria-hidden>
      <IoCheckmark />
    </span>
  );
}

/**
 * The Unlock Premium page every premium route shows to someone without the plan for it (#1075).
 * Background and illustration are `/images/unlock-premium.png`; on a phone the illustration is
 * cropped out of the same file and sits above the feature card.
 */
export function UnlockPremium({ wrongSubject = null, trialAvailable }: UnlockPremiumProps) {
  const trialDays = useTrialDays();
  const benefits = [
    trialAvailable
      ? { icon: IoFlashOutline, title: `Try it free for ${trialDays} days`, text: 'Explore all premium features' }
      : { icon: IoLayersOutline, title: 'Every subject, one plan', text: 'Maths, English, Science and more' },
    { icon: IoCardOutline, title: 'No commitment', text: 'Cancel anytime' },
    { icon: IoShieldCheckmarkOutline, title: 'Secure & hassle-free', text: 'Your data is always safe' },
  ];

  const primaryLabel = trialAvailable
    ? 'Start Free Trial'
    : wrongSubject
      ? 'Upgrade to Full Access'
      : 'Choose your plan';

  return (
    <section className={styles.page} aria-labelledby="unlock-premium-title">
      <div className={styles.inner}>
        <header className={styles.head}>
          <span className={styles.crown} aria-hidden>
            <FaCrown />
          </span>
          <h1 id="unlock-premium-title" className={styles.title}>
            {wrongSubject ? (
              'Upgrade your plan'
            ) : (
              <>
                Unlock the <span className={styles.highlight}>Full Learning</span> Experience
              </>
            )}
          </h1>
          {wrongSubject ? (
            <p className={styles.lede}>
              Your current plan only includes {wrongSubject.subject}. Upgrade to{' '}
              <strong>Full Access</strong> to unlock every subject.
            </p>
          ) : (
            <p className={styles.lede}>
              Get everything you need to <strong>create</strong>, <strong>teach</strong>,{' '}
              <strong>play</strong> and <strong>track</strong> progress — all in one place.
            </p>
          )}
        </header>

        <div className={styles.stage}>
          <div className={styles.art} aria-hidden />
          <div className={styles.features}>
            <h2 className={styles.featuresTitle}>What you&rsquo;ll get with a subscription</h2>
            <div className={styles.featureCols}>
              <ul className={styles.featureList}>
                {FEATURES_LEFT.map((feature) => (
                  <li key={feature}>
                    <Check />
                    {feature}
                  </li>
                ))}
              </ul>
              <ul className={styles.featureList}>
                <li>
                  <Check />
                  {FEATURES_RIGHT[0]}
                </li>
                <li>
                  <Check />
                  <span className={styles.gamesChip}>
                    <IoGameController aria-hidden />
                    <strong>Games</strong> (e.g. Family Party Games)
                  </span>
                </li>
                {FEATURES_RIGHT.slice(1).map((feature) => (
                  <li key={feature}>
                    <Check />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <ul className={styles.benefits}>
          {benefits.map(({ icon: Icon, title, text }) => (
            <li key={title} className={styles.benefit}>
              <span className={styles.benefitIcon} aria-hidden>
                <Icon />
              </span>
              <span>
                <strong>{title}</strong>
                <span>{text}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className={styles.actions}>
          <Link to={TRIAL_PLAN_PATH} className={styles.primary}>
            {trialAvailable ? <span className={styles.popular}>Most Popular</span> : null}
            <FaCrown aria-hidden />
            {primaryLabel}
            <IoArrowForward aria-hidden />
          </Link>
          <Link to="/pricing" className={styles.secondary}>
            View Plans &amp; Pricing
          </Link>
        </div>
      </div>
    </section>
  );
}
