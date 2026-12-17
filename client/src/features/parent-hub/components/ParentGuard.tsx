import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { IoPeopleOutline } from 'react-icons/io5';
import { loginPathFor, useSession } from '../../../core/session';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { ButtonLink, EmptyState } from '../../../ui';
import styles from './ParentHub.module.css';

/** Signed-in parents only; anyone else is sent to sign in or told the page is for parent accounts. */
export function ParentGuard({ children }: { children: ReactNode }) {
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
  if (user?.role !== 'parent') {
    return (
      <div className={styles.page}>
        <EmptyState
          icon={<IoPeopleOutline aria-hidden="true" />}
          title="This page is for parent accounts"
          description="Parents use it to follow and manage their children's learning."
          action={<ButtonLink to="/">Go to home</ButtonLink>}
        />
      </div>
    );
  }
  return <>{children}</>;
}
