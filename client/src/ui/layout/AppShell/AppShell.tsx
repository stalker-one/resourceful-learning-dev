import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { IoChevronBack, IoChevronForward, IoMenu } from 'react-icons/io5';
import { cx } from '../../cx';
import { IconButton } from '../../IconButton/IconButton';
import { Drawer } from '../../Modal/Modal';
import { ShellNav } from './ShellNav';
import { SkipLink } from './SkipLink';
import type { ShellNavItem } from './navMatch';
import styles from './AppShell.module.css';

const ADMIN_RAIL_KEY = 'adminShellRailCollapsed';

function readRailCollapsed(): boolean {
  try {
    return globalThis.localStorage?.getItem(ADMIN_RAIL_KEY) === '1';
  } catch {
    return false;
  }
}

export type AppShellVariant = 'top' | 'sidebar' | 'focused';

export type AppShellProps = {
  /**
   * `top` — learner product pages: fixed header with horizontal nav.
   * `sidebar` — admin/teacher consoles: fixed dark rail on the left, fixed header over the content column.
   * `focused` — runners (quiz, worksheet): brand + title + exit control, no nav.
   */
  variant?: AppShellVariant;
  brandHref?: string;
  brandLabel?: string;
  /** Caption under the brand in the sidebar rail (e.g. "Admin"). */
  brandCaption?: string;
  nav?: ShellNavItem[];
  /** Accessible name for the primary navigation landmark. */
  navLabel?: string;
  /** Right-hand header widgets: search, notifications, streak, XP, user menu. */
  widgets?: ReactNode;
  /** Extra drawer content shown above the nav on small screens (e.g. a search field). */
  drawerExtra?: ReactNode;
  /** `sidebar` only: content under the rail nav (sign-out, environment badge). */
  railFooter?: ReactNode;
  /** `focused` only: what the learner is doing right now. */
  title?: ReactNode;
  /** `focused` only: the way out (usually a `ButtonLink`). */
  exit?: ReactNode;
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
};

const BRAND_LOGO = '/logos/logo-new.png';

function useSyncNavHeight(ref: React.RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const header = ref.current;
    if (!enabled || !header) return undefined;
    const root = document.documentElement;
    const sync = () => root.style.setProperty('--site-nav-height', `${header.offsetHeight}px`);
    sync();
    if (typeof ResizeObserver === 'undefined') return () => root.style.removeProperty('--site-nav-height');
    const observer = new ResizeObserver(sync);
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--site-nav-height');
    };
  }, [ref, enabled]);
}

/**
 * Application frame: skip link, `banner` / `navigation` / `main` landmarks, responsive nav
 * (drawer below 1024px). Pages under the `top` and `focused` variants sit below a fixed header and
 * offset themselves with `padding-top: var(--site-nav-height)`, the same contract as the marketing
 * navbar, so legacy pages need no changes.
 */
