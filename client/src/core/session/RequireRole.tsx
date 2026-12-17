import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { loginPathFor } from './routing';
import { hubPathFor } from './roles';
import { useSession, type SessionRole } from './session';

/** Route guard: signed-in users whose role is in `allow`, otherwise their role hub (or login). */
export function RequireRole({
  allow,
  fallback = null,
}: {
  allow: SessionRole[];
  fallback?: ReactNode;
}) {
  const { status, user } = useSession();
  const location = useLocation();
  if (status === 'loading') {
    return fallback;
  }
  if (status === 'anonymous') {
    return <Navigate to={loginPathFor(location.pathname, location.search)} replace />;
  }
  const role = user?.role;
  if (!role || !allow.includes(role)) {
    return <Navigate to={hubPathFor(role)} replace />;
  }
  return <Outlet />;
}
