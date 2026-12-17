// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsRouteTracker } from './AnalyticsRouteTracker';
import { CookieBanner } from './CookieBanner';
import {
  clearConsent,
  CONSENT_EVENT,
  loadAnalytics,
  readConsent,
  resetAnalyticsForTests,
  trackPageView,
  writeConsent,
} from './consent';

const MEASUREMENT_ID = 'G-TEST12345';

type AnalyticsWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };

function scripts(): string[] {
  return [...document.querySelectorAll('script')].map((s) => s.src).filter(Boolean);
}

function dataLayer(): unknown[] {
  return (window as AnalyticsWindow).dataLayer || [];
}

beforeEach(() => {
  vi.stubEnv('VITE_GA_MEASUREMENT_ID', MEASUREMENT_ID);
  window.localStorage.clear();
  document.head.querySelectorAll('script').forEach((s) => s.remove());
  resetAnalyticsForTests();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const show = () => render(<MemoryRouter><CookieBanner /></MemoryRouter>);

describe('cookie consent', () => {
  it('loads no analytics until someone says yes', async () => {
    show();
    // The regression this guards: the tag used to sit in index.html and ran for every visitor
    // before they were asked anything (#591).
    expect(scripts().some((src) => src.includes('googletagmanager'))).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: /Yes, that's fine/i }));
    expect(scripts().some((src) => src.includes(`id=${MEASUREMENT_ID}`))).toBe(true);
    expect(readConsent()).toBe('accepted');
  });

  it('remembers a refusal, and loads nothing', async () => {
    show();
    await userEvent.click(screen.getByRole('button', { name: /No thanks/i }));

    expect(readConsent()).toBe('rejected');
    expect(scripts().some((src) => src.includes('googletagmanager'))).toBe(false);
    // And the question does not come back on the next page load.
    cleanup();
    show();
    expect(screen.queryByRole('dialog', { name: 'Cookies' })).not.toBeInTheDocument();
  });

  it('gives accepting and refusing the same weight', () => {
    show();
    const dialog = screen.getByRole('dialog', { name: 'Cookies' });
    const buttons = [...dialog.querySelectorAll('button')];
    expect(buttons).toHaveLength(2);
    // Neither answer is hidden behind a link or a second screen.
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(["No thanks", "Yes, that's fine"]);
  });

  it('does not ask at all when there is no measurement id to ask about', () => {
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', '');
    show();
    expect(screen.queryByRole('dialog', { name: 'Cookies' })).not.toBeInTheDocument();
  });

  it('loads the tag once, however many times it is asked to', () => {
    loadAnalytics();
    loadAnalytics();
    expect(scripts().filter((src) => src.includes('googletagmanager'))).toHaveLength(1);
  });

  it('records a page view for every SPA route after the tag is loaded', () => {
    loadAnalytics();
    const before = dataLayer().length;
    trackPageView('/tools');
    trackPageView('/roulette');
    const events = dataLayer().slice(before);
    expect(events).toHaveLength(2);
    expect([...events[0] as IArguments]).toEqual([
      'event',
      'page_view',
      expect.objectContaining({ page_path: '/tools', send_to: MEASUREMENT_ID }),
    ]);
    expect([...events[1] as IArguments]).toEqual([
      'event',
      'page_view',
      expect.objectContaining({ page_path: '/roulette', send_to: MEASUREMENT_ID }),
    ]);
  });

  it('does not record page views before consent loads the tag', () => {
    trackPageView('/pricing');
    expect(dataLayer()).toHaveLength(0);
  });

  it('asks again once the choice is cleared', () => {
    writeConsent('rejected');
    expect(readConsent()).toBe('rejected');
    clearConsent();
    expect(readConsent()).toBeNull();
    show();
    expect(screen.getByRole('dialog', { name: 'Cookies' })).toBeInTheDocument();
  });

  it('notifies listeners when the consent answer changes', () => {
    const seen: string[] = [];
    const onConsent = () => seen.push(String(readConsent()));
    window.addEventListener(CONSENT_EVENT, onConsent);
    writeConsent('accepted');
    clearConsent();
    writeConsent('rejected');
    window.removeEventListener(CONSENT_EVENT, onConsent);
    expect(seen).toEqual(['accepted', 'null', 'rejected']);
  });

  it('counts the current SPA path once consent is given', async () => {
    render(
      <MemoryRouter initialEntries={['/pricing']}>
        <AnalyticsRouteTracker />
        <CookieBanner />
        <Routes>
          <Route path="/pricing" element={<p>Pricing</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(scripts().some((src) => src.includes('googletagmanager'))).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: /Yes, that's fine/i }));
    expect(scripts().some((src) => src.includes(`id=${MEASUREMENT_ID}`))).toBe(true);
    const events = dataLayer().filter((row) => {
      try {
        return [...(row as IArguments)][0] === 'event' && [...(row as IArguments)][1] === 'page_view';
      } catch {
        return false;
      }
    });
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect([...(events[0] as IArguments)]).toEqual([
      'event',
      'page_view',
      expect.objectContaining({ page_path: '/pricing', send_to: MEASUREMENT_ID }),
    ]);
  });
});
