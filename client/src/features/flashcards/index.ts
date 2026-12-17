import { createElement, lazy, Suspense } from 'react';
import type { ReactElement } from 'react';
import type { FeatureRegistration } from '../types';
import { FlashcardsSkeleton } from './components/FlashcardsSkeleton';

/** Behind the library's own shape while the chunk loads, never the global bar (#1007). */
function waiting(element: ReactElement, label: string): ReactElement {
  return createElement(Suspense, { fallback: createElement(FlashcardsSkeleton, { label }) }, element);
}

const FlashcardsPage = lazy(() => import('./pages/FlashcardsPage'));
const StudyPage = lazy(() => import('./pages/StudyPage'));
const MakeCardsPage = lazy(() => import('./pages/MakeCardsPage'));
const AllFlashcardsPage = lazy(() => import('./pages/AllFlashcardsPage'));

/**
 * Smart Flashcards (#69, #129; spec `docs/tools/smart-flashcards.md`).
 *
 * Three screens: the library, choosing what to make cards about, and one deck being studied.
 *
 * The middle one is the tool. A learner picks their place in the curriculum exactly as they do
 * for a worksheet or a test, and the engine writes the deck — the first cut of this feature
 * served only hand-entered decks and then grew a screen for typing your own, which is a worse
 * version of a thing the platform already does well.
 *
 * `/flashcards/new` is declared before `/flashcards/:deckId` for readability only — the router
 * ranks a static segment above a dynamic one whatever the order here.
 *
 * Each route waits behind the library's own skeleton rather than the global route loader
 * (#1007). The app-wide fallback is a bar on an empty screen with the footer under it; an inner
 * `Suspense` wins over the outer one, so the chunk now loads behind something page-shaped.
 *
 * `roles` is left off deliberately. A parent or teacher looking at the cards their child is being
 * given is a reasonable thing to want, and the plan gate in the feature catalogue is what decides
 * who may actually study.
 */
export const flashcardsFeature: FeatureRegistration = {
  key: 'flashcards',
  title: 'Flashcards',
  tagline: 'Flip, mark yourself, and let the tricky ones come back',
  group: 'create',
  routes: [
    {
      path: '/flashcards',
      element: waiting(createElement(FlashcardsPage), 'Loading your decks'),
      area: 'public',
    },
    {
      /*
       * Before `/flashcards/:deckId`, or the router reads "all" as a deck id (#1053). The
       * comment above says the ordering of `new` is for readability only; this one is not.
       */
      path: '/flashcards/all',
      element: waiting(createElement(AllFlashcardsPage), 'Loading the decks'),
      area: 'public',
    },
    {
      path: '/flashcards/new',
      element: waiting(createElement(MakeCardsPage), 'Loading the card maker'),
      area: 'public',
    },
    {
      path: '/flashcards/:deckId',
      element: waiting(createElement(StudyPage), 'Loading this deck'),
      area: 'public',
    },
  ],
  navItems: [{ label: 'Flashcards', path: '/flashcards', area: 'public' }],
};
