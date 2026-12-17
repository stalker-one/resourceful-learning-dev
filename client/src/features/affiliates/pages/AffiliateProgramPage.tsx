import { useCallback, useEffect, useState } from 'react';
import type { IconType } from 'react-icons';
import {
  IoArrowBack,
  IoArrowForward,
  IoBookOutline,
  IoCalculatorOutline,
  IoCashOutline,
  IoCheckmarkCircle,
  IoChevronForward,
  IoCopyOutline,
  IoFlashOutline,
  IoFlaskOutline,
  IoGiftOutline,
  IoInformationCircle,
  IoLinkOutline,
  IoMailOutline,
  IoMegaphoneOutline,
  IoPeopleOutline,
  IoPersonAddOutline,
  IoPlayCircleOutline,
  IoSchoolOutline,
  IoSearchOutline,
  IoShieldCheckmarkOutline,
  IoTimeOutline,
  IoTrendingUpOutline,
  IoWarning,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, cx } from '../../../ui';
import { requestEmailVerification } from '../../../utils/api.js';
import { applyToProgramme, getAffiliateMe } from '../api';
import { ProgrammeSkeleton } from '../components/AffiliateSkeleton';
import { ApplyForm, type ApplyValues } from '../components/ApplyForm';
import { ReferralTable } from '../components/ReferralTable';
import { JOIN_STEPS, affiliateUrl, leadFor, statusChip } from '../format';
import type { AffiliateMe } from '../types';
import styles from '../Affiliates.module.css';
import look from '../AffiliateProgramme.module.css';

const TONE_TO_BADGE = { ok: 'success', warn: 'warn', bad: 'danger', muted: 'neutral' } as const;

const BENEFITS: { title: string; text: string; Icon: IconType; tone: string }[] = [
  { title: 'Earn Commission', text: 'Get rewarded for every successful sign-up.', Icon: IoCashOutline, tone: look.toneAmber },
  { title: 'Make a Bigger Impact', text: 'Help more students learn and succeed.', Icon: IoPeopleOutline, tone: look.toneBlue },
  { title: 'Be Part of RL', text: 'Join a growing, trusted education platform.', Icon: IoTrendingUpOutline, tone: look.toneViolet },
];

const AUDIENCES: { title: string; points: string[]; Icon: IconType; tone: string }[] = [
  {
    title: 'Students',
    Icon: IoSchoolOutline,
    tone: look.cardBlue,
    // Students cannot apply themselves (the server's ELIGIBLE_ROLES): this card says how they can
    // still take part, rather than promising them rewards the form would then refuse.
    points: ['Tell a parent or teacher about Resourceful Learning', 'They join and share the link for you', 'Help friends and classmates learn too'],
  },
  {
    title: 'Parents',
    Icon: IoPeopleOutline,
    tone: look.cardViolet,
    points: ['Earn from your network of family and other parents', 'Help other children succeed', 'Get rewarded while supporting their education'],
  },
  {
    title: 'Teachers',
    Icon: IoBookOutline,
    tone: look.cardGreen,
    points: ['Earn extra income', 'Recommend to your class, school or parent community', 'Support student learning and revision'],
  },
];

const STEP_ICONS: IconType[] = [IoPersonAddOutline, IoSearchOutline, IoMegaphoneOutline, IoGiftOutline];

const PROMISES: { title: string; text: string; Icon: IconType }[] = [
  { title: 'Free to Join', text: 'No upfront cost', Icon: IoCashOutline },
  { title: 'Real Rewards', text: 'Earn commission on sign-ups', Icon: IoFlashOutline },
  { title: 'Quick & Simple', text: 'Get started in minutes', Icon: IoTimeOutline },
  { title: 'Trusted & Proven', text: 'A leading UK education platform', Icon: IoShieldCheckmarkOutline },
];

const SUBJECT_TILES: { label: string; Icon: IconType; tone: string }[] = [
  { label: 'Maths', Icon: IoCalculatorOutline, tone: look.tileBlue },
  { label: 'Science', Icon: IoFlaskOutline, tone: look.tileGreen },
  { label: 'English', Icon: IoBookOutline, tone: look.tileViolet },
];

