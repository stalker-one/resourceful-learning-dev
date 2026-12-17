import type { FeaturesResponse } from '@contracts/index';

/** Flags used when VITE_MOCK_API=true so Sprint 1 tool UIs can mount. */
export const mockFeatures: FeaturesResponse = {
  features: {
    'tools-hub': { enabled: true },
    'learning-assistant': { enabled: true },
    'worksheet-builder': { enabled: true },
    'exam-plan': { enabled: true },
    'grade-calculator': { enabled: true },
    'test-me': { enabled: true },
    'revision-roulette': { enabled: true },
    'word-quest': { enabled: true },
    'daily-challenge': { enabled: false },
    'mistake-bank': { enabled: false },
    'revise-now': { enabled: false },
    flashcards: { enabled: false },
    'quiz-battle': { enabled: false },
    'parent-brief': { enabled: false },
    'parent-hub': { enabled: true },
    'rewards-centre': { enabled: true },
    'english-hub': { enabled: true },
    leaderboard: { enabled: true },
    'ai-tutor': { enabled: false },
  },
};
