import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';

const TestMePickerPage = lazy(() => import('./pages/TestMePickerPage'));
const TestMeRunnerPage = lazy(() => import('./pages/TestMeRunnerPage'));
const TestMeResultsPage = lazy(() => import('./pages/TestMeResultsPage'));

export const testMeFeature: FeatureRegistration = {
  key: 'test-me',
  routes: [
    { path: '/test-me', element: createElement(TestMePickerPage), area: 'public' },
    {
      path: '/test-me/:sessionId/results',
      element: createElement(TestMeResultsPage),
      area: 'public',
      layout: 'focused',
      focus: { title: 'Test Me in 5 · Results', exitTo: '/test-me', exitLabel: 'Done' },
    },
    {
      path: '/test-me/:sessionId',
      element: createElement(TestMeRunnerPage),
      area: 'public',
      layout: 'focused',
      focus: { title: 'Test Me in 5', exitTo: '/test-me' },
    },
  ],
  navItems: [
    { label: 'Test Me in 5', path: '/test-me', area: 'public' },
  ],
};
