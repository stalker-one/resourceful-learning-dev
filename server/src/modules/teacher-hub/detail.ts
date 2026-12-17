/**
 * What a teacher needs to follow up homework (#1192):
 *
 *   GET /api/teacher/homework/:id                               the task, and every student it was
 *                                                               set for: done or not, when, their
 *                                                               result, their study time this week
 *   GET /api/teacher/classrooms/:classroomId/students/:studentId  one student: everything set for
 *                                                               them in this class, with the same
 *
 * A result is only what the platform records: a Skills Quest topic's quiz score, mastery and
 * points, and a flashcard pack's reviews. A past paper's mark stays on the learner's own device,
 * and worksheets and custom tasks are ticked off, so those show done or not.
 */

import { isValidObjectId, type Types } from 'mongoose';
import { AppError } from '../../core/errors/index.js';
import { LearningActivity } from '../../core/learningProfile/index.js';
import Quiz from '../../legacy/models/Quiz.js';
import QuizAttempt from '../../legacy/models/QuizAttempt.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import User from '../../legacy/models/User.js';
import { Classroom } from '../classrooms/model.js';
import { learnerStatsFor } from '../parent-hub/progress.js';
import { ClassHomework, finishedBy, ownedClassroom, toDto, type HomeworkItemDto, type Row } from './homework.js';

export type StudentResultDto = {
  done: boolean;
  doneAt: string | null;
  /** "Quiz 7/10 (70%) · Stronger · 40 points", "Reviewed 20 cards · knew 15", or null. */
  result: string | null;
  scorePct: number | null;
};

export type HomeworkStudentDto = StudentResultDto & {
  id: string;
  name: string;
  minutesThisWeek: number;
  lastActiveAt: string | null;
};

const MASTERY: Record<string, string> = { learning: 'Learning', stronger: 'Stronger', champion: 'Champion' };

/** Each student's outcome on each task: `${homeworkId}:${studentId}`. */
async function outcomes(rows: Row[]): Promise<Map<string, StudentResultDto>> {
  const out = new Map<string, StudentResultDto>();
  if (!rows.length) return out;
  const finished = await finishedBy(rows);
  const students = [...new Set(rows.flatMap((r) => r.studentIds.map(String)))];

  const quests = rows.filter((r) => r.type === 'skills-quest' && isValidObjectId(r.resourceId));
  const topicIds = [...new Set(quests.map((r) => r.resourceId))];
  const [progress, quizzes] = topicIds.length
    ? await Promise.all([
        SkillProgress.find({ skillId: { $in: topicIds }, userId: { $in: students } }).lean() as Promise<
          { userId: Types.ObjectId; skillId: Types.ObjectId; status: string; points: number; updatedAt: Date }[]
        >,
        Quiz.find({ topicId: { $in: topicIds } }).select('_id topicId').lean() as Promise<{ _id: Types.ObjectId; topicId: Types.ObjectId }[]>,
      ])
    : [[], []];
  const attempts = quizzes.length
    ? ((await QuizAttempt.find({ quizId: { $in: quizzes.map((q) => q._id) }, userId: { $in: students } })
        .sort({ createdAt: -1 })
        .lean()) as { userId: Types.ObjectId; quizId: Types.ObjectId; correctCount: number; totalQuestions: number; scorePct: number; createdAt: Date }[])
    : [];
  const topicOfQuiz = new Map(quizzes.map((q) => [String(q._id), String(q.topicId)]));

  const packs = rows.filter((r) => r.type === 'flashcards');
  const reviews = packs.length
    ? ((await LearningActivity.find({
        kind: 'flashcards.reviewed',
        ref: { $in: [...new Set(packs.map((r) => r.resourceId))] },
        userId: { $in: students },
      }).lean()) as unknown as { userId: Types.ObjectId; ref: string; at: Date; meta?: { cards?: number; known?: number } }[])
    : [];

  for (const row of rows) {
    const hid = String(row._id);
    const done = finished.get(hid) ?? new Set<string>();
    const since = new Date(row.createdAt);
    for (const sid of row.studentIds.map(String)) {
      const ticked = row.completions.find((c) => String(c.studentId) === sid);
      let doneAt: Date | null = ticked ? new Date(ticked.at) : null;
      let result: string | null = null;
      let scorePct: number | null = null;

      if (row.type === 'skills-quest') {
        const p = progress.find((x) => String(x.userId) === sid && String(x.skillId) === row.resourceId);
        const attempt = attempts.find((a) => String(a.userId) === sid && topicOfQuiz.get(String(a.quizId)) === row.resourceId);
        const parts: string[] = [];
        if (attempt) {
          scorePct = Math.round(Number(attempt.scorePct) || 0);
          parts.push(`Quiz ${attempt.correctCount}/${attempt.totalQuestions} (${scorePct}%)`);
        }
        if (p && p.status !== 'not_started') parts.push(MASTERY[p.status] ?? p.status);
        if (p && p.points > 0) parts.push(`${p.points} points`);
        result = parts.length ? parts.join(' · ') : null;
        if (!doneAt && done.has(sid)) doneAt = p?.updatedAt ? new Date(p.updatedAt) : attempt ? new Date(attempt.createdAt) : null;
      } else if (row.type === 'flashcards') {
        const mine = reviews.filter((r) => String(r.userId) === sid && r.ref === row.resourceId && new Date(r.at) >= since);
        if (mine.length) {
          const cards = mine.reduce((n, r) => n + Number(r.meta?.cards ?? 0), 0);
          const known = mine.reduce((n, r) => n + Number(r.meta?.known ?? 0), 0);
          result = `Reviewed ${cards} card${cards === 1 ? '' : 's'} · knew ${known}`;
          scorePct = cards ? Math.round((known / cards) * 100) : null;
          if (!doneAt && done.has(sid)) doneAt = new Date(mine[mine.length - 1]!.at);
        }
      }
      out.set(`${hid}:${sid}`, { done: done.has(sid), doneAt: doneAt ? doneAt.toISOString() : null, result, scorePct });
    }
  }
  return out;
}

