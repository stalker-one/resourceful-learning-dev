import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';

const ParentDashboardPage = lazy(() => import('./pages/ParentDashboardPage'));
const ChildProgressPage = lazy(() => import('./pages/ChildProgressPage'));
const ParentSubscriptionPage = lazy(() => import('./pages/ParentSubscriptionPage'));

/**
 * Parents land on `/parent` after sign-in (`landingFor`), so the hub has no nav item: it is not a
 * tool and must not appear under Tools & Games.
 */
export const parentHubFeature: FeatureRegistration = {
  key: 'parent-hub',
  title: 'Parent Hub',
  roles: ['parent'],
  routes: [
    { path: '/parent', element: createElement(ParentDashboardPage), area: 'public' },
    { path: '/parent/subscription', element: createElement(ParentSubscriptionPage), area: 'public' },
    { path: '/parent/children/:childId', element: createElement(ChildProgressPage), area: 'public' },
  ],
  navItems: [],
};
