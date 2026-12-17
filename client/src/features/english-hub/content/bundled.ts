/**
 * Macbeth's study pages, shipped with the client (#959).
 *
 * Characters, Themes, Context, Key Quotations, Essay Plans and Extract Walkthrough have no server
 * store yet. Until they do, a 404 for Macbeth is answered from this content instead of showing
 * Coming soon — the server's answer always wins once it exists (see `api.ts`). Read the Full Text,
 * Act by Act and their quizzes are server-only (#925, #928) and never come from here.
 *
 * What a learner does on these pages (saved and learned quotes, quizzes taken) is kept in their
 * browser until the server can store it.
 */

import { mockCharacter, mockCharacterSummaries, mockMacbethQuiz } from '../mock/characterFixtures';
import { mockContext, mockContextQuiz } from '../mock/contextFixtures';
import { mockAmbitionEssay, mockEssayQuiz, mockEssaySummaries } from '../mock/essayFixtures';
import { mockDaggerExtract, mockExtractQuiz, mockExtractSummaries } from '../mock/extractFixtures';
import { mockQuotationsResponse, mockQuoteQuizzes } from '../mock/quotationFixtures';
import { mockAmbitionQuiz, mockTheme, mockThemeSummaries, mockThemesRecommended } from '../mock/themeFixtures';
import type {
  CharacterResponse,
  CharactersResponse,
  ContextResponse,
  EssayResponse,
  EssaysResponse,
  ExtractResponse,
  ExtractsResponse,
  Quiz,
  QuizAttemptResult,
  QuotationProgress,
  QuotationsResponse,
  ThemeResponse,
  ThemesResponse,
} from '../types';

export const BUNDLED_SLUG = 'macbeth';

const QUIZZES: Record<string, Quiz> = Object.fromEntries(
  [mockMacbethQuiz, mockAmbitionQuiz, mockContextQuiz, mockEssayQuiz, mockExtractQuiz, ...mockQuoteQuizzes].map((q) => [
    q.key,
    q,
  ]),
);

/** Quiz keys these pages use. Act checks (`act-*`) and `final` are the server's alone (#928). */
export function isBundledQuizKey(quizKey: string): boolean {
  return /^(character|theme|context|quotes|essay|extract)-/.test(quizKey);
}

// —— the learner's own progress, in their browser ——

type Store = { completed: string[]; savedKeys: string[]; learnedKeys: string[] };

const storeKey = (slug: string) => `englishHub:${slug}:progress`;

function read(slug: string): Store {
  try {
    const raw = window.localStorage.getItem(storeKey(slug));
    const parsed = raw ? (JSON.parse(raw) as Partial<Store>) : {};
    return {
      completed: Array.isArray(parsed.completed) ? parsed.completed : [],
      savedKeys: Array.isArray(parsed.savedKeys) ? parsed.savedKeys : [],
      learnedKeys: Array.isArray(parsed.learnedKeys) ? parsed.learnedKeys : [],
    };
  } catch {
    return { completed: [], savedKeys: [], learnedKeys: [] };
  }
}

function write(slug: string, store: Store): void {
  try {
    window.localStorage.setItem(storeKey(slug), JSON.stringify(store));
  } catch {
    /* Private mode or storage full: progress lasts for the visit. */
  }
}

/** Units completed through quizzes with this prefix: `theme-ambition` → `ambition`. */
function completedUnits(slug: string, prefix: string): string[] {
  return read(slug)
    .completed.filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length));
}

/** The learner's own progress on these pages, for pages the server serves without it (#961). */
export const localProgress = {
  completed: (slug: string, prefix: string) => completedUnits(slug, prefix),
  completedKeys: (slug: string, prefix: string) => read(slug).completed.filter((k) => k.startsWith(prefix)),
  quotes: (slug: string): QuotationProgress => {
    const { savedKeys, learnedKeys } = read(slug);
    return { savedKeys, learnedKeys };
  },
};

// —— the pages ——

