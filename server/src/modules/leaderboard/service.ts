import mongoose, { isValidObjectId } from 'mongoose';
import { AppError } from '../../core/errors/index.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import User from '../../legacy/models/User.js';
import { gameXpByUser } from '../../core/xp/index.js';
import { boardXpFor } from './demoXp.js';
import { DEFAULT_PRIVACY, LeaderboardSettings, type LeaderboardPrivacy } from './model.js';
import type { LeaderboardScope } from './schemas.js';

export type ViewerRole = 'student' | 'parent' | 'teacher';

export type PublicEntry = {
  id: string;
  displayName: string;
  avatar: string;
  rank: number;
  xp: number;
};

export type Watchable = { id: string; displayName: string };

export type BoardResult = {
  scope: LeaderboardScope;
  viewer: ViewerRole;
  subjectId: string;
  subjectName: string;
  yearLabel: string;
  entries: PublicEntry[];
  me: { id: string; displayName: string; avatar: string; rank: number | null; xp: number; hidden: boolean } | null;
  child: { id: string; displayName: string; avatar: string; rank: number | null; xp: number } | null;
  privacy: LeaderboardPrivacy;
  watchables: Watchable[];
  emptyReason?: 'no_friends' | 'no_class' | 'no_year' | 'no_students';
};

type LinkDoc = { teacherId: unknown; studentId: unknown };
type ChildDoc = { parentId: unknown; userId: unknown; yearGroup?: string };
type SettingsLean = {
  userId: unknown;
  privacy?: Partial<LeaderboardPrivacy>;
  yearGroup?: string;
  friendIds?: unknown[];
};

const MAX_ROWS = 100;

function asId(value: unknown): string {
  return String(value ?? '');
}

function publicName(name: unknown): string {
  const text = String(name || '').trim();
  if (!text || text.includes('@')) return 'Student';
  return text.slice(0, 80);
}

function privacyOf(doc: SettingsLean | null | undefined): LeaderboardPrivacy {
  return {
    all: doc?.privacy?.all !== false,
    year: doc?.privacy?.year !== false,
    class: doc?.privacy?.class !== false,
  };
}

function teacherStudentModel() {
  return mongoose.models.TeacherStudent as mongoose.Model<LinkDoc> | undefined;
}

function parentChildModel() {
  return mongoose.models.ParentChild as mongoose.Model<ChildDoc> | undefined;
}

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids.filter(Boolean))];
}

function assignRanks(rows: Array<{ id: string; displayName: string; avatar: string; xp: number }>): PublicEntry[] {
  const sorted = [...rows].sort((a, b) => b.xp - a.xp || a.displayName.localeCompare(b.displayName) || a.id.localeCompare(b.id));
  const byId = new Map<string, PublicEntry>();
  let lastXp: number | null = null;
  let lastRank = 0;
  sorted.forEach((row, index) => {
    if (byId.has(row.id)) return;
    const rank = lastXp === row.xp ? lastRank : index + 1;
    lastXp = row.xp;
    lastRank = rank;
    byId.set(row.id, { id: row.id, displayName: row.displayName, avatar: row.avatar, rank, xp: row.xp });
  });
  return [...byId.values()].sort((a, b) => a.rank - b.rank || a.displayName.localeCompare(b.displayName)).slice(0, MAX_ROWS);
}

async function xpByUser(userIds?: string[]): Promise<Map<string, number>> {
  const match = userIds?.length ? { userId: { $in: userIds.map((id) => new mongoose.Types.ObjectId(id)) } } : {};
  const rows = await SkillProgress.aggregate<{ _id: unknown; xp: number }>([
    ...(Object.keys(match).length ? [{ $match: match }] : []),
    { $group: { _id: '$userId', xp: { $sum: '$points' } } },
  ]);
  const xp = new Map(rows.map((row) => [asId(row._id), Number(row.xp) || 0]));
  // Game XP counts in the same total (#993).
  for (const [id, gained] of await gameXpByUser(userIds)) xp.set(id, (xp.get(id) ?? 0) + gained);
  return xp;
}

