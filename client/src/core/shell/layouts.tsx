import type { ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { quizBackLocation } from '../../utils/navigation.js';
import { IoArrowBackOutline } from 'react-icons/io5';
import Footer from '../../components/Footer.jsx';
import Navbar from '../../components/Navbar.jsx';
import { AppShell, SkipLink } from '../../ui/layout/AppShell';
import { ButtonLink } from '../../ui/Button/Button';
import { useSession } from '../session';
import styles from './shell.module.css';

/** Public navbar + footer with the same skip link / main landmark contract as the app shells. */
function MarketingFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <SkipLink />
      <Navbar />
      {/* overflow-x-clip, not -hidden: hidden would make <main> a scroll container and stop sticky children (#929). */}
      <main id="main" tabIndex={-1} className="min-w-0 overflow-x-clip">{children}</main>
      <Footer />
    </>
  );
}

/** Marketing pages (home, about, pricing…): the public navbar and footer for everyone. */
export function MarketingLayout() {
  return (
    <MarketingFrame>
      <Outlet />
    </MarketingFrame>
  );
}

/**
 * Product pages (Skill Quest, resources, past papers, profile…).
 *
 * One navbar for everybody, signed in or not: the brand bar carries the tools dropdown, the
 * streak and the XP, so a learner never crosses a seam between "the site" and "the app" (#226).
 * `LearnerShell` is kept for the moment — it still holds the search box and the notifications
 * bell, which this bar has no room for yet.
 */
export function ProductLayout() {
  return (
    <MarketingFrame>
      <Outlet />
    </MarketingFrame>
  );
}

type FocusedState = { returnTo?: string; title?: string } | null;

/** Runners (quiz, worksheet) for signed-in learners: title + a single way out, no navigation to wander off to. */
export function FocusedLayout({ title = 'Quiz', exitTo = '/skill-quest', exitLabel = 'Exit' }: { title?: string; exitTo?: string; exitLabel?: string }) {
  const { status } = useSession();
  const location = useLocation();
  const state = (location.state ?? null) as FocusedState;
  if (status !== 'authenticated') {
    return (
      <MarketingFrame>
        <Outlet />
      </MarketingFrame>
    );
  }
  return (
    <AppShell
      variant="focused"
      title={state?.title ?? title}
      exit={
        <ButtonLink to={quizBackLocation(location, exitTo)} variant="secondary" size="sm" leadingIcon={<IoArrowBackOutline aria-hidden="true" />} className={styles.focusedExit}>
          {exitLabel}
        </ButtonLink>
      }
    >
      <Outlet />
    </AppShell>
  );
}
