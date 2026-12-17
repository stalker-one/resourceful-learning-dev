import { http, HttpResponse } from 'msw';
import { examPlanHandlers } from '../features/exam-plan/mock/handlers';
import { targetGradeHandlers } from '../features/target-grade/mock/handlers';
import { learningAssistantHandlers } from '../features/learning-assistant/mock/handlers';
import { lessonStudioHandlers } from '../features/lesson-studio/mock/handlers';
import { testMeHandlers } from '../features/test-me/mock/handlers';
import { revisionRouletteHandlers } from '../features/revision-roulette/mock/handlers';
import { wordQuestHandlers } from '../features/word-quest/mock/handlers';
import { rewardsCentreHandlers } from '../features/rewards-centre/mock/handlers';
import { englishHubHandlers } from '../features/english-hub/mock/handlers';
import { leaderboardHandlers } from '../features/leaderboard/mock/handlers';
import { worksheetBuilderHandlers } from '../features/worksheet-builder/mock/handlers';
import { toolSuggestionsHandlers } from '../features/tools-hub/suggestions/mock/handlers';
import { api } from './apiPath';
import { curriculumHandlers } from './curriculumHandlers';
import { mockFeatures } from './fixtures/features';
import { sessionHandlers } from './sessionHandlers';

export const handlers = [
  http.get(api('/api/features'), () => HttpResponse.json(mockFeatures)),
  http.get(api('/api/tools-hub'), () => HttpResponse.json({ key: 'tools-hub', ok: true })),
  ...sessionHandlers,
  ...curriculumHandlers,
  ...worksheetBuilderHandlers,
  ...examPlanHandlers,
  ...targetGradeHandlers,
  ...learningAssistantHandlers,
  ...lessonStudioHandlers,
  ...testMeHandlers,
  ...revisionRouletteHandlers,
  ...wordQuestHandlers,
  ...rewardsCentreHandlers,
  ...englishHubHandlers,
  ...leaderboardHandlers,
  ...toolSuggestionsHandlers,
];
