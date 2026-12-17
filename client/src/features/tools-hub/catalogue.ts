import type { FeatureFlagView, FeatureRegistration, ToolGroup } from '../types';

/**
 * What the Tools & Games hub knows about each tool.
 *
 * The registry decides whether a tool exists and where it lives; this file decides how it reads
 * on a card — the sentence under the title, the subject and level tags, the words on the button
 * and the artwork beside it (#189, artwork from #201). The feature flags decide the rest: an
 * enabled tool opens, a disabled one says Coming soon, whatever the catalogue claims.
 */

/** The filter row above the cards. */
export type ToolCategory = 'create' | 'plan' | 'revise' | 'games';

export const TOOL_CATEGORIES: { id: ToolCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'create', label: 'Create' },
  { id: 'plan', label: 'Plan' },
  { id: 'revise', label: 'Revise' },
  { id: 'games', label: 'Games' },
];

/** The sections down the page, in the order the client's layout puts them. */
export const TOOL_SECTIONS: { id: ToolCategory; label: string; blurb: string }[] = [
  { id: 'create', label: 'Create', blurb: 'Make something for your learning.' },
  { id: 'revise', label: 'Revise & Test', blurb: 'Turn learning into practice.' },
  { id: 'plan', label: 'Plan', blurb: 'Know what to do next.' },
  { id: 'games', label: 'Play', blurb: 'Learn without it feeling like revision.' },
];

const CATEGORY_OF: Record<ToolGroup, ToolCategory> = {
  create: 'create',
  plan: 'plan',
  test: 'revise',
  discover: 'revise',
  play: 'games',
};

export function categoryOf(group: ToolGroup | undefined): ToolCategory {
  return CATEGORY_OF[group ?? 'discover'];
}

/** Registry metadata for hub cards. Later tool PRs override the same key. */
export const TOOL_CATALOGUE: FeatureRegistration[] = [
  {
    key: 'worksheet-builder',
    title: 'Worksheet Builder',
    tagline: 'Perfect practice in seconds',
    icon: 'create',
    group: 'create',
    status: 'ready',
    routes: [{ path: '/worksheets', area: 'public', element: null }],
    navItems: [],
  },
  {
    key: 'exam-plan',
    title: 'My Exam Planner',
    tagline: 'One day at a time. Plan your exams and make time to revise.',
    icon: 'plan',
    group: 'plan',
    status: 'ready',
    routes: [{ path: '/exam-plan', area: 'public', element: null }],
    navItems: [],
  },
  {
    key: 'test-me',
    title: 'Test Me in 5',
    tagline: '5 minutes? See what you know.',
    icon: 'test',
    group: 'test',
    status: 'ready',
    routes: [{ path: '/test-me', area: 'public', element: null }],
    navItems: [],
  },
  {
    key: 'revision-roulette',
    title: 'Revision Roulette',
    tagline: "Don't know what to revise? Spin.",
    icon: 'discover',
    group: 'discover',
    status: 'ready',
    // `/roulette`, which is where the pages are actually registered. The card's link is this
    // path, so the two drifting apart sent everyone who clicked the card to an empty page (#277).
    routes: [{ path: '/roulette', area: 'public', element: null }],
    navItems: [],
  },
  {
    key: 'grade-calculator',
    title: 'Grade Target',
    tagline: 'The grade you are heading for, and what gets you to the one you want.',
    icon: 'target',
    group: 'discover',
    status: 'coming_soon',
    routes: [{ path: '/target-grade', area: 'public', element: null }],
    navItems: [],
  },
  {
    // MegaMind and BuzzOff take the places of Beat the Monster and Quiz Battle (#1210).
    key: 'megamind',
    title: 'MegaMind',
    tagline: 'A maths game for one: solve, score and climb.',
    icon: 'play',
    group: 'play',
    status: 'coming_soon',
    routes: [{ path: '/megamind', area: 'public', element: null }],
    navItems: [],
  },
  {
    key: 'buzz-off',
    title: 'BuzzOff',
    tagline: 'A spelling bee against your friends, live.',
    icon: 'play',
    group: 'play',
    status: 'coming_soon',
    routes: [{ path: '/buzz-off', area: 'public', element: null }],
    navItems: [],
  },
  {
    key: 'suspect',
    title: 'Suspect!',
    tagline: 'Someone’s not telling the truth.',
    icon: 'play',
    group: 'play',
    status: 'coming_soon',
    routes: [{ path: '/suspect', area: 'public', element: null }],
    navItems: [],
  },
  {
    key: 'word-shift',
    title: 'Word Shift',
    tagline: 'Change one letter. Find the route.',
    icon: 'play',
    group: 'play',
    status: 'coming_soon',
    routes: [{ path: '/word-shift', area: 'public', element: null }],
    navItems: [],
  },
  {
    key: 'lesson-studio',
    title: 'LessonStudio',
    tagline: 'Plan, teach and track lessons for every class.',
    icon: 'plan',
    group: 'plan',
    status: 'ready',
    routes: [{ path: '/lesson-studio', area: 'public', element: null }],
    navItems: [],
  },
  {
    key: 'flashcards',
    title: 'Flashcard Maker',
    tagline: 'Flashcards without building decks.',
    icon: 'play',
    group: 'create',
    status: 'coming_soon',
    routes: [{ path: '/flashcards', area: 'public', element: null }],
    navItems: [],
  },
  {
    key: 'ai-tutor',
    title: 'AI Tutor',
    tagline: 'Ask, unstick, and learn from your notes.',
    icon: 'tutor',
    group: 'discover',
    status: 'coming_soon',
    routes: [{ path: '/ai-tutor', area: 'public', element: null }],
    navItems: [],
  },
];

