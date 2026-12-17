import { generateTemporaryPassword, suggestUsername } from './account';
import type {
  ChildDetail,
  ChildSettingsInput,
  ChildSummary,
  DayActivity,
  NewChildInput,
  NewChildResponse,
  TemporaryPasswordResponse,
} from './types';

const STORAGE_PREFIX = 'rl.parent-hub.family.';

export function parentStorageKey(user: { id?: string; email?: string } | null | undefined): string {
  return user?.id || user?.email || 'parent';
}

function emptyWeek(): DayActivity[] {
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    return { date: day.toISOString().slice(0, 10), minutes: 0 };
  });
}

export function toSummary(child: ChildDetail): ChildSummary {
  const { subjects, week, recent, ...rest } = child;
  void subjects;
  void week;
  void recent;
  return rest;
}

function blankChild(id: string, input: NewChildInput): ChildDetail {
  return {
    id,
    name: input.name,
    yearGroup: input.yearGroup,
    keyStage: '',
    mode: input.mode,
    weeklyGoalMinutes: input.weeklyGoalMinutes,
    allowFriendRequests: true,
    username: suggestUsername(input.name),
    email: null,
    lastActiveAt: null,
    streakDays: 0,
    xp: 0,
    weekMinutes: 0,
    overallProgressPct: 0,
    focusAreas: [],
    subjects: [],
    week: emptyWeek(),
    recent: [],
  };
}

function read(parentId: string): ChildDetail[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + parentId);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChildDetail[];
    if (!Array.isArray(parsed)) return [];
    // Older local families may predate username/email — fill them in.
    return parsed.map((child) => ({
      ...child,
      username: child.username || suggestUsername(child.name),
      email: child.email ?? null,
      allowFriendRequests: child.allowFriendRequests !== false,
    }));
  } catch {
    return [];
  }
}

function write(parentId: string, children: ChildDetail[]): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(STORAGE_PREFIX + parentId, JSON.stringify(children));
}

export function listLocalFamily(parentId: string): ChildDetail[] {
  return read(parentId);
}

export function getLocalChild(parentId: string, id: string): ChildDetail | undefined {
  return read(parentId).find((child) => child.id === id);
}

export function addLocalChild(parentId: string, input: NewChildInput): NewChildResponse {
  const children = read(parentId);
  const id = `child_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const child = blankChild(id, input);
  write(parentId, [...children, child]);
  return { ...toSummary(child), temporaryPassword: input.password };
}

export function updateLocalChild(parentId: string, id: string, input: ChildSettingsInput): ChildSummary | undefined {
  const children = read(parentId);
  const current = children.find((child) => child.id === id);
  if (!current) return undefined;
  const next = {
    ...current,
    ...input,
    username: input.username !== undefined ? input.username.trim() : current.username,
    email: input.email !== undefined ? (input.email?.trim() || null) : current.email,
  };
  write(parentId, children.map((child) => (child.id === id ? next : child)));
  return toSummary(next);
}

/** Local stand-in when the parent API is unavailable. */
export function resetLocalChildPassword(
  parentId: string,
  id: string,
  password?: string,
): TemporaryPasswordResponse | undefined {
  const child = getLocalChild(parentId, id);
  if (!child) return undefined;
  return { temporaryPassword: password && password.length >= 4 ? password : generateTemporaryPassword() };
}

export function deleteLocalChild(parentId: string, id: string): boolean {
  const children = read(parentId);
  const next = children.filter((child) => child.id !== id);
  if (next.length === children.length) return false;
  write(parentId, next);
  return true;
}