/** Scroll to a section of this page without touching the router's location. */
function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** The hero's picture: a laptop showing Skills Quest, drawn in CSS so it is sharp at any size. */
function LaptopArt() {
  return (
    <div className={look.laptop} aria-hidden>
      <div className={look.screen}>
        <div className={look.screenBar}>
          <span className={look.screenLogo}>Resourceful Learning</span>
          <span className={look.screenDots}>
            <i />
            <i />
            <i />
          </span>
        </div>
        <div className={look.screenBody}>
          <div className={look.screenCopy}>
            <strong>Skills Quest</strong>
            <span>Watch · Read · Practise · Quiz</span>
            <span className={look.screenPlay}>
              <IoPlayCircleOutline /> Start a topic
            </span>
          </div>
          <img className={look.screenMascot} src="/images/assistant/mascot.webp" alt="" />
        </div>
        <div className={look.screenTiles}>
          {SUBJECT_TILES.map(({ label, Icon, tone }) => (
            <span key={label} className={cx(look.tile, tone)}>
              <Icon />
              {label}
            </span>
          ))}
        </div>
      </div>
      <div className={look.base} />
    </div>
  );
}

/**
 * `/affiliates` — the programme, for whoever is reading it (#808).
 *
 * One page doing three jobs, because they are the same journey seen from different points:
 *
 * - **Anybody signed in** reads what the programme is and the steps to join. A student is shown
 *   it too, and told plainly who it is for — hiding it from the people who cannot join only
 *   means they never learn it exists and never mention it to a parent.
 * - **Somebody eligible and not yet applied** gets the form.
 * - **An affiliate** gets their link, their numbers and their people.
 */