async function settingsByUser(userIds: string[]): Promise<Map<string, SettingsLean>> {
  if (!userIds.length) return new Map();
  const rows = await LeaderboardSettings.find({ userId: { $in: userIds } }).lean<SettingsLean[]>();
  return new Map(rows.map((row) => [asId(row.userId), row]));
}

function sameYear(left: string, right: string): boolean {
  const a = left.trim().toLowerCase().replace(/\s+/g, ' ');
  const b = right.trim().toLowerCase().replace(/\s+/g, ' ');
  return Boolean(a) && a === b;
}

async function yearGroupOf(userId: string, settings?: SettingsLean | null): Promise<string> {
  const stored = String(settings?.yearGroup || '').trim();
  if (stored) return stored;
  const ParentChild = parentChildModel();
  if (!ParentChild || !isValidObjectId(userId)) return '';
  const child = await ParentChild.findOne({ userId }).select('yearGroup').lean<ChildDoc | null>();
  return String(child?.yearGroup || '').trim();
}

async function classmateIds(studentId: string): Promise<string[]> {
  const TeacherStudent = teacherStudentModel();
  if (!TeacherStudent || !isValidObjectId(studentId)) return [];
  const mine = await TeacherStudent.find({ studentId }).select('teacherId').lean<LinkDoc[]>();
  const teacherIds = uniqueIds(mine.map((link) => asId(link.teacherId)));
  if (!teacherIds.length) return [];
  const rows = await TeacherStudent.find({ teacherId: { $in: teacherIds } }).select('studentId').lean<LinkDoc[]>();
  return uniqueIds(rows.map((link) => asId(link.studentId)));
}

async function teacherStudentIds(teacherId: string): Promise<string[]> {
  const TeacherStudent = teacherStudentModel();
  if (!TeacherStudent || !isValidObjectId(teacherId)) return [];
  const rows = await TeacherStudent.find({ teacherId }).select('studentId').lean<LinkDoc[]>();
  return uniqueIds(rows.map((link) => asId(link.studentId)));
}

async function parentChildren(parentId: string): Promise<Array<{ id: string; yearGroup: string }>> {
  const ParentChild = parentChildModel();
  if (!ParentChild || !isValidObjectId(parentId)) return [];
  const rows = await ParentChild.find({ parentId }).sort({ createdAt: 1 }).select('userId yearGroup').lean<ChildDoc[]>();
  return rows.map((row) => ({ id: asId(row.userId), yearGroup: String(row.yearGroup || '').trim() }));
}

function mutualFriends(subjectId: string, mine: string[], byUser: Map<string, SettingsLean>): string[] {
  const mineSet = new Set(mine.map(String));
  return [...mineSet].filter((id) => {
    if (id === subjectId) return false;
    const theirs = (byUser.get(id)?.friendIds ?? []).map(asId);
    return theirs.includes(subjectId);
  });
}

function allowedForScope(scope: LeaderboardScope, privacy: LeaderboardPrivacy): boolean {
  if (scope === 'friends') return true;
  if (scope === 'all') return privacy.all;
  if (scope === 'year') return privacy.year;
  return privacy.class;
}

async function resolveSubject(input: {
  viewerId: string;
  viewerRole: ViewerRole;
  childId?: string;
}): Promise<{ subjectId: string; watchables: Watchable[]; authorisedExtras: Set<string> }> {
  if (input.viewerRole === 'student') {
    return { subjectId: input.viewerId, watchables: [], authorisedExtras: new Set([input.viewerId]) };
  }

  if (input.viewerRole === 'parent') {
    const children = await parentChildren(input.viewerId);
    if (!children.length) {
      throw new AppError('LEADERBOARD_NO_CHILDREN', 404, 'No linked children to show on a leaderboard.');
    }
    const users = await User.find({ _id: { $in: children.map((child) => child.id) }, role: 'student' })
      .select('name')
      .lean();
    const nameById = new Map(users.map((user) => [asId(user._id), publicName(user.name)]));
    const watchables = children
      .filter((child) => nameById.has(child.id))
      .map((child) => ({ id: child.id, displayName: nameById.get(child.id) || 'Student' }));
    const requested = input.childId && watchables.some((child) => child.id === input.childId) ? input.childId : watchables[0]?.id;
    if (!requested) {
      throw new AppError('LEADERBOARD_NO_CHILDREN', 404, 'No linked children to show on a leaderboard.');
    }
    if (input.childId && input.childId !== requested && !watchables.some((child) => child.id === input.childId)) {
      throw AppError.forbidden('That child is not linked to this parent account.');
    }
    return { subjectId: requested, watchables, authorisedExtras: new Set([requested]) };
  }

  const linked = await teacherStudentIds(input.viewerId);
  return { subjectId: input.viewerId, watchables: [], authorisedExtras: new Set(linked) };
}

