import { useEffect, useState, type ReactNode } from 'react';
import { IoArrowBackOutline, IoBusinessOutline, IoGridOutline, IoLockClosedOutline, IoMenu, IoSettingsOutline } from 'react-icons/io5';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useSession } from '../../../core/session';
import { cx } from '../../../ui/cx';
import s from '../styles/studio.module.css';
import { Logo } from './Logo';
import { GROUP_LABELS, NAV_ITEMS, TAB_ORDER, studioPath, type NavGroup } from './nav';
import { initialsOf } from '../lib';
import { useStudio } from './studioState';

const GROUPS: NavGroup[] = ['top', 'teaching', 'planning', 'resources'];

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useSession();
  const { profile } = useStudio();
  const name = user?.displayName || user?.name || 'Teacher';
  const school = profile?.schoolName?.trim();

  return (
    <aside className={s.sidebar} aria-label="LessonStudio">
      <Logo />
      <Link to={studioPath('profile')} className={s.workspace} onClick={onNavigate}>
        <span className={s.workspaceIcon} aria-hidden="true">
          {school ? <IoBusinessOutline /> : <IoLockClosedOutline />}
        </span>
        <span className={s.workspaceText}>
          <strong>{school || 'Private teaching workspace'}</strong>
          <span>{school ? 'School workspace' : 'Add your school in your profile'}</span>
        </span>
      </Link>

      <nav className={s.nav} aria-label="LessonStudio pages">
        {GROUPS.map((group) => {
          const items = NAV_ITEMS.filter((item) => item.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group} className={s.navGroup}>
              {GROUP_LABELS[group] ? <p className={s.navHeading}>{GROUP_LABELS[group]}</p> : null}
              {items.map((item) => (
                <NavLink
                  key={item.key}
                  to={studioPath(item.path)}
                  end={item.path === ''}
                  onClick={onNavigate}
                  className={({ isActive }) => cx(s.navLink, isActive && s.navLinkActive)}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  {item.label}
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>

      <div className={s.me}>
        <span className={s.avatar} aria-hidden="true">{initialsOf(name)}</span>
        <Link to={studioPath('profile')} className={s.meText} onClick={onNavigate}>
          <strong>{name}</strong>
          <span>My Teaching Profile</span>
        </Link>
        <Link to={studioPath('profile')} className={s.iconLink} aria-label="Teaching profile settings" onClick={onNavigate}>
          <IoSettingsOutline aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}

export function StudioShell({ children }: { children: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setDrawer(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawer) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawer(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawer]);

  const tabs = TAB_ORDER.flatMap((key) => NAV_ITEMS.filter((item) => item.key === key && item.tab));

  return (
    <div className={s.studio}>
      <Sidebar />
      <div className={s.main}>
        <div className={s.topbar}>
          <button type="button" className={s.menuButton} onClick={() => setDrawer(true)} aria-label="Open the LessonStudio menu" aria-expanded={drawer}>
            <IoMenu aria-hidden="true" />
          </button>
          <Logo className={s.topbarLogo} />
          <div className={s.topbarSpacer} />
          <Link to="/" className={s.exitLink}>
            <IoArrowBackOutline aria-hidden="true" />
            <span>Resourceful Learning</span>
          </Link>
        </div>
        <main id="main" tabIndex={-1} className={s.content}>
          {children}
        </main>
      </div>

      <nav className={s.bottomNav} aria-label="LessonStudio tabs">
        {tabs.map((item) => (
          <NavLink
            key={item.key}
            to={studioPath(item.path)}
            end={item.path === ''}
            className={({ isActive }) => cx(s.bottomLink, isActive && s.bottomLinkActive)}
          >
            <span aria-hidden="true">{item.icon}</span>
            {item.tab}
          </NavLink>
        ))}
        <button type="button" className={s.bottomLink} onClick={() => setDrawer(true)} aria-expanded={drawer}>
          <IoGridOutline aria-hidden="true" />
          More
        </button>
      </nav>

      {drawer ? (
        <>
          <div className={s.drawerBackdrop} onClick={() => setDrawer(false)} aria-hidden="true" />
          <div className={s.drawer} role="dialog" aria-modal="true" aria-label="LessonStudio menu">
            <Sidebar onNavigate={() => setDrawer(false)} />
          </div>
        </>
      ) : null}
    </div>
  );
}

