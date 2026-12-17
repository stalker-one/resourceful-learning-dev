import type { SuggestionComment, ToolSuggestion } from '../types';

export const seedSuggestions: ToolSuggestion[] = [
  {
    id: 's1',
    title: 'Multiplayer GCSE Quiz Battle',
    body: 'Real-time quiz battles with friends on GCSE topics.',
    category: 'games',
    status: 'under_review',
    upvotes: 124,
    voted: false,
    commentCount: 12,
    createdAt: '2026-01-10T12:00:00.000Z',
  },
  {
    id: 's2',
    title: 'Smart revision timetable',
    body: 'Build a weekly plan from my subjects and exam dates.',
    category: 'study_tools',
    status: 'in_development',
    upvotes: 89,
    voted: true,
    commentCount: 5,
    createdAt: '2026-01-08T09:00:00.000Z',
  },
  {
    id: 's3',
    title: 'Music theory mini-games',
    body: 'Short games for note reading and rhythm.',
    category: 'creative',
    status: 'launched',
    upvotes: 76,
    voted: false,
    commentCount: 3,
    createdAt: '2026-01-05T15:00:00.000Z',
  },
];

export const seedComments: Record<string, SuggestionComment[]> = {
  s1: [
    {
      id: 'c1',
      body: 'Would love team modes!',
      authorLabel: 'Learner',
      createdAt: '2026-01-11T10:00:00.000Z',
    },
  ],
};
