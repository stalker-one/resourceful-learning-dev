import React, { useEffect, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { resolveAssetUrl, getSkillQuestSummary } from '../utils/api.js';
import { accountHomeFor, useSession } from '../core/session';
import {
  IoBusinessOutline,
  IoCalendarOutline,
  IoChevronDown,
  IoChevronForward,
  IoClose,
  IoCreateOutline,
  IoDiceOutline,
  IoAlbumsOutline,
  IoDocumentTextOutline,
  IoEaselOutline,
  IoFlame,
  IoFlashOutline,
  IoGameControllerOutline,
  IoGridOutline,
  IoHappyOutline,
  IoHelpCircleOutline,
  IoInformationCircleOutline,
  IoLibraryOutline,
  IoMenu,
  IoPeopleOutline,
  IoPersonCircle,
  IoPricetagOutline,
  IoReturnUpBackOutline,
  IoSchoolOutline,
  IoSparklesOutline,
} from 'react-icons/io5';
import { TbTargetArrow } from 'react-icons/tb';
import { ParentReturnListener } from '../features/parent-hub/components/ParentReturnListener';
import { clearParentReturn, readParentReturn, requestParentReturn } from '../features/parent-hub/parentReturn';
import { getStreak, getProfile } from '../utils/profile.js';
import { KEY_STAGE_IDS } from '../utils/keyStages.js';
import { levelFromXp } from '../core/xp/levels';

/**
 * The mark a menu entry wears, and the colour it wears it in (#326, #330).
 *
 * Matched on what the label says rather than carried on every entry, because the Tools & Games
 * menu is built from the live feature registry and its labels are not written here.
 *
 * The colours are the token palette, one per entry rather than one for the whole menu: the
 * design's panels are read by their marks, and a column of fifteen identical blue squares is
 * read by nobody. Nothing here is data. An unmatched label gets a sparkle in the brand blue, so a
 * new tool never shows an empty circle; give it its own mark here when it joins the menu.
 */
const MENU_MARKS = [
  [/early years|eyfs/i, IoHappyOutline, 'bg-danger/10 text-danger'],
  [/\bks1\b/i, IoLibraryOutline, 'bg-primary/10 text-primary'],
  [/\bks2\b/i, IoLibraryOutline, 'bg-success/10 text-success'],
  [/\bks3\b/i, IoLibraryOutline, 'bg-secondary/10 text-secondary'],
  [/\bgcse\b|\bks4\b/i, IoSchoolOutline, 'bg-brand-violet/10 text-brand-violet'],
  [/\ba level\b/i, IoSchoolOutline, 'bg-success/10 text-success'],
  [/past paper/i, IoDocumentTextOutline, 'bg-primary/10 text-primary'],
  [/worksheet/i, IoCreateOutline, 'bg-primary/10 text-primary'],
  [/exam plan/i, IoCalendarOutline, 'bg-brand-violet/10 text-brand-violet'],
  [/lesson ?studio/i, IoEaselOutline, 'bg-primary/10 text-primary'],
  [/grade target|target grade/i, TbTargetArrow, 'bg-danger/10 text-danger'],
  [/flashcard/i, IoAlbumsOutline, 'bg-brand-violet/10 text-brand-violet'],
  [/test me/i, IoFlashOutline, 'bg-success/10 text-success'],
  [/roulette/i, IoDiceOutline, 'bg-warn/10 text-warn'],
  [/word quest|quest/i, IoGameControllerOutline, 'bg-danger/10 text-danger'],
  [/pricing|plan/i, IoPricetagOutline, 'bg-primary/10 text-primary'],
  [/parent|student/i, IoPeopleOutline, 'bg-success/10 text-success'],
  [/school|tuition/i, IoBusinessOutline, 'bg-brand-violet/10 text-brand-violet'],
  [/about/i, IoInformationCircleOutline, 'bg-primary/10 text-primary'],
  [/how it works/i, IoHelpCircleOutline, 'bg-warn/10 text-warn'],
  [/see all|explore/i, IoGridOutline, 'bg-primary/10 text-primary'],
];

function markFor(label) {
  const found = MENU_MARKS.find(([pattern]) => pattern.test(label || ''));
  return { Icon: found ? found[1] : IoSparklesOutline, tone: found ? found[2] : 'bg-primary/10 text-primary' };
}
import { NotificationsButton, SearchBar, StreakPill, UserMenu, XpPill } from '../ui/layout/AppShell';
import { userMenuItemsFor } from '../core/shell/appNav';
import { useViewerPlan } from '../core/features/viewerPlan';
import { useRegistryNavEntries } from '../features/registry';
import styles from './Navbar.module.css';

function levelProgress(points) {
  const next = levelFromXp(points);
  return {
    level: next.level,
    percent: next.percent,
    label: `${next.into} / ${next.need} XP to Level ${next.nextLevel}`,
  };
}

/** The line under the name in the account menu. */
const ROLE_CAPTION = {
  student: 'Student',
  parent: 'Parent',
  teacher: 'Teacher',
  school_admin: 'School / centre',
  platform_admin: 'Admin',
};

const NAV_LINKS = [
  { label: 'Home', href: '/' },
  {
    label: 'About',
    href: '/about',
    children: [
      { label: 'About Us', href: '/about' },
      { label: 'How it Works', href: '/how-it-works' },
    ],
  },
  {
    label: 'Resources',
    children: [
      { label: 'Early Years / EYFS', href: `/packs?keyStage=${KEY_STAGE_IDS.eyfs}` },
      { label: 'KS1 (Year 1 & 2)', href: '/packs?keyStage=691e900f1657731ee66dc91b' },
      { label: 'KS2 (Year 3–6)', href: '/packs?keyStage=691e90251657731ee66dc91e' },
      { label: 'KS3 (Year 7–9)', href: `/packs?keyStage=${KEY_STAGE_IDS.ks3}` },
      { label: 'GCSE / KS4 (Year 10–11)', href: `/packs?keyStage=${KEY_STAGE_IDS.gcse}` },
      { label: 'A Level (Year 12–13)', href: '/coming-soon', comingSoon: true },
      { label: 'Past Papers', href: '/past-papers' },
      // The way into everything, under the key stages — the same shape the Tools menu ends with.
      { label: 'Explore all resources', href: '/packs', emphasis: true, footer: true },
    ],
  },
  // Tools & Games is filled from the feature registry inside the component, so the marketing
  // bar lists exactly what has shipped without a second list to keep in step (#226).
  { label: 'Tools & Games', href: '/tools', children: [] },
  {
    label: 'For Parents, Teachers & Schools',
    shortLabel: 'Parents & Schools',
    children: [
      { label: 'Plans & Pricing', href: '/pricing' },
      { label: 'For Parents & Students', href: '/for-parents' },
      { label: 'Schools & Tuition Centres', href: '/for-schools' },
    ],
  },
];

const navigateTo = (navigate, item) => {
  if (item.comingSoon) {
    navigate('/coming-soon');
    return;
  }
  const href = item.href;
  if (/^https?:\/\//i.test(href)) {
    window.location.href = href;
  } else {
    navigate(href);
  }
};

const Dropdown = ({ label, shortLabel, items, labelHref, onNavigate }) => {
  const [open, setOpen] = useState(false);
  const closeTimerRef = useRef(null);
  const navigate = useNavigate();

  const go = (item) => {
    setOpen(false);
    onNavigate?.();
    navigateTo(navigate, item);
  };

  return (
    <div
      className="relative"
      onMouseEnter={() => {
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        setOpen(true);
      }}
      onMouseLeave={() => {
        closeTimerRef.current = setTimeout(() => setOpen(false), 200);
      }}
    >
      {labelHref ? (
        /^https?:\/\//i.test(labelHref) ? (
          <a
            href={labelHref}
            className={styles.navItem}
          >
            <span className={styles.navFull}>{label}</span>
            <span className={styles.navShort}>{shortLabel || label}</span>
            <IoChevronDown className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </a>
        ) : (
          <Link
            to={labelHref}
            className={styles.navItem}
          >
            <span className={styles.navFull}>{label}</span>
            <span className={styles.navShort}>{shortLabel || label}</span>
            <IoChevronDown className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </Link>
        )
      ) : (
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="menu"
          className={styles.navItem}
          onClick={() => setOpen((value) => !value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
          }}
        >
          <span className={styles.navFull}>{label}</span>
          <span className={styles.navShort}>{shortLabel || label}</span>
          <IoChevronDown className={`transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      )}
      {open && (
        <div className="absolute left-0 top-full pt-2 z-20 w-[17.5rem]">
          {/* The design's panel (#330): a card with the menu's own name at the top, a row per
              entry — its mark, what it is, and a chevron saying it goes somewhere — and the way
              into the whole section along the bottom. It replaced a square list whose rows filled
              with blue on hover and whose longest label was cut off. */}
          <div
            className="rounded-xl bg-white shadow-card-hover border border-ink/10 p-2"
            onMouseEnter={() => {
              if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
            }}
          >
            <p className="px-2.5 pt-1.5 pb-2.5 text-sm font-bold text-ink border-b border-ink/10 mb-1">{label}</p>
            {items.map((it) => {
              const { Icon, tone } = markFor(it.label);
              return (
                <button
                  key={`${it.label}-${it.footer ? 'foot' : 'top'}`}
                  type="button"
                  onClick={() => go(it)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors duration-fast ${
                    it.emphasis
                      ? 'mt-1 font-semibold text-primary bg-primary/5 hover:bg-primary/10'
                      : 'text-ink/80 hover:bg-primary/5 hover:text-ink'
                  }`}
                >
                  <span
                    aria-hidden
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-base ${
                      it.emphasis ? 'bg-primary/10 text-primary' : tone
                    }`}
                  >
                    <Icon />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{it.label}</span>
                  {it.comingSoon ? (
                    <span className="shrink-0 rounded-full bg-warn/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-warn">
                      Soon
                    </span>
                  ) : (
                    <IoChevronForward aria-hidden className="shrink-0 text-ink-muted" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default function Navbar() {
  const { user, signOut } = useSession();
  // Which of "Unlock Premium" and "Subscription & Billing" the account menu offers.
  const { plan, planKnown } = useViewerPlan();
  const [streak, setStreak] = useState({ count: 0, updatedOn: '' });
  const [points, setPoints] = useState(0);
  const [customAvatar, setCustomAvatar] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(null);
  const headerRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const syncNavHeight = () => {
      document.documentElement.style.setProperty('--site-nav-height', `${header.offsetHeight}px`);
    };
    syncNavHeight();
    const observer = new ResizeObserver(syncNavHeight);
    observer.observe(header);
    window.addEventListener('resize', syncNavHeight);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncNavHeight);
    };
  }, []);

  useEffect(() => {
    setStreak(getStreak());
    setCustomAvatar(getProfile()?.avatarIcon || user?.avatarIcon || '');
    const handler = (e) => {
      if (e?.detail && typeof e.detail.count === 'number') setStreak(e.detail);
      else setStreak(getStreak());
    };
    const avatarHandler = (e) => setCustomAvatar(e.detail || '');
    window.addEventListener('profile:streak', handler);
    window.addEventListener('profile:avatar', avatarHandler);
    return () => {
      window.removeEventListener('profile:streak', handler);
      window.removeEventListener('profile:avatar', avatarHandler);
    };
  }, [user?.avatarIcon]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const closeMobile = () => {
    setMobileOpen(false);
    setMobileExpanded(null);
  };

  // Streak and XP belong in the bar the learner is always looking at, beside their name.
  // Parents / teachers use their hubs — they are not on the learner boards (#426, #430).
  const isLearner = user?.role === 'student';
  useEffect(() => {
    if (!user || !isLearner) { setPoints(0); return undefined; }
    let cancelled = false;
    getSkillQuestSummary()
      .then((summary) => { if (!cancelled) setPoints(Number(summary?.totalPoints || 0)); })
      .catch(() => { /* XP stays at 0 until the summary is reachable */ });
    return () => { cancelled = true; };
  }, [user, isLearner]);

  // The saved avatar is either an image path or an emoji; the menu takes them separately.
  const avatarIsImage = Boolean(customAvatar) && /^(\/|https?:|data:)/i.test(customAvatar);
  const avatarSrc = avatarIsImage ? resolveAssetUrl(customAvatar) : customAvatar ? null : '/images/profile-1.jpeg';
  const avatarEmoji = avatarIsImage || !customAvatar ? undefined : customAvatar;

  const logout = async () => {
    try { clearParentReturn(); await signOut(); closeMobile(); navigate('/'); } catch {}
  };
  const parentReturn = isLearner ? readParentReturn() : null;
  const accountItems = [
    ...(parentReturn
      ? [{
          id: 'parent-return',
          label: 'Back to parent account',
          icon: <IoReturnUpBackOutline />,
          onSelect: requestParentReturn,
        }]
      : []),
    // This navbar is what product pages render, so the "Unverified" badge has to be passed here
    // too — `LearnerShell` is only one of the two shells an account menu appears in (#814).
    ...userMenuItemsFor(user?.role, user?.emailVerified !== false, !planKnown || Boolean(plan)),
  ];

  const toolEntries = useRegistryNavEntries('public');
  const navLinks = NAV_LINKS.map((link) =>
    link.label === 'Tools & Games'
      ? {
          ...link,
          children: [
            ...toolEntries
              .filter((entry) => entry.featureKey !== 'tools-hub')
              .map((entry) => ({
                label: entry.label,
                href: entry.enabled ? entry.path : '/coming-soon',
                comingSoon: !entry.enabled,
              })),
            // Repeated under the list so the way in to the hub is there without scrolling back up.
            { label: 'See all tools & games', href: '/tools', emphasis: true, footer: true },
          ],
        }
      : link,
  );
  const desktopDropdowns = navLinks.filter((l) => l.label !== 'Home');

  return (
    <header ref={headerRef} className="fixed top-0 left-0 right-0 bg-white border-b border-ink/10 z-30">
      {/* The same measure and gutter the tool pages use, so the logo and the account menu line
          up with the content beneath them instead of sitting in a narrower bar (#302). */}
      <div className={styles.bar}>
        <Link to="/" className={styles.brand} onClick={closeMobile}>
          <img src="/logos/logo-new.png" alt="Resourceful Learning" className={styles.logo} />
        </Link>

        <nav className={styles.nav}>
          <Link to="/" className={styles.navItem}>Home</Link>
          {desktopDropdowns.map((link) => (
            <Dropdown
              key={link.label}
              label={link.label}
              shortLabel={link.shortLabel}
              labelHref={link.href}
              items={link.children || []}
            />
          ))}
        </nav>

        <div className={styles.tools}>
          {!user && (
            <>
              <Link to="/login" className="hidden sm:inline-flex px-3 sm:px-4 py-2 rounded-md border border-primary/30 text-primary hover:bg-primary/5 transition text-sm">Login</Link>
              <Link to="/signup" className="px-3 sm:px-4 py-2 rounded-md bg-primary text-white shadow-sm hover:bg-primary/90 transition text-sm">Sign up</Link>
            </>
          )}
          {user && (
            <>
              {/* The widgets the app shell used to own, now in the only bar there is (#226):
                  search, the two numbers a learner checks most, notifications and the account
                  menu — the kit components, not a second implementation of them. */}
              <div className={styles.search}>
                <SearchBar
                  onSearch={(term) => navigate(`/packs?q=${encodeURIComponent(term)}`)}
                />
              </div>
              {isLearner && <StreakPill count={streak?.count || 0} />}
              {isLearner && <XpPill points={points} />}
              <NotificationsButton />
              <UserMenu
                name={user.name?.trim() || (user.role === 'parent' ? 'Parent' : user.role === 'teacher' ? 'Teacher' : user.role === 'school_admin' ? 'School' : 'Learner')}
                caption={
                  isLearner
                    ? `${ROLE_CAPTION[user.role] || user.email} · Level ${levelProgress(points).level}`
                    : (ROLE_CAPTION[user.role] || user.email)
                }
                progress={isLearner ? levelProgress(points) : undefined}
                avatarSrc={avatarSrc}
                avatarEmoji={avatarEmoji}
                items={accountItems}
                onSignOut={logout}
              />
            </>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileOpen((v) => !v)}
            className={styles.menuButton}
          >
            {mobileOpen ? <IoClose className="text-2xl" /> : <IoMenu className="text-2xl" />}
          </button>
        </div>
      </div>
      <ParentReturnListener />

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className={`${styles.drawer} fixed inset-0 top-[var(--site-nav-height,64px)] z-40 bg-white overflow-y-auto`}>
          <nav className="px-4 py-4 pb-8 space-y-1">
            {user ? (
              <div className={styles.drawerSearch}>
                <SearchBar
                  block
                  onSearch={(term) => {
                    closeMobile();
                    navigate(`/packs?q=${encodeURIComponent(term)}`);
                  }}
                />
              </div>
            ) : null}
            {navLinks.map((link) => {
              if (!link.children) {
                return (
                  <Link
                    key={link.label}
                    to={link.href}
                    onClick={closeMobile}
                    className="block w-full text-left px-4 py-3.5 rounded-xl text-base font-medium text-ink/80 hover:bg-ink/5 active:bg-ink/10"
                  >
                    {link.label}
                  </Link>
                );
              }
              const expanded = mobileExpanded === link.label;
              return (
                <div key={link.label} className="rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setMobileExpanded(expanded ? null : link.label)}
                    className="w-full flex items-center justify-between px-4 py-3.5 text-base font-medium text-ink/80 hover:bg-ink/5"
                  >
                    <span>{link.label}</span>
                    <IoChevronDown className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
                  </button>
                  {expanded && (
                    <div className="pb-2 pl-2 space-y-0.5">
                      {link.children.map((item) => {
                        // The same marks the desktop panels wear, so the menu is the same menu
                        // on a phone rather than a plain list of words (#330).
                        const { Icon, tone } = markFor(item.label);
                        return (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => { closeMobile(); navigateTo(navigate, item); }}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm ${
                              item.emphasis
                                ? 'mt-1 font-semibold text-primary bg-primary/5'
                                : 'text-ink/70 hover:bg-primary/5 hover:text-primary'
                            }`}
                          >
                            <span
                              aria-hidden
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-base ${
                                item.emphasis ? 'bg-primary/10 text-primary' : tone
                              }`}
                            >
                              <Icon />
                            </span>
                            <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
                            {item.comingSoon ? (
                              <span className="shrink-0 rounded-full bg-warn/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-warn">Soon</span>
                            ) : (
                              <IoChevronForward aria-hidden className="shrink-0 text-ink-muted" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            <div className="mt-6 pt-6 border-t border-ink/10 space-y-2">
              {user ? (
                <>
                  <Link
                    to={accountHomeFor(user.role)}
                    onClick={closeMobile}
                    className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-ink/5"
                  >
                    <div className="relative w-10 h-10 rounded-full bg-gradient-to-br from-amber-100 to-amber-50 ring-2 ring-amber-400 flex items-center justify-center overflow-hidden shrink-0">
                      {customAvatar ? (
                        /^(\/|https?:|data:)/i.test(customAvatar) ? (
                          <img
                            src={resolveAssetUrl(customAvatar)}
                            alt="Avatar"
                            className={`w-full h-full ${/\.(jpe?g|webp)$/i.test(customAvatar) && !/trophy/i.test(customAvatar) ? 'object-cover' : 'object-contain p-0.5 bg-amber-50'}`}
                          />
                        ) : (
                          <span className="text-xl">{customAvatar}</span>
                        )
                      ) : (
                        <IoPersonCircle className="text-2xl text-ink/40" />
                      )}
                      <div className="absolute -right-1 -top-1 inline-flex items-center gap-0.5 px-1 py-0.5 rounded-full bg-amber-500 text-white text-[8px]">
                        <IoFlame className="w-2 h-2" />
                        <span>{streak?.count || 0}</span>
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-ink truncate">{user.name || 'Profile'}</div>
                      <div className="text-xs text-ink/50">View profile & progress</div>
                    </div>
                  </Link>
                  {parentReturn ? (
                    <button
                      type="button"
                      onClick={() => { closeMobile(); requestParentReturn(); }}
                      className="w-full px-4 py-3.5 rounded-xl border border-primary/30 text-primary font-semibold text-sm"
                    >
                      Back to parent account
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={logout}
                    className="w-full px-4 py-3.5 rounded-xl bg-primary text-white font-semibold text-sm"
                  >
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={closeMobile}
                    className="block w-full text-center px-4 py-3.5 rounded-xl border border-primary/30 text-primary font-semibold text-sm"
                  >
                    Login
                  </Link>
                  <Link
                    to="/signup"
                    onClick={closeMobile}
                    className="block w-full text-center px-4 py-3.5 rounded-xl bg-primary text-white font-semibold text-sm"
                  >
                    Sign up
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
