/** Default sidebar shelves seeded when an article is created. */

export type NavGroupId = 'overview' | 'the-text' | 'explore' | 'exam';

export type SectionSeed = {
  key: string;
  navGroup: NavGroupId;
  navLabel: string;
  icon: string;
  pageEyebrow: string;
  pageTitle: string;
  pageDescription: string;
  sortOrder: number;
};

export const DEFAULT_SECTION_SEEDS: SectionSeed[] = [
  {
    key: 'overview',
    navGroup: 'overview',
    navLabel: 'Overview',
    icon: 'overview',
    pageEyebrow: 'OVERVIEW',
    pageTitle: 'Plot Summary',
    pageDescription:
      'Follow the story across each part. Understand the key events, how the characters develop and how the main themes unfold.',
    sortOrder: 0,
  },
  {
    key: 'full-text',
    navGroup: 'the-text',
    navLabel: 'Read the full text',
    icon: 'document',
    pageEyebrow: 'THE TEXT',
    pageTitle: 'Full text',
    pageDescription: 'Read the complete text with clear layout and useful notes.',
    sortOrder: 10,
  },
  {
    key: 'act-by-act',
    navGroup: 'the-text',
    navLabel: 'Act by act',
    icon: 'document',
    pageEyebrow: 'THE TEXT',
    pageTitle: 'Act by act',
    pageDescription: 'Break the text into acts and scenes with guided notes.',
    sortOrder: 20,
  },
  {
    key: 'characters',
    navGroup: 'explore',
    navLabel: 'Characters',
    icon: 'person',
    pageEyebrow: 'EXPLORE',
    pageTitle: 'Characters',
    pageDescription: 'Meet the key characters and how they change through the text.',
    sortOrder: 30,
  },
  {
    key: 'themes',
    navGroup: 'explore',
    navLabel: 'Themes',
    icon: 'bulb',
    pageEyebrow: 'EXPLORE',
    pageTitle: 'Themes',
    pageDescription: 'Explore the big ideas and how they appear in the text.',
    sortOrder: 40,
  },
  {
    key: 'context',
    navGroup: 'explore',
    navLabel: 'Context',
    icon: 'shield',
    pageEyebrow: 'EXPLORE',
    pageTitle: 'Context',
    pageDescription: 'Historical and literary context that unlocks deeper meaning.',
    sortOrder: 50,
  },
  {
    key: 'quotations',
    navGroup: 'explore',
    navLabel: 'Key quotations',
    icon: 'quote',
    pageEyebrow: 'EXPLORE',
    pageTitle: 'Key quotations',
    pageDescription: 'Essential lines to learn, explain and use in essays.',
    sortOrder: 60,
  },
  {
    key: 'music-video',
    navGroup: 'explore',
    navLabel: 'Music Video',
    icon: 'video',
    pageEyebrow: 'EXPLORE',
    pageTitle: 'Music Video',
    pageDescription: 'Watch and listen: the story told as a song.',
    sortOrder: 65,
  },
  {
    key: 'essay-plans',
    navGroup: 'exam',
    navLabel: 'Essay plans',
    icon: 'checklist',
    pageEyebrow: 'EXAM PREPARATION',
    pageTitle: 'Essay plans',
    pageDescription: 'Structured plans for common exam questions.',
    sortOrder: 70,
  },
  {
    key: 'final-quiz',
    navGroup: 'exam',
    navLabel: 'Final Challenge',
    icon: 'trophy',
    pageEyebrow: 'EXAM PREPARATION',
    pageTitle: 'Final Challenge',
    pageDescription: 'Test what you know about the whole text.',
    sortOrder: 80,
  },
];

/** Extract walkthrough left the sidebar for the Final Challenge (#997); older texts still have it. */
export const REPLACED_SECTION_KEY = 'extract-walkthrough';

export const NAV_GROUP_LABELS: Record<NavGroupId, string> = {
  overview: '',
  'the-text': 'THE TEXT',
  explore: 'EXPLORE',
  exam: 'EXAM PREPARATION',
};