export type ToolPresentation = {
  /** The sentence on the card, in the learner's words rather than the registry's. */
  blurb: string;
  /** Who it is for: subject and level, as the mockups show them. */
  tags: string[];
  /** What the button says when the tool is open. */
  action: string;
  /** The client's illustration for this tool (#236). Photos live under `/images/tools/`. */
  art?: string;
  /** The deck gives each live tool a colour; the card and its button share it. */
  tone?: 'blue' | 'violet' | 'amber';
};

export const TOOL_PRESENTATION: Record<string, ToolPresentation> = {
  'worksheet-builder': {
    blurb: 'Create custom worksheets for any topic, any level.',
    tags: ['Any Subject', 'Any Level'],
    action: 'Build a worksheet',
    art: '/images/tools/worksheet-builder.jpg',
    tone: 'blue',
  },
  'revision-roulette': {
    blurb: 'Not sure what to revise? Let chance decide!',
    tags: ['GCSE', 'A Level'],
    action: 'Spin the wheel',
    art: '/images/tools/revision-roulette.jpg',
    tone: 'amber',
  },
  'test-me': {
    blurb: 'Short, sharp questions to test what you know.',
    tags: ['All Subjects', 'All Levels'],
    action: 'Start the timer',
    art: '/images/tools/test-me.jpg',
    tone: 'violet',
  },
  'exam-plan': {
    blurb: 'Your exam timetable, with your revision around it.',
    tags: ['GCSE', 'A Level'],
    action: 'Open Now',
    art: '/images/tools/my-exam-planner.jpeg',
    tone: 'blue',
  },
  flashcards: {
    blurb: 'Make flashcards to revise key knowledge.',
    tags: ['All Subjects', 'All Levels'],
    action: 'Open Now',
    art: '/images/tools/flashcard.jpeg',
    tone: 'violet',
  },
  megamind: {
    blurb: 'The maths game: solve questions on your own, score points and beat your best.',
    tags: ['Maths', 'Single Player'],
    action: 'Play Now',
    art: '/images/tools/megamind.jpeg',
    tone: 'blue',
  },
  'buzz-off': {
    blurb: 'A multiplayer spelling bee: join with a game code and spell against your friends live.',
    tags: ['English', 'Multiplayer'],
    action: 'Play Now',
    art: '/images/tools/buzz-off.jpeg',
    tone: 'amber',
  },
  suspect: {
    blurb: 'Someone’s not telling the truth. Find out who before they fool the class.',
    tags: ['All Subjects', 'All Levels'],
    action: 'Play Now',
    art: '/images/tools/suspect.jpeg',
    tone: 'violet',
  },
  'word-shift': {
    blurb: 'Change one letter at a time to find the route from word to word.',
    tags: ['English', 'All Levels'],
    action: 'Play Now',
    art: '/images/tools/word-shift.jpeg',
    tone: 'blue',
  },
  'grade-calculator': {
    blurb: 'See the marks you need on each paper to reach your target grade. Free when signed in.',
    tags: ['GCSE', 'A Level'],
    action: 'Open Now',
    art: '/images/tools/grade-target.jpeg',
  },
  'lesson-studio': {
    blurb: 'Timetable, class profiles and AI lesson plans in your school template.',
    tags: ['Teachers'],
    action: 'Open Now',
    art: '/images/tools/teacher-lesson-planner.jpeg',
    tone: 'amber',
  },
  'ai-tutor': {
    blurb: 'Ask a question, get unstuck, learn from your own notes.',
    tags: ['All Subjects', 'All Levels'],
    action: 'Open Now',
    art: '/images/tools/ai-tutor.jpeg',
  },
};

const FALLBACK: ToolPresentation = {
  blurb: '',
  tags: ['All Subjects'],
  action: 'Open Now',
  art: '/art/tools/toolkit.svg',
};

export type ToolCardModel = {
  key: string;
  title: string;
  tagline: string;
  blurb: string;
  tags: string[];
  action: string;
  art?: string;
  tone?: 'blue' | 'violet' | 'amber';
  icon: string;
  group: ToolGroup;
  category: ToolCategory;
  path: string;
  enabled: boolean;
  comingSoon: boolean;
  /** Switched on, but this viewer's plan does not include it — an upgrade, not a dead end. */
  lockedByPlan: boolean;
  /** The plans that would unlock it, so the card can say which one to buy. */
  unlockedBy: string[];
};

