import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';

const ExamPlannerPage = lazy(() => import('./pages/ExamPlannerPage'));

export const examPlanFeature: FeatureRegistration = {
  key: 'exam-plan',
  routes: [{ path: '/exam-plan', element: createElement(ExamPlannerPage), area: 'public' }],
  navItems: [{ label: 'My Exam Planner', path: '/exam-plan', area: 'public' }],
};
