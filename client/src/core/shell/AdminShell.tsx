import { useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { IoGlobeOutline, IoLogOutOutline } from 'react-icons/io5';
import { useRegistryNavEntries } from '../../features/registry';
import { AppShell, UserMenu } from '../../ui/layout/AppShell';
import { Button } from '../../ui/Button/Button';
import { AppLoadingScreen } from '../../components/AppLoadingScreen';
import { adminLogout, adminMe } from '../../utils/api.js';
import { buildAdminNav } from './appNav';
import styles from './shell.module.css';

// The legacy admin cookie only carries an id; a named admin profile arrives with unified auth (Sprint 2).
type AdminMeResponse = { loggedIn?: boolean; userId?: string };

/** Sidebar-variant shell for `/admin/*` (except login). Gates on the admin cookie once; pages keep their own data guards. */
export function AdminShell() {
  const navigate = useNavigate();
  const entries = useRegistryNavEntries('admin');
  const nav = useMemo(() => buildAdminNav(entries), [entries]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (adminMe({ skipCache: true }) as Promise<AdminMeResponse>)
      .then((me) => {
        if (cancelled) return;
        if (!me?.loggedIn) {
          navigate('/admin/login', { replace: true });
          return;
        }
        setReady(true);
      })
      .catch(() => { if (!cancelled) navigate('/admin/login', { replace: true }); });
    return () => { cancelled = true; };
  }, [navigate]);

  const signOut = async () => {
    try {
      await adminLogout();
    } finally {
      navigate('/admin/login', { replace: true });
    }
  };

  return (
    <AppShell
      variant="sidebar"
      brandHref="/admin/dashboard"
      brandCaption="Admin"
      nav={nav}
      navLabel="Admin"
      widgets={
        <>
          <Link to="/" className={styles.siteLink}><IoGlobeOutline aria-hidden="true" /> View site</Link>
          <UserMenu name="Admin" caption="Platform admin" items={[]} onSignOut={signOut} />
        </>
      }
      railFooter={
        <Button variant="ghost" block leadingIcon={<IoLogOutOutline aria-hidden="true" />} className={styles.railSignOut} onClick={signOut}>
          Log out
        </Button>
      }
    >
      {ready ? (
        <Outlet />
      ) : (
        <div className={styles.loading}>
          <AppLoadingScreen variant="section" />
        </div>
      )}
    </AppShell>
  );
}
