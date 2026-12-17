import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { loginPathFor } from './routing';
import { canAccessLearnerBoards, hubPathFor } from './roles';
import { useSession } from './session';

/** Wraps learner boards (rewards, profile) — students plus platform admins who keep those menu links (#812). */
export function StudentGuard({ children }: { children: ReactNode }) {
  const { status, user } = useSession();
  const location = useLocation();
  if (status === 'loading') {
    return null;
  }
  if (status === 'anonymous') {
    return <Navigate to={loginPathFor(location.pathname, location.search)} replace />;
  }
  if (!canAccessLearnerBoards(user?.role)) {
    return <Navigate to={hubPathFor(user?.role)} replace />;
  }
  return <>{children}</>;
}
