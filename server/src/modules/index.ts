import type { Express } from 'express';
import { isFeatureOn } from '../core/features/index.js';
import { logger } from '../core/logger/index.js';
import { adminPlansModule } from './admin-plans/index.js';
import { affiliatesModule } from './affiliates/index.js';
import { adminUsersModule } from './admin-users/index.js';
import { authModule } from './auth/index.js';
import { authMobileModule } from './auth-mobile/index.js';
import { billingModule } from './billing/index.js';
import { curriculumModule } from './curriculum/index.js';
import { englishHubModule } from './english-hub/index.js';
import { examPlanModule } from './exam-plan/index.js';
import { lessonStudioModule } from './lesson-studio/index.js';
import { targetGradeModule } from './target-grade/index.js';
import { gameIntegrationModule } from './game-integration/index.js';
import { featuresModule } from './features/index.js';
import { fileProxyModule } from './file-proxy/index.js';
import { flashcardsModule } from './flashcards/index.js';
import { friendsModule } from './friends/index.js';
import { healthModule } from './health/index.js';
import { jobsModule } from './jobs/index.js';
import { legacyModule } from './legacy/index.js';
import { parentHubModule } from './parent-hub/index.js';
import { revisionRouletteModule } from './revision-roulette/index.js';
import { testMeModule } from './test-me/index.js';
import { skillQuestQuizModule } from './skill-quest-quiz/index.js';
import { toolsHubModule } from './tools-hub/index.js';
import { worksheetTemplatesModule } from './worksheet-templates/index.js';
import { leaderboardModule } from './leaderboard/index.js';
import { learningAssistantModule } from './learning-assistant/index.js';
import { rewardsCentreModule } from './rewards-centre/index.js';
import { schoolHubModule } from './school-hub/index.js';
import { teacherHubModule } from './teacher-hub/index.js';
import { classroomsModule } from './classrooms/index.js';
import { worksheetsModule } from './worksheets/index.js';
import type { ModuleContext, ServerModule } from './types.js';

export type { ModuleContext, ServerModule } from './types.js';

/** Mount order matters only for overlapping prefixes; legacy goes last so new modules win a path. */
export function listModules(): ServerModule[] {
  return [healthModule, featuresModule, authModule, authMobileModule, adminPlansModule, adminUsersModule, billingModule, affiliatesModule, curriculumModule, jobsModule, toolsHubModule, skillQuestQuizModule, worksheetsModule, worksheetTemplatesModule, testMeModule, revisionRouletteModule, examPlanModule, lessonStudioModule, targetGradeModule, englishHubModule, parentHubModule, teacherHubModule, schoolHubModule, classroomsModule, rewardsCentreModule, friendsModule, leaderboardModule, flashcardsModule, learningAssistantModule, gameIntegrationModule, fileProxyModule, legacyModule];
}

/** Mounts every module whose feature flag (if any) is on; returns the keys that were mounted. */
export function registerModules(app: Express, ctx: ModuleContext, modules: ServerModule[] = listModules()): string[] {
  const mounted: string[] = [];
  for (const mod of modules) {
    // The flag alone decides mounting; role/plan limits (e.g. teachers only) apply per request.
    if (mod.feature && !isFeatureOn(mod.feature, ctx.config.featuresEnabled)) {
      logger.debug({ module: mod.key, feature: mod.feature }, 'module skipped: feature off');
      continue;
    }
    mod.mount(app, ctx);
    mounted.push(mod.key);
  }
  logger.info({ modules: mounted }, 'modules mounted');
  return mounted;
}
