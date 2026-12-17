import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';

const TeacherDashboardPage = lazy(() => import('./pages/TeacherDashboardPage'));

/**
 * Teachers land on `/teacher` after sign-in (`landingFor`). No Tools nav item — it is a home,
 * not a game.
 */
export const teacherHubFeature: FeatureRegistration = {
  key: 'teacher-hub',
  title: 'Teacher Hub',
  roles: ['teacher'],
  routes: [
    { path: '/teacher', element: createElement(TeacherDashboardPage), area: 'public' },
  ],
  navItems: [],
};
