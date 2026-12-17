import { createElement, lazy } from 'react';
import { StudentGuard } from '../../core/session';
import type { FeatureRegistration } from '../types';

const RewardsCentrePage = lazy(() => import('./pages/RewardsCentrePage'));
const AdminRewardsPage = lazy(() => import('./pages/AdminRewardsPage'));

export const rewardsCentreFeature: FeatureRegistration = {
  key: 'rewards-centre',
  title: 'Rewards Centre',
  routes: [
    { path: '/rewards', element: createElement(StudentGuard, null, createElement(RewardsCentrePage)), area: 'public' },
    { path: '/admin/rewards', element: createElement(AdminRewardsPage), area: 'admin' },
  ],
  navItems: [{ label: 'Rewards', path: '/admin/rewards', area: 'admin' }],
};
