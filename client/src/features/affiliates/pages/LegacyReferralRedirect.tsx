import { Navigate, useParams } from 'react-router-dom';

/**
 * `/r/:code` — the address schools printed before the two programmes became one (#810).
 *
 * It keeps working forever. A code is a string on a newsletter, a poster or a parent's phone, and
 * the one thing a merge must not do is strip the meaning from paper already in the world — so the
 * old path forwards to the new one with the code intact, and the code resolves because the school
 * rows were carried across unchanged.
 */
export function LegacyReferralLanding() {
  const { code = '' } = useParams();
  const clean = code.trim().toUpperCase().slice(0, 16);
  return <Navigate to={clean ? `/a/${encodeURIComponent(clean)}` : '/signup'} replace />;
}

/** `/school/referrals` — a school's link lives on the one programme page now. */
export function LegacySchoolReferrals() {
  return <Navigate to="/affiliates" replace />;
}

/** `/admin/referrals` — one admin screen for both kinds of affiliate. */
export function LegacyAdminReferrals() {
  return <Navigate to="/admin/affiliates" replace />;
}