export function isToolEnabled(flags: Record<string, FeatureFlagView>, key: string): boolean {
  return Boolean(flags[key]?.enabled);
}

/**
 * Does this plan reach a tool?
 *
 * A flag with no `plans` is not plan-gated at all — the Worksheet Builder, whose free allowance
 * tiers it instead — so an empty list means everyone, including signed-out visitors.
 */
export function planAllows(flag: FeatureFlagView | undefined, plan?: string): boolean {
  const plans = flag?.plans ?? [];
  if (plans.length === 0) return true;
  return Boolean(plan && plans.includes(plan));
}

/** Who is looking: their active plan, and whether we have asked the server yet. */
export type ToolViewer = {
  /** The active plan id, or undefined for a free or signed-out visitor. */
  plan?: string;
  /**
   * `false` while the subscription request is still in flight.
   *
   * Nothing is locked until the answer is in: telling a paying customer for 200ms that they must
   * buy the plan they already own is worse than a lock appearing a moment late.
   */
  planKnown?: boolean;
};

export function buildToolCards(
  flags: Record<string, FeatureFlagView>,
  registered: FeatureRegistration[] = [],
  viewer: ToolViewer = {},
): ToolCardModel[] {
  return TOOL_CATALOGUE.map((item) => {
    const override = registered.find((feature) => feature.key === item.key);
    const merged = override ? { ...item, ...override } : item;
    const enabled = isToolEnabled(flags, merged.key);
    const presentation = TOOL_PRESENTATION[merged.key] ?? FALLBACK;
    return {
      key: merged.key,
      title: merged.title ?? merged.key,
      tagline: merged.tagline ?? '',
      blurb: presentation.blurb || (merged.tagline ?? ''),
      tags: presentation.tags,
      action: presentation.action,
      art: presentation.art,
      tone: presentation.tone,
      icon: merged.icon ?? 'create',
      group: merged.group ?? 'discover',
      category: categoryOf(merged.group),
      // A tool with nested pages registers `/lesson-studio/*`; its card opens the tool itself.
      path: (merged.routes[0]?.path ?? `/${merged.key}`).replace(/\/\*$/, '') || '/',
      enabled,
      comingSoon: !enabled,
      lockedByPlan:
        enabled && viewer.planKnown !== false && !planAllows(flags[merged.key], viewer.plan),
      unlockedBy: flags[merged.key]?.plans ?? [],
    };
  });
}

export function groupToolCards(
  cards: ToolCardModel[],
): { id: ToolCategory; label: string; blurb: string; cards: ToolCardModel[] }[] {
  return TOOL_SECTIONS.map((section) => ({
    ...section,
    cards: cards.filter((card) => card.category === section.id),
  })).filter((section) => section.cards.length > 0);
}

/** The tools a learner can open today — the row the hub opens with. */
export function availableTools(cards: ToolCardModel[]): ToolCardModel[] {
  // A tool their plan does not include is not one they can open, so it does not belong in the
  // row that says "start here"; it still appears in its section, locked, with the way to unlock.
  return cards.filter((card) => card.enabled && !card.lockedByPlan);
}

/** Free-text search over what a learner would actually type: a name, a subject, a kind of thing. */
export function searchTools(cards: ToolCardModel[], query: string): ToolCardModel[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return cards;
  return cards.filter((card) =>
    [card.title, card.blurb, card.tagline, ...card.tags].join(' ').toLowerCase().includes(needle),
  );
}

export function filterByCategory(
  cards: ToolCardModel[],
  category: ToolCategory | 'all',
): ToolCardModel[] {
  return category === 'all' ? cards : cards.filter((card) => card.category === category);
}

export function toolFraming(role?: string): { eyebrow: string; assignHint: boolean; lead: string } {
  if (role === 'parent') {
    return {
      eyebrow: 'For your child',
      assignHint: false,
      lead: 'Create, plan, practise and play — tools that make learning easier at home.',
    };
  }
  if (role === 'teacher') {
    return {
      eyebrow: 'Assign and set work',
      assignHint: true,
      lead: 'Create, plan, practise and play — tools you can set for a class in a couple of clicks.',
    };
  }
  return {
    eyebrow: 'Your learning toolkit',
    assignHint: false,
    lead: 'Create, plan, practise and play — tools that make learning easier.',
  };
}

export const BENEFITS: { icon: string; label: string }[] = [
  { icon: 'flash', label: 'Save time' },
  { icon: 'target', label: 'Study smarter' },
  { icon: 'game', label: 'Make learning fun' },
  { icon: 'trophy', label: 'Achieve more' },
];

export const ASSIGNABLE_TOOLS = new Set(['worksheet-builder', 'test-me', 'exam-plan']);
