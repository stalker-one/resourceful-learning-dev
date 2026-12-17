import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../ui';
import { analyticsId, loadAnalytics, readConsent, writeConsent, type Consent } from './consent';
import styles from './CookieBanner.module.css';

/**
 * The first thing a new visitor sees, and the only thing standing between them and analytics.
 *
 * Accept and Reject carry the same weight — same size, same prominence — because a banner that
 * makes refusing harder than accepting is not consent (#591). There is no cookie wall: refusing
 * leaves every page working.
 */
export function CookieBanner() {
  const [asked, setAsked] = useState<Consent | null | 'pending'>('pending');

  useEffect(() => {
    const stored = readConsent();
    setAsked(stored);
    if (stored === 'accepted') loadAnalytics();
  }, []);

  // Nothing to ask about on a build with no measurement id, and nothing to ask twice.
  if (!analyticsId() || asked === 'pending' || asked !== null) return null;

  const answer = (consent: Consent) => {
    // writeConsent notifies AnalyticsRouteTracker; load the tag before/with that so the
    // first page_view for this location is not dropped (#845).
    if (consent === 'accepted') loadAnalytics();
    writeConsent(consent);
    setAsked(consent);
  };

  return (
    <div className={styles.banner} role="dialog" aria-live="polite" aria-label="Cookies">
      <div className={styles.text}>
        <p className={styles.title}>Can we count your visit?</p>
        <p className={styles.body}>
          We use Google Analytics to see which pages are used, so we can make them better. It is
          not needed to use the site and we do not use it for advertising. The cookies that keep
          you signed in are always on — the site cannot work without them.{' '}
          <Link to="/privacy" className={styles.link}>Read our Privacy Policy</Link>.
        </p>
      </div>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={() => answer('rejected')}>No thanks</Button>
        <Button onClick={() => answer('accepted')}>Yes, that&apos;s fine</Button>
      </div>
    </div>
  );
}
