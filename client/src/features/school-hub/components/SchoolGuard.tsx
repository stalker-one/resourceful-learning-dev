import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { IoBusinessOutline } from 'react-icons/io5';
import { loginPathFor, useSession } from '../../../core/session';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { ButtonLink, EmptyState } from '../../../ui';
import styles from './SchoolHub.module.css';

/** Signed-in school / tuition centre admins only. */
export function SchoolGuard({ children }: { children: ReactNode }) {
  const { status, user } = useSession();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className={styles.page}>
        <AppLoadingScreen variant="section" />
      </div>
    );
  }
  if (status === 'anonymous') {
    return <Navigate to={loginPathFor(location.pathname, location.search)} replace />;
  }
  if (user?.role !== 'school_admin') {
    return (
      <div className={styles.page}>
        <EmptyState
          icon={<IoBusinessOutline aria-hidden="true" />}
          title="This page is for school and tuition centre accounts"
          description="School administrators use it to manage teacher licences, classes and organisation settings."
          action={<ButtonLink to="/">Go to home</ButtonLink>}
        />
      </div>
    );
  }
  return <>{children}</>;
}