export async function getBoard(input: {
  viewerId: string;
  viewerRole: ViewerRole;
  scope: LeaderboardScope;
  childId?: string;
}): Promise<BoardResult> {
  const { subjectId, watchables, authorisedExtras } = await resolveSubject(input);
  const subjectUser = await User.findById(subjectId).select('name role').lean();
  if (input.viewerRole === 'student' && subjectUser?.role !== 'student') {
    throw AppError.forbidden('Leaderboard competition is for student accounts.');
  }
  if (input.viewerRole !== 'teacher' && subjectUser?.role !== 'student') {
    throw AppError.notFound('Student not found');
  }

  const subjectSettings = isValidObjectId(subjectId)
    ? await LeaderboardSettings.findOne({ userId: subjectId }).lean<SettingsLean | null>()
    : null;
  const yearLabel = input.viewerRole === 'teacher' ? '' : await yearGroupOf(subjectId, subjectSettings);
  const privacy = privacyOf(subjectSettings);
  const subjectName = publicName(subjectUser?.name);

  let candidateIds: string[] = [];
  let emptyReason: BoardResult['emptyReason'];

  if (input.scope === 'friends') {
    if (input.viewerRole === 'teacher') {
      emptyReason = 'no_friends';
    } else {
      const mine = (subjectSettings?.friendIds ?? []).map(asId);
      const friendSettings = await settingsByUser(mine);
      candidateIds = uniqueIds([subjectId, ...mutualFriends(subjectId, mine, friendSettings)]);
      if (candidateIds.length <= 1) emptyReason = 'no_friends';
    }
  } else if (input.scope === 'class') {
    if (input.viewerRole === 'teacher') {
      candidateIds = [...authorisedExtras];
    } else {
      candidateIds = await classmateIds(subjectId);
    }
    if (!candidateIds.length) emptyReason = 'no_class';
  } else if (input.scope === 'year') {
    if (input.viewerRole === 'teacher') {
      candidateIds = [...authorisedExtras];
    } else {
      const students = await User.find({ role: 'student' }).select('_id').lean();
      const studentIds = uniqueIds(students.map((row) => asId(row._id)));
      const yearSettings = await settingsByUser(studentIds);
      const ParentChild = parentChildModel();
      const familyRows = ParentChild && studentIds.length
        ? await ParentChild.find({ userId: { $in: studentIds } }).select('userId yearGroup').lean<ChildDoc[]>()
        : [];
      const familyYear = new Map(familyRows.map((row) => [asId(row.userId), String(row.yearGroup || '').trim()]));
      // A blank year is not "the same year". Otherwise every student who never
      // saved one appears on every My Year board.
      candidateIds = yearLabel
        ? studentIds.filter((id) => {
            const stored = String(yearSettings.get(id)?.yearGroup || familyYear.get(id) || '').trim();
            return sameYear(stored, yearLabel);
          })
        : [];
      if (!candidateIds.length) emptyReason = yearLabel ? 'no_students' : 'no_year';
    }
  } else {
    const students = await User.find({ role: 'student' }).select('_id').lean();
    candidateIds = uniqueIds(students.map((row) => asId(row._id)));
    if (!candidateIds.length) emptyReason = 'no_students';
  }

  candidateIds = uniqueIds(candidateIds);
  const users = candidateIds.length
    ? // Test accounts made for the game integration never appear on a leaderboard (#993).
      await User.find({ _id: { $in: candidateIds }, role: 'student', isTestAccount: { $ne: true } }).select('name').lean()
    : [];
  const userMap = new Map(users.map((user) => [asId(user._id), user]));
  const liveIds = [...userMap.keys()];
  const [xpMap, settingsMap] = await Promise.all([xpByUser(liveIds), settingsByUser(liveIds)]);

  const visibleIds = liveIds.filter((id) => {
    if (input.viewerRole === 'parent' && id === subjectId) return true;
    if (input.viewerRole === 'teacher' && input.scope === 'class' && authorisedExtras.has(id)) return true;
    return allowedForScope(input.scope, privacyOf(settingsMap.get(id)));
  });

  const entries = assignRanks(
    visibleIds.map((id) => ({
      id,
      displayName: publicName(userMap.get(id)?.name),
      avatar: '',
      xp: boardXpFor(id, xpMap.get(id) || 0, subjectId),
    })),
  );

  const subjectXp = xpMap.get(subjectId) || 0;
  const subjectRow = entries.find((row) => row.id === subjectId);
  const hiddenFromBoard =
    input.viewerRole === 'student' && input.scope !== 'friends' && !allowedForScope(input.scope, privacy);

  const me =
    input.viewerRole === 'student'
      ? {
          id: subjectId,
          displayName: subjectName,
          avatar: '',
          rank: hiddenFromBoard ? null : subjectRow?.rank ?? null,
          xp: subjectXp,
          hidden: hiddenFromBoard,
        }
      : null;

  const child =
    input.viewerRole === 'parent'
      ? {
          id: subjectId,
          displayName: subjectName,
          avatar: '',
          rank: subjectRow?.rank ?? null,
          xp: subjectXp,
        }
      : null;

  if (input.scope === 'year' && !yearLabel && input.viewerRole !== 'teacher') {
    emptyReason = 'no_year';
  }

  return {
    scope: input.scope,
    viewer: input.viewerRole,
    subjectId,
    subjectName,
    yearLabel,
    entries,
    me,
    child,
    privacy,
    watchables,
    emptyReason: entries.length === 0 ? emptyReason || 'no_students' : undefined,
  };
}