async function namesOf(ids: string[]): Promise<Map<string, string>> {
  const users = (await User.find({ _id: { $in: ids } }).select('name displayName').lean()) as {
    _id: Types.ObjectId;
    name?: string;
    displayName?: string;
  }[];
  return new Map(users.map((u) => [String(u._id), u.name || u.displayName || 'Student']));
}

/** One task and every student it was set for. */
export async function homeworkDetail(teacherId: string, homeworkId: string) {
  if (!isValidObjectId(homeworkId)) throw AppError.notFound('Homework not found');
  const row = (await ClassHomework.findOne({ _id: homeworkId, teacherId }).lean()) as Row | null;
  if (!row) throw AppError.notFound('Homework not found');
  const ids = row.studentIds.map(String);
  const [results, names, stats, room] = await Promise.all([
    outcomes([row]),
    namesOf(ids),
    learnerStatsFor(ids),
    Classroom.findById(row.classroomId).select('name').lean() as Promise<{ name?: string } | null>,
  ]);
  const finished = new Set(ids.filter((id) => results.get(`${String(row._id)}:${id}`)?.done));
  const students: HomeworkStudentDto[] = ids
    .map((id) => ({
      id,
      name: names.get(id) ?? 'Student',
      minutesThisWeek: stats.get(id)?.weekMinutes ?? 0,
      lastActiveAt: stats.get(id)?.lastActiveAt ?? null,
      ...(results.get(`${String(row._id)}:${id}`) ?? { done: false, doneAt: null, result: null, scorePct: null }),
    }))
    .sort((a, b) => Number(b.done) - Number(a.done) || a.name.localeCompare(b.name));
  return {
    homework: { ...toDto(row, finished), href: row.href, classroomId: String(row.classroomId), classroomName: room?.name ?? '' },
    students,
  };
}

/** One student in one of the teacher's classes: what was set for them, and how it went. */
export async function studentHomework(teacherId: string, classroomId: string, studentId: string) {
  const members = await ownedClassroom(teacherId, classroomId);
  if (!members.includes(studentId)) throw AppError.notFound('That student is not in this class');
  const rows = (await ClassHomework.find({ classroomId, teacherId, studentIds: studentId }).sort({ createdAt: -1 }).lean()) as Row[];
  const [results, names, stats] = await Promise.all([outcomes(rows), namesOf([studentId]), learnerStatsFor([studentId])]);
  const stat = stats.get(studentId);
  const homework: Array<HomeworkItemDto & StudentResultDto & { href: string }> = rows.map((row) => {
    const outcome = results.get(`${String(row._id)}:${studentId}`) ?? { done: false, doneAt: null, result: null, scorePct: null };
    const finished = new Set(row.studentIds.map(String).filter((id) => results.get(`${String(row._id)}:${id}`)?.done));
    return { ...toDto(row, finished), href: row.href, ...outcome };
  });
  return {
    student: {
      id: studentId,
      name: names.get(studentId) ?? 'Student',
      minutesThisWeek: stat?.weekMinutes ?? 0,
      streakDays: stat?.streakDays ?? 0,
      lastActiveAt: stat?.lastActiveAt ?? null,
      week: stat?.week ?? [],
    },
    homework,
  };
}