export default function AffiliateProgramPage() {
  const [data, setData] = useState<AffiliateMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [verifySent, setVerifySent] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await getAffiliateMe());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We could not load the programme.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (values: ApplyValues) => {
    setSubmitting(true);
    setError('');
    try {
      await applyToProgramme(values);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We could not send your application.');
    } finally {
      setSubmitting(false);
    }
  };

  /** Send the verification link from here, so the dead end has a way out of it (#814). */
  const sendVerification = async () => {
    setSendingVerify(true);
    setError('');
    try {
      await requestEmailVerification();
      setVerifySent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We could not send the email just now.');
    } finally {
      setSendingVerify(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // A clipboard the browser will not give us is not worth an error: the link is on screen
      // and selectable either way.
      setCopied(false);
    }
  };

  // Shaped like the page rather than a line in an empty frame, so nothing jumps when the data
  // lands and the page is never mostly header and footer (#810).
  if (loading) return <ProgrammeSkeleton />;

  const application = data?.application ?? null;
  const status = application?.status ?? null;
  const approved = status === 'approved';
  // A school joined automatically; showing it "How it works" and an application form would be
  // describing a journey it never took (#810).
  const isSchool = application?.kind === 'school';
  const chip = status ? statusChip(status) : null;
  const link = application?.code ? affiliateUrl(application.code) : '';

  const joinOpen = !application;

  return (
    <div className={cx(styles.page, look.programme)}>
      <Link to="/settings" className={styles.back}>
        <IoArrowBack aria-hidden /> Back to Settings
      </Link>

      <section className={look.hero} aria-labelledby="affiliate-title">
        <div className={look.heroCopy}>
          <div className={styles.headRow}>
            <span className={look.eyebrow}>Affiliate programme</span>
            {chip ? <Badge tone={TONE_TO_BADGE[chip.tone]} dot>{chip.label}</Badge> : null}
          </div>
          <h1 id="affiliate-title" className={look.heroTitle}>
            Turn Your Recommendation into <span className={look.heroAccent}>Rewards</span>
          </h1>
          <p className={look.heroLead}>
            Share Resourceful Learning with students, parents and schools, and earn commission for every
            successful sign-up.
          </p>
          {status ? <p className={look.heroStatus}>{leadFor(status, Boolean(data?.eligible), application?.kind)}</p> : null}
          <div className={look.heroActions}>
            {approved && link ? (
              <button type="button" className={look.primaryCta} onClick={() => scrollToSection('your-link')}>
                Go to my link <IoArrowForward aria-hidden />
              </button>
            ) : (
              <button type="button" className={look.primaryCta} onClick={() => scrollToSection('join')}>
                Join for Free <IoArrowForward aria-hidden />
              </button>
            )}
            {isSchool ? null : (
              <button type="button" className={look.ghostCta} onClick={() => scrollToSection('how')}>
                <IoPlayCircleOutline aria-hidden /> How It Works
              </button>
            )}
          </div>
        </div>
        <LaptopArt />
      </section>

      {isSchool || approved ? null : (
        <ul className={look.benefits} aria-label="Why join">
          {BENEFITS.map(({ title, text, Icon, tone }) => (
            <li key={title} className={look.benefit}>
              <span className={cx(look.benefitIcon, tone)} aria-hidden>
                <Icon />
              </span>
              <span>
                <strong>{title}</strong>
                <span>{text}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {status === 'rejected' && application?.decisionReason ? (
        <p className={cx(styles.banner, styles.bannerBad)}>
          <IoWarning className={styles.bannerIcon} aria-hidden />
          <span>{application.decisionReason}</span>
        </p>
      ) : null}

      {status === 'suspended' ? (
        <p className={cx(styles.banner, styles.bannerWarn)}>
          <IoTimeOutline className={styles.bannerIcon} aria-hidden />
          <span>
            Your link is paused, so new sign-ups are not being recorded.
            {application?.decisionReason ? ` ${application.decisionReason}` : ''} Everything counted
            before is still here.
          </span>
        </p>
      ) : null}

      {/* The affiliate's own tools, once there is something to show. The link is what they came
          for, so it carries the weight of a hero rather than sitting in a row of equal
          panels (#810). */}
      {approved && link ? (
        <Card as="section" id="your-link" aria-label="Your referral link" className={styles.linkPanel}>
          <div className={styles.panelHead}>
            <span className={cx(styles.panelIcon, styles.iconGreen)} aria-hidden>
              <IoLinkOutline />
            </span>
            <div>
              <h2 className={styles.panelTitle}>Your link</h2>
              <p className={styles.panelSub}>Anyone who signs up through this is recorded as yours.</p>
            </div>
          </div>
          <div className={styles.linkRow}>
            <span className={styles.linkValue}>{link}</span>
            <span className={styles.codeChip}>{application?.code}</span>
            <Button
              type="button"
              variant="secondary"
              leadingIcon={<IoCopyOutline aria-hidden />}
              onClick={() => void copy(link)}
            >
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
          <p className={styles.formNote}>
            The link remembers you for 30 days, so somebody who follows it today and signs up next
            week still counts.
          </p>
        </Card>
      ) : null}

      {approved && data?.totals ? (
        <Card as="section" aria-label="Your numbers">
          <dl className={styles.stats}>
            <div className={styles.stat}>
              <dt className={styles.statLabel}>Joined</dt>
              <dd className={styles.statValue}>{data.totals.joined}</dd>
            </div>
            {/* Verified is the number to be proud of and held is the one to look at, so they
                are coloured rather than left as four identical figures. */}
            <div className={cx(styles.stat, data.totals.verified > 0 && styles.statOk)}>
              <dt className={styles.statLabel}>Verified</dt>
              <dd className={styles.statValue}>{data.totals.verified}</dd>
            </div>
            <div className={cx(styles.stat, data.totals.held > 0 && styles.statWarn)}>
              <dt className={styles.statLabel}>Held</dt>
              <dd className={styles.statValue}>{data.totals.held}</dd>
            </div>
            <div className={styles.stat}>
              <dt className={styles.statLabel}>Not counted</dt>
              <dd className={styles.statValue}>{data.totals.rejected}</dd>
            </div>
          </dl>
          <p className={styles.formNote}>
            <strong>Verified</strong> is the honest number: someone who confirmed their email
            address. <strong>Held</strong> means we want a person to look before counting it.
          </p>
        </Card>
      ) : null}

      {approved ? (
        <Card as="section" aria-label="Who joined through you">
          <div className={styles.panelHead}>
            <span className={cx(styles.panelIcon, styles.iconBlue)} aria-hidden>
              <IoPeopleOutline />
            </span>
            <div>
              <h2 className={styles.panelTitle}>Who joined through you</h2>
              <p className={styles.panelSub}>Names and roles — never email addresses.</p>
            </div>
          </div>
          <ReferralTable
            referrals={data?.referrals ?? []}
            empty="Nobody has signed up through your link yet. Share it and they will appear here."
          />
        </Card>
      ) : null}

      {/* Who it is for, and how it works: for anybody who has not already joined one way or another. */}
      {isSchool || approved ? null : (
        <section className={look.block} aria-labelledby="who-can-join">
          <h2 id="who-can-join" className={look.blockTitle}>
            Who Can Join?
          </h2>
          <div className={look.audiences}>
            {AUDIENCES.map(({ title, points, Icon, tone }) => (
              <article key={title} className={cx(look.audience, tone)}>
                <h3 className={look.audienceTitle}>
                  <span className={look.audienceIcon} aria-hidden>
                    <Icon />
                  </span>
                  {title}
                </h3>
                <ul className={look.ticks}>
                  {points.map((point) => (
                    <li key={point}>
                      <IoCheckmarkCircle aria-hidden />
                      {point}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      )}

      {isSchool ? null : (
        <section id="how" className={look.block} aria-label="How it works">
          <h2 className={look.blockTitle}>How It Works</h2>
          <ol className={look.flow}>
            {JOIN_STEPS.map((step, index) => {
              const Icon = STEP_ICONS[index] ?? IoGiftOutline;
              return (
                <li key={step.title} className={look.flowStep}>
                  <span className={look.flowBadge} aria-hidden>
                    <Icon />
                    <span className={look.flowNumber}>{index + 1}</span>
                  </span>
                  <span className={look.flowCopy}>
                    <strong>{step.title}</strong>
                    <span>{step.detail}</span>
                  </span>
                  {index < JOIN_STEPS.length - 1 ? <IoChevronForward className={look.flowArrow} aria-hidden /> : null}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <div id="join" className={look.join}>
      {/*
        * Eligible, but the address has never been proved (#814).
        *
        * Shown instead of the form, with the way to fix it rather than a dead end. The server
        * refuses the application regardless — this is the explanation, not the control.
        */}
      {!application && data?.eligible && !data?.emailVerified ? (
        <Card as="section" aria-label="Confirm your email first">
          <div className={styles.panelHead}>
            <span className={cx(styles.panelIcon, styles.iconViolet)} aria-hidden>
              <IoMailOutline />
            </span>
            <div>
              <h2 className={styles.panelTitle}>Confirm your email first</h2>
              <p className={styles.panelSub}>
                We contact affiliates by email, so we need to know the address reaches you.
              </p>
            </div>
          </div>
          <p className={styles.formNote}>
            Send yourself a link, open it, and this page becomes the application form. It takes a
            minute and you only do it once.
          </p>
          <div className={styles.formActions}>
            <Button
              type="button"
              loading={sendingVerify}
              leadingIcon={<IoMailOutline aria-hidden />}
              onClick={() => void sendVerification()}
            >
              {verifySent ? 'Sent — check your inbox' : 'Send me the link'}
            </Button>
            {verifySent ? (
              <p className={styles.formNote}>
                Opened it already? <button type="button" className={styles.linkButton} onClick={() => void load()}>Refresh this page</button>.
              </p>
            ) : null}
          </div>
        </Card>
      ) : null}

      {/* The form, or the reason there isn't one. */}
      {!application && data?.eligible && data?.emailVerified ? (
        <Card as="section" aria-label="Apply to the programme">
          <div className={styles.panelHead}>
            <span className={cx(styles.panelIcon, styles.iconViolet)} aria-hidden>
              <IoCheckmarkCircle />
            </span>
            <div>
              <h2 className={styles.panelTitle}>Apply</h2>
              <p className={styles.panelSub}>Only the company name is required.</p>
            </div>
          </div>
          <ApplyForm onSubmit={submit} submitting={submitting} resubmitting={false} />
        </Card>
      ) : null}

      {status === 'rejected' && data?.eligible ? (
        <Card as="section" aria-label="Apply again">
          <div className={styles.panelHead}>
            <span className={cx(styles.panelIcon, styles.iconViolet)} aria-hidden>
              <IoCheckmarkCircle />
            </span>
            <div>
              <h2 className={styles.panelTitle}>Send it again</h2>
              <p className={styles.panelSub}>Add whatever would help us say yes.</p>
            </div>
          </div>
          <ApplyForm onSubmit={submit} submitting={submitting} resubmitting />
        </Card>
      ) : null}

      {!data?.eligible && !application ? (
        <p className={cx(styles.banner, styles.bannerOk)}>
          <IoInformationCircle className={styles.bannerIcon} aria-hidden />
          <span>
            This programme is open to Students, Parents, Teachers and Education Centres. Get cash
            &amp; rewards!
          </span>
        </p>
      ) : null}

      {status === 'pending' ? (
        <p className={cx(styles.banner, styles.bannerWarn)}>
          <IoTimeOutline className={styles.bannerIcon} aria-hidden />
          <span>
            <strong>{application?.companyName}</strong> is with us for review. Nothing else to do
            for now — we will email you either way.
          </span>
        </p>
      ) : null}
      </div>

      {joinOpen && !isSchool ? (
        <button type="button" className={look.ctaBar} onClick={() => scrollToSection('join')}>
          <IoLinkOutline aria-hidden />
          Join the Affiliate Programme Today
          <IoChevronForward aria-hidden />
        </button>
      ) : null}

      {isSchool ? null : (
        <ul className={look.promises} aria-label="What you get">
          {PROMISES.map(({ title, text, Icon }) => (
            <li key={title} className={look.promise}>
              <Icon aria-hidden />
              <strong>{title}</strong>
              <span>{text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
