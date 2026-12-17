import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';

const SchoolDashboardPage = lazy(() => import('./pages/SchoolDashboardPage'));

/**
 * School / tuition centre admins land on `/school` after sign-in (`landingFor`). No Tools nav item.
 */
export const schoolHubFeature: FeatureRegistration = {
  key: 'school-hub',
  title: 'School Hub',
  roles: ['school_admin'],
  routes: [
    { path: '/school', element: createElement(SchoolDashboardPage), area: 'public' },
  ],
  navItems: [],
};
