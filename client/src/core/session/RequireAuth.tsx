import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { loginPathFor } from './routing';
import { useSession } from './session';

/** Route guard: renders the child routes for signed-in users, otherwise bounces to `/login?next=`. */
export function RequireAuth({ fallback = null }: { fallback?: ReactNode }) {
  const { status } = useSession();
  const location = useLocation();
  if (status === 'loading') {
    return fallback;
  }
  if (status === 'anonymous') {
    return <Navigate to={loginPathFor(location.pathname, location.search)} replace />;
  }
  return <Outlet />;
}
