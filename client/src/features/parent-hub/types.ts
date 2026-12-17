/**
 * Parent Hub HTTP contract (`docs/tools/parent-hub.md`). These move to `server/src/types` and are
 * imported through `@contracts/*` once the server module exports them.
 */

/** Cap on linked child profiles for Family Access (#463). */
export const FAMILY_SLOTS = 3;

/** `supervised`: a young child whose sessions the parent starts. `independent`: an older child revising alone. */
export type ChildMode = 'supervised' | 'independent';

export type ProgressTrend = 'up' | 'flat' | 'down';

export type ChildSummary = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  /** Hub year-group code, e.g. `Year 7`, `GCSE`. */
  yearGroup: string;
  keyStage: string;
  mode: ChildMode;
  /** Display name on the family picker. */
  username: string;
  /** Optional recovery email; null for young children with no mailbox. */
  email: string | null;
  /** ISO timestamp; null when the child has never signed in. */
  lastActiveAt: string | null;
  streakDays: number;
  xp: number;
  /** Minutes of learning since Monday 00:00 (Europe/London). */
  weekMinutes: number;
  weeklyGoalMinutes: number;
  /** Parent can stop the child sending or accepting friend requests (#534, #538). Default true. */
  allowFriendRequests?: boolean;
  /** 0–100 across every Skill Quest topic the child has started. */
  overallProgressPct: number;
  /** Topic names with the lowest recent mastery, weakest first. */
  focusAreas: string[];
};

export type SubjectProgress = {
  subject: string;
  progressPct: number;
  topicsCompleted: number;
  topicsTotal: number;
  trend: ProgressTrend;
};

export type ActivityKind = 'topic' | 'quiz' | 'test-me' | 'worksheet' | 'flashcards' | 'roulette' | 'english-hub';

export type ActivityItem = {
  id: string;
  kind: ActivityKind;
  title: string;
  subject: string;
  at: string;
  /** Present for scored activities (quizzes, Test Me). */
  scorePct?: number;
};

export type DayActivity = {
  /** `YYYY-MM-DD`, Monday first. */
  date: string;
  minutes: number;
};

/** What teachers set the child (#1071). */
export type ChildHomework = {
  id: string;
  type: string;
  title: string;
  subject: string;
  dueAt: string | null;
  done: boolean;
  href: string;
};

export type ChildDetail = ChildSummary & {
  subjects: SubjectProgress[];
  week: DayActivity[];
  recent: ActivityItem[];
  /** Absent from older answers. */
  homework?: ChildHomework[];
  /** The child's own Revision Planner for this week (#1130). */
  plans?: ChildPlan[];
};

export type ChildPlan = {
  id: string;
  date: string;
  time: string;
  subject: string;
  topic: string;
  duration: number;
  completed: boolean;
  kind: 'skillquest' | 'past-paper' | 'other';
};

export type ChildrenResponse = { children: ChildSummary[] };

export type NewChildInput = {
  name: string;
  /** Parent-set password the child enters after picking their name. */
  password: string;
  yearGroup: string;
  mode: ChildMode;
  weeklyGoalMinutes: number;
};

export type ChildAccountInput = {
  username?: string;
  email?: string | null;
};

/** Intersecting the two directly collapses fields; account fields are taken from ChildAccountInput. */
export type ChildSettingsInput = Omit<Partial<NewChildInput>, 'password' | keyof ChildAccountInput> &
  ChildAccountInput & {
    allowFriendRequests?: boolean;
  };

/**
 * Returned once when a child is created or their password is set/reset. The parent must share it —
 * the API never returns the password again.
 */
export type TemporaryPasswordResponse = {
  temporaryPassword: string;
};

/** Create response includes the password the parent just set (shown once). */
export type NewChildResponse = ChildSummary & TemporaryPasswordResponse;

/** The server has swapped the session cookies for the child's; the browser goes to `redirectTo`. */
export type SwitchResponse = {
  redirectTo: string;
  yearGroup?: string;
  keyStage?: string;
  allowFriendRequests?: boolean;
};

export type YearGroupOption = { id: string; name: string; keyStageId?: string };
