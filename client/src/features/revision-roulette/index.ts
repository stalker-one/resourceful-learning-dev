import { createElement, lazy } from 'react';
import type { FeatureRegistration } from '../types';

const RouletteBuildPage = lazy(() => import('./pages/RouletteBuildPage'));
const RouletteSpinPage = lazy(() => import('./pages/RouletteSpinPage'));

export const revisionRouletteFeature: FeatureRegistration = {
  key: 'revision-roulette',
  routes: [
    // The tool's front page *is* the wheel being built: an overview that said what the tool was
    // and then stopped left most of a screen empty (#320). `/roulette/build` keeps working, for
    // links already out there and for the way back from a spin.
    { path: '/roulette', element: createElement(RouletteBuildPage), area: 'public' },
    { path: '/roulette/build', element: createElement(RouletteBuildPage), area: 'public' },
    { path: '/roulette/spin', element: createElement(RouletteSpinPage), area: 'public' },
  ],
  navItems: [
    { label: 'Revision Roulette', path: '/roulette', area: 'public' },
  ],
};
