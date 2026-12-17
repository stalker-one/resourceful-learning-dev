import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';

const TopicRequestsPage = lazy(() => import('./pages/TopicRequestsPage'));

export { LearningAssistant } from './components/LearningAssistant';
export type { AssistantTool } from './api';

/**
 * The RL Learning Assistant (#1254). The assistant itself floats on every learner and public page
 * (mounted once in `App.tsx`, which hands it the tools that are switched on); this registration
 * adds the admins' list of topics people asked for and did not find.
 */
export const learningAssistantFeature: FeatureRegistration = {
  key: 'learning-assistant',
  title: 'Learning Assistant',
  routes: [{ path: '/admin/assistant-requests', element: createElement(TopicRequestsPage), area: 'admin' }],
  navItems: [{ label: 'Topic requests', path: '/admin/assistant-requests', area: 'admin' }],
};
