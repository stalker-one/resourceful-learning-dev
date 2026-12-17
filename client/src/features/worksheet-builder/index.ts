import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';

const CreateWorksheetPage = lazy(() => import('./pages/CreateWorksheetPage'));
const WorksheetPreviewPage = lazy(() => import('./pages/WorksheetPreviewPage'));
const MyWorksheetsPage = lazy(() => import('./pages/MyWorksheetsPage'));

export const worksheetBuilderFeature: FeatureRegistration = {
  key: 'worksheet-builder',
  title: 'Worksheet Builder',
  tagline: 'Perfect practice in seconds',
  icon: 'create',
  group: 'create',
  status: 'ready',
  routes: [
    { path: '/worksheets', element: createElement(MyWorksheetsPage), area: 'public' },
    { path: '/worksheets/new', element: createElement(CreateWorksheetPage), area: 'public' },
    { path: '/worksheets/:id', element: createElement(WorksheetPreviewPage), area: 'public' },
  ],
  navItems: [{ label: 'Worksheet Builder', path: '/worksheets', area: 'public' }],
};
