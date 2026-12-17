import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';
import {
  LegacyAdminReferrals,
  LegacyReferralLanding,
  LegacySchoolReferrals,
} from './pages/LegacyReferralRedirect';

const AffiliateProgramPage = lazy(() => import('./pages/AffiliateProgramPage'));
const AffiliateLandingPage = lazy(() => import('./pages/AffiliateLandingPage'));
const AdminAffiliatesPage = lazy(() => import('./pages/AdminAffiliatesPage'));
const AdminAffiliateDetailPage = lazy(() => import('./pages/AdminAffiliateDetailPage'));

/**
 * The affiliate programme — the one referral system (#808, #810).
 *
 * Routes for three audiences, plus the school paths of #628 kept as redirects: the link anybody
 * may follow, the one page every signed-in account reads — programme, application or dashboard,
 * depending on where they are — and the admin's list and company view.
 *
 * **No `roles`**, deliberately. Every role may open `/affiliates`: a student seeing the programme
 * and being told who it is for is how a parent hears about it. Who may *apply* is enforced on the
 * server, which is the control that matters.
 */
export const affiliatesFeature: FeatureRegistration = {
  key: 'affiliates',
  title: 'Affiliate programme',
  routes: [
    { path: '/a/:code', element: createElement(AffiliateLandingPage), area: 'public' },
    { path: '/affiliates', element: createElement(AffiliateProgramPage), area: 'public' },
    { path: '/admin/affiliates', element: createElement(AdminAffiliatesPage), area: 'admin' },
    { path: '/admin/affiliates/:id', element: createElement(AdminAffiliateDetailPage), area: 'admin' },
    // The school referral paths of #628. Kept forever: a code on a printed newsletter must not
    // stop meaning something because we reorganised the code behind it (#810).
    { path: '/r/:code', element: createElement(LegacyReferralLanding), area: 'public' },
    { path: '/school/referrals', element: createElement(LegacySchoolReferrals), area: 'public' },
    { path: '/admin/referrals', element: createElement(LegacyAdminReferrals), area: 'admin' },
  ],
  navItems: [{ label: 'Affiliates', path: '/admin/affiliates', area: 'admin' }],
};
