import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';

const EnglishHubPage = lazy(() => import('./pages/EnglishHubPage'));
const ArticleRedirectPage = lazy(() => import('./pages/ArticleRedirectPage'));
const ArticleSectionPage = lazy(() => import('./pages/ArticleSectionPage'));
const AdminEnglishHubPage = lazy(() => import('./pages/AdminEnglishHubPage'));

export const englishHubFeature: FeatureRegistration = {
  key: 'english-hub',
  title: 'English Learning Hub',
  routes: [
    { path: '/english-hub', element: createElement(EnglishHubPage), area: 'public' },
    { path: '/english-hub/:slug', element: createElement(ArticleRedirectPage), area: 'public' },
    { path: '/english-hub/:slug/:sectionKey', element: createElement(ArticleSectionPage), area: 'public' },
    { path: '/admin/english-hub', element: createElement(AdminEnglishHubPage), area: 'admin' },
  ],
  navItems: [{ label: 'English Hub', path: '/admin/english-hub', area: 'admin' }],
};
