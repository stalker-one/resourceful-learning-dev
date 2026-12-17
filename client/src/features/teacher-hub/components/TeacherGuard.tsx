import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { IoSchoolOutline } from 'react-icons/io5';
import { loginPathFor, useSession } from '../../../core/session';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { ButtonLink, EmptyState } from '../../../ui';
import styles from './TeacherHub.module.css';

/** Signed-in teachers only. */
export function TeacherGuard({ children }: { children: ReactNode }) {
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
  if (user?.role !== 'teacher') {
    return (
      <div className={styles.page}>
        <EmptyState
          icon={<IoSchoolOutline aria-hidden="true" />}
          title="This page is for teacher accounts"
          description="Teachers use it to open lesson resources and follow linked students."
          action={<ButtonLink to="/">Go to home</ButtonLink>}
        />
      </div>
    );
  }
  return <>{children}</>;
}
