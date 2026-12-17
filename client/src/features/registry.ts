import { createElement } from 'react';
import ComingSoon from '../Pages/ComingSoon.jsx';
import { RequirePlan, useFeatureFlags } from '../core/features';
import { toolsHubFeature } from './tools-hub';
import { worksheetBuilderFeature } from './worksheet-builder';
import { examPlanFeature } from './exam-plan';
import { lessonStudioFeature } from './lesson-studio';
import { targetGradeFeature } from './target-grade';
import { testMeFeature } from './test-me';
import { revisionRouletteFeature } from './revision-roulette';
import { wordQuestFeature } from './word-quest';
import { parentHubFeature } from './parent-hub';
import { teacherHubFeature } from './teacher-hub';
import { schoolHubFeature } from './school-hub';
import { rewardsCentreFeature } from './rewards-centre';
import { englishHubFeature } from './english-hub';
import { affiliatesFeature } from './affiliates';
import { flashcardsFeature } from './flashcards';
import { learningAssistantFeature } from './learning-assistant';
import type { FeatureFlagView, FeatureNavArea, FeatureNavEntry, FeatureNavItem, FeatureRegistration, FeatureRoute } from './types';

const extras: FeatureRegistration[] = [];

export function registerFeature(definition: FeatureRegistration): FeatureRegistration {
  extras.push(definition);
  return definition;
}

export function resetRegistry(): void {
  extras.length = 0;
}

export function listFeatures(): FeatureRegistration[] {
  return [toolsHubFeature, worksheetBuilderFeature, examPlanFeature, lessonStudioFeature, targetGradeFeature, testMeFeature, revisionRouletteFeature, wordQuestFeature, parentHubFeature, teacherHubFeature, schoolHubFeature, rewardsCentreFeature, englishHubFeature, affiliatesFeature, flashcardsFeature, learningAssistantFeature, ...extras];
}

function rolesFor(flag: FeatureFlagView | undefined, feature: FeatureRegistration): string[] | undefined {
  if (flag?.roles && flag.roles.length > 0) {
    return flag.roles;
  }
  return feature.roles;
}

function isAllowed(feature: FeatureRegistration, flags: Record<string, FeatureFlagView>, role?: string): boolean {
  void role;
  // Role limits stay on the API (`requireFeature`). The client shows the page whenever the flag is on
  // so learners can open /worksheets instead of Coming soon.
  return flags[feature.key]?.enabled === true;
}

export function buildNavItems(
  flags: Record<string, FeatureFlagView>,
  role?: string,
  area: FeatureNavArea = 'public',
): FeatureNavItem[] {
  return listFeatures().flatMap((feature) => {
    if (!isAllowed(feature, flags, role)) {
      return [];
    }
    return feature.navItems.filter((item) => (item.area ?? 'public') === area);
  });
}

/**
 * Nav entries for the app shell. Unlike `buildNavItems` this keeps features whose flag is off
 * (`enabled: false`) so the shell can show them with a "Coming soon" badge; role-restricted
 * features the current user may not see are still dropped.
 */
export function buildNavEntries(
  flags: Record<string, FeatureFlagView>,
  role?: string,
  area: FeatureNavArea = 'public',
): FeatureNavEntry[] {
  return listFeatures().flatMap((feature) => {
    const roles = rolesFor(flags[feature.key], feature);
    if (roles && roles.length > 0 && !(role && roles.includes(role))) {
      return [];
    }
    const enabled = isAllowed(feature, flags, role);
    return feature.navItems
      .filter((item) => (item.area ?? 'public') === area)
      .map((item) => ({ ...item, featureKey: feature.key, enabled }));
  });
}

/**
 * A plan-gated page behind `RequirePlan`, in the one place every feature route is built (#564).
 *
 * A url is a url: typed or shared, a tool the plan does not include would otherwise open and
 * refuse every request it makes. A flag with no `plans` — the Worksheet Builder and its free
 * allowance — is handed back untouched, so the funnel stays open.
 */
function behindItsPlan(flag: FeatureFlagView | undefined, element: FeatureRoute['element']) {
  const plans = flag?.plans ?? [];
  if (plans.length === 0) return element;
  return createElement(RequirePlan, { plans }, element);
}

export function buildRoutes(
  flags: Record<string, FeatureFlagView>,
  role?: string,
): FeatureRoute[] {
  return listFeatures().flatMap((feature) => {
    const enabled = isAllowed(feature, flags, role);
    return feature.routes.map((route) => ({
      path: route.path,
      area: route.area ?? 'public',
      layout: route.layout ?? 'product',
      focus: route.focus,
      element: enabled ? behindItsPlan(flags[feature.key], route.element) : createElement(ComingSoon),
    }));
  });
}

export function useRegistryNavItems(area: FeatureNavArea = 'public'): FeatureNavItem[] {
  const { features, role } = useFeatureFlags();
  return buildNavItems(features, role, area);
}

export function useRegistryNavEntries(area: FeatureNavArea = 'public'): FeatureNavEntry[] {
  const { features, role } = useFeatureFlags();
  return buildNavEntries(features, role, area);
}

export function useRegistryRoutes(): FeatureRoute[] {
  const { features, role } = useFeatureFlags();
  return buildRoutes(features, role);
}
