import type { ReactNode } from 'react';

export type FeatureNavArea = 'public' | 'admin';

export type FeatureNavItem = {
  label: string;
  path: string;
  area?: FeatureNavArea;
};

/** A nav item as the app shell sees it: disabled features stay listed with a "Coming soon" badge. */
export type FeatureNavEntry = FeatureNavItem & {
  featureKey: string;
  enabled: boolean;
};

/** Runner pages (Test Me, quizzes) opt into the focused shell: title + one way out, no navigation. */
export type FeatureRouteFocus = {
  title: string;
  exitTo: string;
  exitLabel?: string;
};

export type FeatureRoute = {
  path: string;
  element: ReactNode;
  area?: FeatureNavArea;
  /**
   * `product` (default) renders in the learner shell / marketing frame; `focused` in the focused
   * shell; `standalone` signs the user in and then hands the whole screen to the feature, which
   * draws its own shell (LessonStudio, #1234). Use a `/*` path so the feature can nest routes.
   */
  layout?: 'product' | 'focused' | 'standalone';
  focus?: FeatureRouteFocus;
};

export type ToolGroup = 'create' | 'plan' | 'test' | 'discover' | 'play';

export type ToolStatus = 'ready' | 'coming_soon';

export type FeatureRegistration = {
  key: string;
  title?: string;
  tagline?: string;
  icon?: string;
  group?: ToolGroup;
  status?: ToolStatus;
  routes: FeatureRoute[];
  navItems: FeatureNavItem[];
  roles?: string[];
};

export type FeatureFlagView = {
  enabled: boolean;
  roles?: string[];
  plans?: string[];
};
