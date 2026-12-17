/**
 * Cookie consent, for the one non-essential thing we load: Google Analytics.
 *
 * PECR regulation 6 asks before a non-essential cookie is set, and the ICO's Children's Code
 * expects a service used by under-18s to be stricter than the average site rather than looser
 * (#591, #845). The analytics tag is never in `index.html`: nothing loads until someone says
 * yes, and saying no leaves the platform entirely usable.
 *
 * The sign-in cookies are a different matter — `rl_access`, `rl_refresh`, `student_token` and
 * `admin_token` are strictly necessary for a page you asked to be signed in to, and consent is
 * neither asked for nor needed. The banner says so rather than implying everything is optional.
 */

const KEY = 'rl_cookie_consent';
/** Fired after Accept / Reject / clear so the route tracker can sync without a remount. */
export const CONSENT_EVENT = 'rl:cookie-consent';

export type Consent = 'accepted' | 'rejected';

type Gtag = (...args: unknown[]) => void;

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: Gtag;
};

function emitConsentChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

/** The stored answer, or null when nobody has been asked yet. */
export function readConsent(): Consent | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === 'accepted' || value === 'rejected' ? value : null;
  } catch {
    // A browser with storage blocked has not consented, and cannot remember that it refused.
    return null;
  }
}

export function writeConsent(consent: Consent): void {
  try {
    window.localStorage.setItem(KEY, consent);
  } catch {
    // Nothing to do: without storage the question comes back next visit, which is the safe way round.
  }
  emitConsentChange();
}

/** Forget the answer, so the banner asks again. The footer link uses this. */
export function clearConsent(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* as above */
  }
  emitConsentChange();
}

/** The measurement id, from the environment so a fork or a staging site is not counted with us. */
export function analyticsId(): string {
  return (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined)?.trim() || '';
}

let loaded = false;

function analyticsWindow(): AnalyticsWindow | null {
  if (typeof window === 'undefined') return null;
  return window as AnalyticsWindow;
}

/**
 * Load Google Analytics, once, after consent.
 *
 * Idempotent on purpose: the banner, a later "accept" from the footer and a second mount all
 * call it, and the tag must not be added twice.
 *
 * `send_page_view` is false: `AnalyticsRouteTracker` owns every page_view (first paint and SPA
 * navigations) so marketing, learner, admin and focused shells are counted the same way (#845).
 */
export function loadAnalytics(): void {
  const id = analyticsId();
  const win = analyticsWindow();
  if (loaded || !id || !win || typeof document === 'undefined') return;
  loaded = true;

  win.dataLayer = win.dataLayer || [];
  // Same shape as Google's snippet: push the Arguments object, not a rest-array.
  win.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    win.dataLayer?.push(arguments);
  };
  win.gtag('js', new Date());
  win.gtag('config', id, {
    anonymize_ip: true,
    send_page_view: false,
  });

  const tag = document.createElement('script');
  tag.async = true;
  tag.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(tag);
}

/**
 * Tell Analytics about a client-side route change.
 *
 * No-ops until consent has loaded the tag. Path should include search and hash so Skill Quest
 * board deep-links are distinct views.
 */
export function trackPageView(path: string, title = typeof document !== 'undefined' ? document.title : ''): void {
  const id = analyticsId();
  const win = analyticsWindow();
  if (!loaded || !id || !win?.gtag) return;
  const pagePath = path || '/';
  win.gtag('event', 'page_view', {
    page_path: pagePath,
    page_location: `${win.location.origin}${pagePath}`,
    page_title: title,
    send_to: id,
  });
}

/** Test seam: the module remembers that it has loaded, and a test needs to start again. */
export function resetAnalyticsForTests(): void {
  loaded = false;
  const win = analyticsWindow();
  if (win) {
    delete win.gtag;
    delete win.dataLayer;
  }
}
