import mongoose from 'mongoose';
import QuizAttempt from '../../legacy/models/QuizAttempt.js';
import SchoolSubject from '../../legacy/models/SchoolSubject.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import Topic from '../../legacy/models/Topic.js';
import { gameXpByUser } from '../../core/xp/index.js';
import { LearningActivity } from '../../core/learningProfile/index.js';
import { myHomework } from '../teacher-hub/homework.js';
import { plansOnDays } from './revisionPlans.js';
import { StudyTimeDay } from './studyTime.js';
import { addDaysYmd, londonYmd, weekDates } from './week.js';
import type { ChildDetailDto, ChildSummaryDto } from './model.js';

const QUIZ_MIN_PER_QUESTION = 1.5;
const QUIZ_MIN_FLOOR = 5;
const QUIZ_MIN_CAP = 25;
/** How far back a streak is looked for. */
const STREAK_LOOKBACK_DAYS = 60;
/** Minutes a logged activity counts for when it does not say (#1071). */
const ACTIVITY_MINUTES: Record<string, number> = {
  'english-hub.quiz': 8,
  'flashcards.reviewed': 5,
  'challenge.completed': 10,
  // Making a worksheet is not studying it.
  'worksheet.generated': 0,
};

type ActivityRow = {
  _id: unknown;
  userId: string;
  feature: string;
  kind: string;
  ref?: string;
  minutes?: number;
  meta?: Record<string, unknown>;
  at: Date;
};

/** A logged activity as the parent reads it in Recent activity. */
function recentFromActivity(row: ActivityRow): ChildDetailDto['recent'][number] | null {
  const meta = row.meta ?? {};
  const at = new Date(row.at).toISOString();
  const id = String(row._id);
  if (row.kind === 'flashcards.reviewed') {
    return { id, kind: 'flashcards', title: String(meta.deck || 'Flashcards'), subject: 'Flashcards', at };
  }
  if (row.kind === 'challenge.completed') {
    return { id, kind: 'roulette', title: String(meta.title || meta.topic || 'Revision Roulette challenge'), subject: String(meta.subject || 'Revision Roulette'), at };
  }
  if (row.kind === 'english-hub.quiz') {
    const total = Number(meta.total || 0);
    return {
      id,
      kind: 'english-hub',
      title: 'English Hub quiz',
      subject: 'English',
      at,
      ...(total ? { scorePct: Math.round((Number(meta.correct || 0) / total) * 100) } : {}),
    };
  }
  if (row.kind === 'worksheet.generated') {
    return { id, kind: 'worksheet', title: 'Worksheet', subject: 'Worksheet Builder', at };
  }
  return null;
}

export type LearnerStats = Pick<
  ChildSummaryDto,
  'weekMinutes' | 'streakDays' | 'xp' | 'lastActiveAt' | 'overallProgressPct' | 'focusAreas'
> &
  Pick<ChildDetailDto, 'subjects' | 'week' | 'recent' | 'homework' | 'plans'>;

function quizMinutes(totalQuestions: number): number {
  const n = Number(totalQuestions) || 5;
  return Math.max(QUIZ_MIN_FLOOR, Math.min(QUIZ_MIN_CAP, Math.round(n * QUIZ_MIN_PER_QUESTION)));
}

function emptyStats(now = new Date()): LearnerStats {
  return {
    weekMinutes: 0,
    streakDays: 0,
    xp: 0,
    lastActiveAt: null,
    overallProgressPct: 0,
    focusAreas: [],
    subjects: [],
    week: weekDates(now).map((date) => ({ date, minutes: 0 })),
    recent: [],
    homework: [],
    plans: [],
  };
}

function streakFromDays(activeDays: Set<string>, now = new Date()): number {
  let streak = 0;
  let cursor = londonYmd(now);
  while (activeDays.has(cursor)) {
    streak += 1;
    cursor = addDaysYmd(cursor, -1);
  }
  return streak;
}

