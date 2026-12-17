import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import { getProfile } from '../../../utils/profile.js';
import type { LeaderboardBoard, LeaderboardPrivacy, LeaderboardScope } from '../types';
import { rankEntries } from './fixtures';

const friendEntries = [
  { id: 'stu_1', displayName: 'Amina', avatar: '', xp: 1840 },
  { id: 'stu_2', displayName: 'Noah', avatar: '', xp: 1620 },
  { id: 'stu_3', displayName: 'Zara', avatar: '', xp: 1510 },
  { id: 'usr_mock_student', displayName: 'Amaan Khan', avatar: '', xp: 1240 },
  { id: 'stu_5', displayName: 'Leo', avatar: '', xp: 980 },
];

let privacy: LeaderboardPrivacy = { all: true, year: true, class: true };

function profileYear(): string {
  if (typeof localStorage === 'undefined') return 'Year 7';
  try {
    const profile = getProfile() as {
      yearGroupName?: string;
      gradeName?: string;
    };
    return String(profile.yearGroupName || profile.gradeName || 'Year 7').trim() || 'Year 7';
  } catch {
    return 'Year 7';
  }
}

export const leaderboardHandlers = [
  http.get(api('/api/leaderboard'), ({ request }) => {
    const url = new URL(request.url);
    const scope = (url.searchParams.get('scope') || 'friends') as LeaderboardScope;
    const yearLabel = profileYear();
    const hidden = scope !== 'friends' && privacy[scope === 'all' ? 'all' : scope] === false;

    let entries = rankEntries(
      scope === 'year'
        ? [
            { id: 'stu_year_1', displayName: 'Hasan', avatar: '', xp: 2460 },
            { id: 'stu_year_2', displayName: 'Maisha Khan', avatar: '', xp: 1980 },
            { id: 'stu_year_3', displayName: 'Maham Malik', avatar: '', xp: 1710 },
            { id: 'usr_mock_student', displayName: 'Amaan Khan', avatar: '', xp: 1240 },
            { id: 'stu_year_4', displayName: 'Mark King', avatar: '', xp: 860 },
          ]
        : friendEntries,
    );

    if (hidden) {
      entries = entries.filter((row) => row.id !== 'usr_mock_student');
    }

    const meRow = entries.find((row) => row.id === 'usr_mock_student');
    const board: LeaderboardBoard = {
      scope,
      viewer: 'student',
      subjectId: 'usr_mock_student',
      subjectName: 'Amaan Khan',
      yearLabel,
      entries,
      me: {
        id: 'usr_mock_student',
        displayName: 'Amaan Khan',
        avatar: '',
        rank: hidden ? null : meRow?.rank ?? null,
        xp: 1240,
        hidden,
      },
      child: null,
      privacy,
      watchables: [],
      emptyReason: scope === 'class' ? undefined : undefined,
    };
    return HttpResponse.json(board);
  }),
  http.patch(api('/api/leaderboard/privacy'), async ({ request }) => {
    const body = (await request.json()) as Partial<LeaderboardPrivacy>;
    privacy = { ...privacy, ...body };
    return HttpResponse.json({ privacy });
  }),
  http.put(api('/api/leaderboard/friends'), async ({ request }) => {
    const body = (await request.json()) as { friendIds?: string[] };
    return HttpResponse.json({ friendIds: body.friendIds ?? [] });
  }),
];

export function resetLeaderboardMock() {
  privacy = { all: true, year: true, class: true };
}