export async function savePrivacy(
  userId: string,
  patch: Partial<LeaderboardPrivacy> & { yearGroup?: string },
): Promise<LeaderboardPrivacy & { yearGroup: string }> {
  const current = await LeaderboardSettings.findOne({ userId });
  const privacy: LeaderboardPrivacy = {
    all: patch.all ?? current?.privacy?.all ?? DEFAULT_PRIVACY.all,
    year: patch.year ?? current?.privacy?.year ?? DEFAULT_PRIVACY.year,
    class: patch.class ?? current?.privacy?.class ?? DEFAULT_PRIVACY.class,
  };
  const yearGroup = patch.yearGroup !== undefined ? patch.yearGroup.trim() : String(current?.yearGroup || '');
  const saved = await LeaderboardSettings.findOneAndUpdate(
    { userId },
    { $set: { privacy, yearGroup } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  return { ...privacyOf(saved), yearGroup: String(saved?.yearGroup || '') };
}

export async function saveFriends(userId: string, rawIds: string[]): Promise<string[]> {
  const unique = uniqueIds(rawIds.filter((id) => isValidObjectId(id) && id !== userId));
  const students = unique.length
    ? await User.find({ _id: { $in: unique }, role: 'student' }).select('_id').lean()
    : [];
  const friendIds = students.map((row) => row._id);
  await LeaderboardSettings.findOneAndUpdate(
    { userId },
    { $set: { friendIds } },
    { upsert: true, setDefaultsOnInsert: true },
  );
  return friendIds.map(asId);
}

export function asViewerRole(role: string): ViewerRole {
  if (role === 'student' || role === 'parent' || role === 'teacher') return role;
  throw AppError.forbidden('Leaderboards are for students, parents and teachers.');
}