export async function learnerStatsFor(
  studentIds: string[],
  now = new Date(),
  options: { homework?: boolean } = {},
): Promise<Map<string, LearnerStats>> {
  const out = new Map<string, LearnerStats>();
  for (const id of studentIds) out.set(id, emptyStats(now));
  if (studentIds.length === 0) return out;

  const ids = studentIds
    .filter((id) => mongoose.isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  if (ids.length === 0) return out;

  const days = weekDates(now);
  const weekStartYmd = days[0];
  const weekEndYmd = addDaysYmd(days[6], 1);
  const weekStart = new Date(`${weekStartYmd}T00:00:00.000Z`);
  const weekEnd = new Date(`${weekEndYmd}T00:00:00.000Z`);

  const lookbackYmd = addDaysYmd(londonYmd(now), -STREAK_LOOKBACK_DAYS);
  const lookback = new Date(`${lookbackYmd}T00:00:00.000Z`);
  const [attempts, progress, recorded, activities] = await Promise.all([
    QuizAttempt.find({ userId: { $in: ids } })
      .sort({ createdAt: -1 })
      .limit(ids.length * 40)
      .lean(),
    SkillProgress.find({ userId: { $in: ids } }).lean(),
    // Study time is reported from every learner page (#1071); the whole look-back feeds the streak.
    StudyTimeDay.find({ userId: { $in: ids }, date: { $gte: lookbackYmd, $lte: days[6] } }).lean(),
    // Worksheets, flashcards, Revision Roulette and English Hub quizzes log here (#1071).
    LearningActivity.find({ userId: { $in: studentIds.map(String) }, at: { $gte: lookback } })
      .sort({ at: -1 })
      .limit(ids.length * 200)
      .lean() as Promise<ActivityRow[]>,
  ]);

  const topicIds = [...new Set(progress.map((row) => String(row.skillId)))].filter((id) =>
    mongoose.isValidObjectId(id),
  );
  const topics = topicIds.length
    ? await Topic.find({ _id: { $in: topicIds } }).select('name subjectId').lean()
    : [];
  const subjectIds = [...new Set(topics.map((topic) => String(topic.subjectId)))];
  const subjects = subjectIds.length
    ? await SchoolSubject.find({ _id: { $in: subjectIds } }).select('name').lean()
    : [];
  const subjectName = new Map(subjects.map((row) => [String(row._id), row.name]));
  const topicMeta = new Map(
    topics.map((topic) => [
      String(topic._id),
      { name: topic.name, subject: subjectName.get(String(topic.subjectId)) || 'Skill Quest' },
    ]),
  );

  // Game XP counts in a child's XP too (#993).
  const gameXp = await gameXpByUser(studentIds.map((id) => String(id)));

  for (const id of studentIds) {
    const uid = String(id);
    const mineAttempts = attempts.filter((row) => String(row.userId) === uid);
    const mineProgress = progress.filter((row) => String(row.userId) === uid);
    const mineRecorded = recorded.filter((row) => String(row.userId) === uid);
    const mineActivity = activities.filter((row) => String(row.userId) === uid);
    const stats = out.get(uid) || emptyStats(now);

    stats.xp = mineProgress.reduce((sum, row) => sum + Number(row.points || 0), 0) + (gameXp.get(uid) ?? 0);
    const started = mineProgress.filter((row) => (row.status && row.status !== 'not_started') || Number(row.points || 0) > 0);
    const mastered = started.filter((row) => row.status === 'champion' || row.status === 'stronger');
    stats.overallProgressPct = started.length
      ? Math.min(100, Math.round((mastered.length / started.length) * 100))
      : 0;

    // A day's minutes: the time actually tracked on learner pages, or — when that was not tracked
    // (an older app, a tool with no page) — what the day's quizzes and logged activities add up
    // to. The larger of the two, so the same minutes are never counted twice (#1071).
    const tracked = new Map(days.map((date) => [date, 0]));
    const estimated = new Map(days.map((date) => [date, 0]));
    for (const row of mineRecorded) {
      if (tracked.has(row.date)) tracked.set(row.date, Number(row.minutes || 0));
    }
    for (const attempt of mineAttempts) {
      const at = attempt.createdAt ? new Date(attempt.createdAt) : null;
      if (!at) continue;
      const ymd = londonYmd(at);
      if (estimated.has(ymd)) {
        estimated.set(ymd, (estimated.get(ymd) || 0) + quizMinutes(Number(attempt.totalQuestions || 0)));
      }
    }
    for (const row of mineActivity) {
      const ymd = londonYmd(new Date(row.at));
      if (!estimated.has(ymd)) continue;
      const minutes = Number(row.minutes ?? ACTIVITY_MINUTES[row.kind] ?? 5);
      estimated.set(ymd, (estimated.get(ymd) || 0) + Math.max(0, minutes));
    }

    stats.week = days.map((date) => ({ date, minutes: Math.max(tracked.get(date) || 0, estimated.get(date) || 0) }));
    stats.weekMinutes = stats.week.reduce((sum, day) => sum + day.minutes, 0);

    const activeDays = new Set<string>();
    for (const day of stats.week) {
      if (day.minutes > 0) activeDays.add(day.date);
    }
    for (const row of mineRecorded) {
      if (Number(row.minutes || 0) > 0) activeDays.add(row.date);
    }
    for (const attempt of mineAttempts) {
      if (attempt.createdAt) activeDays.add(londonYmd(new Date(attempt.createdAt)));
    }
    for (const row of mineProgress) {
      if (row.updatedAt) activeDays.add(londonYmd(new Date(row.updatedAt)));
    }
    for (const row of mineActivity) activeDays.add(londonYmd(new Date(row.at)));
    stats.streakDays = streakFromDays(activeDays, now);

    const lastQuiz = mineAttempts[0]?.createdAt ? new Date(mineAttempts[0].createdAt) : null;
    const lastSkill = mineProgress.reduce<Date | null>((latest, row) => {
      const at = row.updatedAt ? new Date(row.updatedAt) : null;
      if (!at) return latest;
      return !latest || at > latest ? at : latest;
    }, null);
    const lastActivity = mineActivity[0]?.at ? new Date(mineActivity[0].at) : null;
    const lastTracked = mineRecorded.reduce<Date | null>((latest, row) => {
      const at = (row as { updatedAt?: Date }).updatedAt ? new Date((row as { updatedAt: Date }).updatedAt) : null;
      if (!at) return latest;
      return !latest || at > latest ? at : latest;
    }, null);
    const last = [lastQuiz, lastSkill, lastActivity, lastTracked]
      .filter((d): d is Date => Boolean(d))
      .sort((a, b) => b.getTime() - a.getTime())[0];
    stats.lastActiveAt = last ? last.toISOString() : null;

    const bySubject = new Map<string, { completed: number; total: number }>();
    const weakTopics: Array<{ name: string; points: number }> = [];
    for (const row of mineProgress) {
      const meta = topicMeta.get(String(row.skillId));
      const subject = meta?.subject || 'Skill Quest';
      const bucket = bySubject.get(subject) || { completed: 0, total: 0 };
      bucket.total += 1;
      if (row.status === 'champion' || row.status === 'stronger') bucket.completed += 1;
      bySubject.set(subject, bucket);
      if (meta?.name && (row.status === 'learning' || Number(row.points || 0) < 20)) {
        weakTopics.push({ name: meta.name, points: Number(row.points || 0) });
      }
    }
    stats.subjects = [...bySubject.entries()].map(([subject, bucket]) => ({
      subject,
      topicsCompleted: bucket.completed,
      topicsTotal: bucket.total,
      progressPct: bucket.total ? Math.round((bucket.completed / bucket.total) * 100) : 0,
      trend: bucket.completed >= bucket.total && bucket.total > 0 ? 'up' : bucket.completed > 0 ? 'flat' : 'down',
    }));
    stats.focusAreas = weakTopics
      .sort((a, b) => a.points - b.points)
      .slice(0, 3)
      .map((row) => row.name);

    const quizzes = mineAttempts
      .filter((row) => row.createdAt && new Date(row.createdAt) >= weekStart && new Date(row.createdAt) < weekEnd)
      .map((row) => {
        const meta = topicMeta.get(String(row.quizId));
        return {
          id: String(row._id),
          kind: 'quiz' as const,
          title: meta?.name || 'Skill Quest quiz',
          subject: meta?.subject || 'Skill Quest',
          at: new Date(row.createdAt).toISOString(),
          scorePct: Number(row.scorePct || 0),
        };
      });
    const logged = mineActivity
      .filter((row) => new Date(row.at) >= weekStart && new Date(row.at) < weekEnd)
      .map(recentFromActivity)
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
    stats.recent = [...quizzes, ...logged].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);

    if (options.homework) {
      const set = await myHomework(uid).catch(() => []);
      stats.homework = set.slice(0, 10).map((row) => ({
        id: row.id,
        type: row.type,
        title: row.title,
        subject: row.tags[0] || 'Homework',
        dueAt: row.dueAt,
        done: row.done,
        href: row.href,
      }));
      stats.plans = await plansOnDays(uid, weekDates(now)).catch(() => []);
    }

    out.set(uid, stats);
  }

  return out;
}

export function applyStats<T extends ChildSummaryDto>(summary: T, stats?: LearnerStats): T {
  if (!stats) return summary;
  return {
    ...summary,
    weekMinutes: stats.weekMinutes,
    streakDays: stats.streakDays,
    xp: stats.xp,
    lastActiveAt: stats.lastActiveAt || summary.lastActiveAt,
    overallProgressPct: stats.overallProgressPct,
    focusAreas: stats.focusAreas,
  };
}

export function applyDetail(detail: ChildDetailDto, stats?: LearnerStats): ChildDetailDto {
  if (!stats) return detail;
  return {
    ...applyStats(detail, stats),
    subjects: stats.subjects,
    week: stats.week,
    recent: stats.recent,
    homework: stats.homework,
    plans: stats.plans,
  };
}