export const bundled = {
  characters: (slug: string): CharactersResponse | null =>
    slug === BUNDLED_SLUG
      ? { characters: mockCharacterSummaries, progress: { completedCharacterKeys: completedUnits(slug, 'character-') } }
      : null,

  character: (slug: string, key: string): CharacterResponse | null => {
    const character = slug === BUNDLED_SLUG ? mockCharacter(key) : null;
    return character ? { character } : null;
  },

  themes: (slug: string): ThemesResponse | null =>
    slug === BUNDLED_SLUG
      ? {
          themes: mockThemeSummaries,
          recommended: mockThemesRecommended,
          progress: { completedThemeKeys: completedUnits(slug, 'theme-') },
        }
      : null,

  theme: (slug: string, key: string): ThemeResponse | null => {
    const theme = slug === BUNDLED_SLUG ? mockTheme(key) : null;
    return theme ? { theme } : null;
  },

  context: (slug: string): ContextResponse | null =>
    slug === BUNDLED_SLUG
      ? { context: mockContext, progress: { completedKeys: read(slug).completed.filter((k) => k.startsWith('context-')) } }
      : null,

  quotations: (slug: string): QuotationsResponse | null => {
    if (slug !== BUNDLED_SLUG) return null;
    const { savedKeys, learnedKeys } = read(slug);
    return { ...mockQuotationsResponse, progress: { savedKeys, learnedKeys } };
  },

  essays: (slug: string): EssaysResponse | null =>
    slug === BUNDLED_SLUG
      ? {
          essays: mockEssaySummaries,
          guidedKey: mockAmbitionEssay.key,
          progress: { completedKeys: completedUnits(slug, 'essay-') },
        }
      : null,

  essay: (slug: string, key: string): EssayResponse | null =>
    slug === BUNDLED_SLUG && key === mockAmbitionEssay.key ? { essay: mockAmbitionEssay } : null,

  extracts: (slug: string): ExtractsResponse | null =>
    slug === BUNDLED_SLUG
      ? { extracts: mockExtractSummaries, progress: { completedKeys: completedUnits(slug, 'extract-') } }
      : null,

  extract: (slug: string, key: string): ExtractResponse | null =>
    slug === BUNDLED_SLUG && key === mockDaggerExtract.key ? { extract: mockDaggerExtract } : null,

  quiz: (slug: string, quizKey: string): Quiz | null =>
    slug === BUNDLED_SLUG && isBundledQuizKey(quizKey) ? (QUIZZES[quizKey] ?? null) : null,

  /** Marks the attempt here; no XP, because the server has not seen it. */
  attempt(slug: string, quiz: Quiz, answers: { questionId: string; optionId: string }[]): QuizAttemptResult {
    const chosen = new Map(answers.map((a) => [a.questionId, a.optionId]));
    const correct = quiz.questions.filter((q) => chosen.get(q.id) === q.answerId).length;
    const store = read(slug);
    // Quote practice can be repeated for ever and completes nothing.
    if (!quiz.key.startsWith('quotes-') && !store.completed.includes(quiz.key)) {
      store.completed = [...store.completed, quiz.key];
      write(slug, store);
    }
    const prefix = quiz.key.slice(0, quiz.key.indexOf('-') + 1);
    return {
      correct,
      total: quiz.questions.length,
      xpAwarded: 0,
      completedKeys: prefix === 'context-' ? store.completed.filter((k) => k.startsWith(prefix)) : completedUnits(slug, prefix),
    };
  },

  quotationProgress(slug: string, quoteKey: string, change: { saved?: boolean; learned?: boolean }): QuotationProgress {
    const store = read(slug);
    const flip = (list: string[], on: boolean | undefined) =>
      on === undefined ? list : on ? [...new Set([...list, quoteKey])] : list.filter((k) => k !== quoteKey);
    store.savedKeys = flip(store.savedKeys, change.saved);
    store.learnedKeys = flip(store.learnedKeys, change.learned);
    write(slug, store);
    return { savedKeys: store.savedKeys, learnedKeys: store.learnedKeys };
  },
};
