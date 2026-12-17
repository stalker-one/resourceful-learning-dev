import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';

const TargetGradePage = lazy(() => import('./pages/TargetGradePage'));

/** Grade Target calculator (#1205). The key matches the Tools & Games card. */
export const targetGradeFeature: FeatureRegistration = {
  key: 'grade-calculator',
  routes: [{ path: '/target-grade', element: createElement(TargetGradePage), area: 'public' }],
  navItems: [{ label: 'Grade Target', path: '/target-grade', area: 'public' }],
};
