import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';

const WordQuestSetupPage = lazy(() => import('./pages/WordQuestSetupPage'));
const WordQuestGamePage = lazy(() => import('./pages/WordQuestGamePage'));

export const wordQuestFeature: FeatureRegistration = {
  key: 'word-quest',
  routes: [
    { path: '/word-quest', element: createElement(WordQuestSetupPage), area: 'public' },
    {
      path: '/word-quest/:gameId',
      element: createElement(WordQuestGamePage),
      area: 'public',
      layout: 'focused',
      focus: { title: 'Word Quest', exitTo: '/word-quest' },
    },
  ],
  navItems: [
    { label: 'Word Quest', path: '/word-quest', area: 'public' },
  ],
};