export function AppShell({
  variant = 'top',
  brandHref = '/',
  brandLabel = 'Resourceful Learning',
  brandCaption,
  nav = [],
  navLabel = 'Primary',
  widgets,
  drawerExtra,
  railFooter,
  title,
  exit,
  footer,
  className,
  children,
}: AppShellProps) {
  const location = useLocation();
  const headerRef = useRef<HTMLElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(readRailCollapsed);
  const hasNav = variant !== 'focused' && nav.length > 0;

  useSyncNavHeight(headerRef, variant !== 'sidebar');

  // Route changes close the drawer; so does growing past the desktop breakpoint.
  useEffect(() => setDrawerOpen(false), [location.pathname, location.search]);
  useEffect(() => {
    if (!drawerOpen || typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia('(min-width: 1024px)');
    const onChange = (event: MediaQueryListEvent) => { if (event.matches) setDrawerOpen(false); };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [drawerOpen]);

  function toggleRail() {
    setRailCollapsed((was) => {
      const next = !was;
      try {
        globalThis.localStorage?.setItem(ADMIN_RAIL_KEY, next ? '1' : '0');
      } catch {
        /* ignore quota / private mode */
      }
      return next;
    });
  }

  const brand = (
    <Link to={brandHref} className={styles.brand} aria-label={brandLabel}>
      <img src={BRAND_LOGO} alt="" className={styles.brandLogo} />
      {brandCaption && (
        <span className={styles.brandText}>
          <span className={styles.brandName}>{brandLabel}</span>
          <span className={styles.brandCaption}>{brandCaption}</span>
        </span>
      )}
    </Link>
  );

  const menuButton = hasNav && (
    <IconButton
      label="Open menu"
      icon={<IoMenu aria-hidden="true" />}
      variant="ghost"
      className={styles.menuButton}
      aria-expanded={drawerOpen}
      onClick={() => setDrawerOpen(true)}
    />
  );

  const drawer = hasNav && (
    <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Menu" size="sm" className={styles.drawer}>
      {drawerExtra && <div className={styles.drawerExtra}>{drawerExtra}</div>}
      <nav aria-label={navLabel}>
        <ShellNav items={nav} orientation="vertical" onNavigate={() => setDrawerOpen(false)} />
      </nav>
      {railFooter && <div className={styles.drawerFooter}>{railFooter}</div>}
    </Drawer>
  );

  if (variant === 'sidebar') {
    return (
      <div
        className={cx(
          styles.shell,
          styles.sidebarShell,
          railCollapsed && styles.sidebarShellCollapsed,
          className,
        )}
        data-variant="sidebar"
        data-rail-collapsed={railCollapsed ? 'true' : 'false'}
      >
        <SkipLink />
        <aside className={cx(styles.rail, railCollapsed && styles.railCollapsed)} aria-label="Admin sidebar">
          <div className={styles.railBrand}>
            {brand}
            <button
              type="button"
              className={styles.railToggle}
              onClick={toggleRail}
              aria-expanded={!railCollapsed}
              title={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {railCollapsed ? <IoChevronForward aria-hidden="true" /> : <IoChevronBack aria-hidden="true" />}
              <span className={styles.srOnly}>{railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
            </button>
          </div>
          {hasNav && (
            <nav aria-label={navLabel} className={styles.railNav}>
              <ShellNav items={nav} orientation="vertical" compact={railCollapsed} />
            </nav>
          )}
          {railFooter && <div className={styles.railFooter}>{railFooter}</div>}
        </aside>
        <div className={styles.column}>
          <header ref={headerRef} className={cx(styles.header, styles.columnHeader)}>
            <div className={styles.bar}>
              {menuButton}
              {railCollapsed && (
                <button
                  type="button"
                  className={styles.railExpandChip}
                  onClick={toggleRail}
                  aria-expanded={false}
                >
                  <IoChevronForward aria-hidden="true" />
                  Show sidebar
                </button>
              )}
              <div className={styles.mobileBrand}>{brand}</div>
              {title && <span className={styles.title}>{title}</span>}
              <div className={styles.widgets}>{widgets}</div>
            </div>
          </header>
          <main id="main" tabIndex={-1} className={styles.main}>{children}</main>
          {footer}
        </div>
        {drawer}
      </div>
    );
  }

  if (variant === 'focused') {
    return (
      <div className={cx(styles.shell, className)} data-variant="focused">
        <SkipLink />
        <header ref={headerRef} className={cx(styles.header, styles.fixedHeader)}>
          <div className={styles.bar}>
            {brand}
            {title && <span className={cx(styles.title, styles.focusedTitle)}>{title}</span>}
            <div className={styles.widgets}>{widgets}{exit}</div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className={styles.main}>{children}</main>
        {footer}
      </div>
    );
  }

  return (
    <div className={cx(styles.shell, className)} data-variant="top">
      <SkipLink />
      <header ref={headerRef} className={cx(styles.header, styles.fixedHeader)}>
        <div className={styles.bar}>
          {brand}
          {hasNav && (
            <nav aria-label={navLabel} className={styles.topNav}>
              <ShellNav items={nav} orientation="horizontal" />
            </nav>
          )}
          <div className={styles.widgets}>{widgets}</div>
          {menuButton}
        </div>
      </header>
      <main id="main" tabIndex={-1} className={styles.main}>{children}</main>
      {footer}
      {drawer}
    </div>
  );
}
