import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { CONSENT_EVENT, loadAnalytics, readConsent, trackPageView } from './consent';

/**
 * Sends a page_view for every React Router location after cookie consent (#845).
 *
 * Mount once under `BrowserRouter` so marketing, learner, admin and focused shells share one
 * tracker. The GA tag itself is not loaded until Accept; Reject leaves every page working.
 */
export function AnalyticsRouteTracker() {
  const location = useLocation();
  const path = `${location.pathname}${location.search}${location.hash}`;
  const lastSent = useRef<string | null>(null);

  useEffect(() => {
    const sendIfAllowed = () => {
      if (readConsent() !== 'accepted') return;
      loadAnalytics();
      if (lastSent.current === path) return;
      lastSent.current = path;
      trackPageView(path);
    };

    sendIfAllowed();
    window.addEventListener(CONSENT_EVENT, sendIfAllowed);
    return () => window.removeEventListener(CONSENT_EVENT, sendIfAllowed);
  }, [path]);

  return null;
}
