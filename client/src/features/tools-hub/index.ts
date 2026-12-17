import type { FeatureRegistration } from '../types';
import { createElement, lazy } from 'react';

const ToolsHubPage = lazy(() => import('./pages/ToolsHubPage'));
const ToolsAndGamesPage = lazy(() => import('./pages/ToolsAndGamesPage'));
const ToolSuggestionsModerationPage = lazy(() => import('./pages/ToolSuggestionsModerationPage'));

export const toolsHubFeature: FeatureRegistration = {
  key: 'tools-hub',
  title: 'Tools & Games',
  tagline: 'Create, plan, test, discover and play.',
  icon: 'discover',
  group: 'discover',
  status: 'ready',
  routes: [
    { path: '/admin/tools-hub', element: createElement(ToolsHubPage), area: 'admin' },
    { path: '/admin/tool-suggestions', element: createElement(ToolSuggestionsModerationPage), area: 'admin' },
    { path: '/tools', element: createElement(ToolsAndGamesPage), area: 'public' },
  ],
  navItems: [
    { label: 'Tools Hub', path: '/admin/tools-hub', area: 'admin' },
    { label: 'Tool suggestions', path: '/admin/tool-suggestions', area: 'admin' },
    { label: 'Tools & Games', path: '/tools', area: 'public' },
  ],
};
