import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';

const LessonStudioApp = lazy(() => import('./LessonStudioApp'));

/**
 * LessonStudio (#1234, spec `docs/tools/lesson-studio.md`): the teacher planning tool. It draws
 * its own shell (sidebar, phone tab bar), so its one route is `standalone` and nests the rest.
 */
export const lessonStudioFeature: FeatureRegistration = {
  key: 'lesson-studio',
  routes: [{ path: '/lesson-studio/*', element: createElement(LessonStudioApp), area: 'public', layout: 'standalone' }],
  navItems: [{ label: 'LessonStudio', path: '/lesson-studio', area: 'public' }],
};
