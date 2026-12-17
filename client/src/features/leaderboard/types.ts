export const LEADERBOARD_SCOPES = ['friends', 'class', 'year', 'all'] as const;
export type LeaderboardScope = (typeof LEADERBOARD_SCOPES)[number];

export type LeaderboardViewer = 'student' | 'parent' | 'teacher';

export type LeaderboardPrivacy = {
  all: boolean;
  year: boolean;
  class: boolean;
};

export type LeaderboardEntry = {
  id: string;
  displayName: string;
  avatar: string;
  rank: number;
  xp: number;
};

export type LeaderboardMe = {
  id: string;
  displayName: string;
  avatar: string;
  rank: number | null;
  xp: number;
  hidden: boolean;
};

export type LeaderboardChild = {
  id: string;
  displayName: string;
  avatar: string;
  rank: number | null;
  xp: number;
};

export type Watchable = { id: string; displayName: string };

export type LeaderboardBoard = {
  scope: LeaderboardScope;
  viewer: LeaderboardViewer;
  subjectId: string;
  subjectName: string;
  yearLabel: string;
  entries: LeaderboardEntry[];
  me: LeaderboardMe | null;
  child: LeaderboardChild | null;
  privacy: LeaderboardPrivacy;
  watchables: Watchable[];
  emptyReason?: 'no_friends' | 'no_class' | 'no_year' | 'no_students';
};
