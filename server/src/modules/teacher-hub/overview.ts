import { LearningActivity } from '../../core/learningProfile/index.js';
import { ParentChild } from '../parent-hub/model.js';
import { Classroom, ClassroomMember } from '../classrooms/model.js';
import User from '../../legacy/models/User.js';
import { learnerStatsFor } from '../parent-hub/progress.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const ON_TRACK_MINUTES = 90;

export type TeacherOverviewStudent = {
  id: string;
  name: string;
  yearGroup: string;
  minutesThisWeek: number;
  tasksCompletedThisWeek: number;
  status: 'on_track' | 'needs_support';
};

export async function buildTeacherOverview(teacherId: string) {
  const rooms = await Classroom.find({ teacherId }).select('_id name code').lean();
  const roomIds = rooms.map((r) => r._id);
  const memberships = roomIds.length
    ? await ClassroomMember.find({ classroomId: { $in: roomIds } }).lean()
    : [];
  const studentIds = [...new Set(memberships.map((m) => String(m.studentId)))];
  const since = new Date(Date.now() - WEEK_MS);

  const users = studentIds.length
    ? await User.find({ _id: { $in: studentIds }, role: 'student' }).select('name').lean()
    : [];
  const parentLinks = studentIds.length
    ? await ParentChild.find({ userId: { $in: studentIds } }).select('userId yearGroup').lean()
    : [];
  const yearById = new Map(parentLinks.map((l) => [String(l.userId), l.yearGroup]));
  const nameById = new Map(users.map((u) => [String(u._id), u.name || 'Student']));

  const activities = studentIds.length
    ? await LearningActivity.find({ userId: { $in: studentIds }, at: { $gte: since } }).lean()
    : [];

  // Study time this week as the parent hub counts it (#1192): the study clock every learner page
  // runs, or the time quizzes and activity add up to, whichever is more each day. Counting the
  // activity log's minutes alone left every student on 0 min: most tools log none.
  const stats = await learnerStatsFor(studentIds);
  const minutesByStudent = new Map(studentIds.map((id) => [id, stats.get(id)?.weekMinutes ?? 0]));
  const tasksByStudent = new Map<string, number>();
  for (const row of activities) {
    const id = String(row.userId);
    tasksByStudent.set(id, (tasksByStudent.get(id) || 0) + 1);
  }

  const students: TeacherOverviewStudent[] = studentIds.map((id) => {
    const minutes = minutesByStudent.get(id) || 0;
    const tasks = tasksByStudent.get(id) || 0;
    return {
      id,
      name: nameById.get(id) || 'Student',
      yearGroup: yearById.get(id) || '',
      minutesThisWeek: minutes,
      tasksCompletedThisWeek: tasks,
      status: minutes >= ON_TRACK_MINUTES || tasks >= 2 ? 'on_track' : 'needs_support',
    };
  });

  const learningMinutesWeek = students.reduce((sum, s) => sum + s.minutesThisWeek, 0);
  const onTrackCount = students.filter((s) => s.status === 'on_track').length;

  const recentActivity = [...activities]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 8)
    .map((row) => ({
      studentId: row.userId,
      studentName: nameById.get(String(row.userId)) || 'Student',
      label: activityLabel(row),
      at: new Date(row.at).toISOString(),
    }));

  const primaryClass = rooms[0]
    ? { id: String(rooms[0]._id), name: rooms[0].name, code: rooms[0].code }
    : null;

  return {
    stats: {
      studentCount: students.length,
      learningMinutesWeek,
      onTrackCount,
      studentTotal: students.length,
    },
    primaryClass,
    students,
    recentActivity,
    attention: students.filter((s) => s.status === 'needs_support').slice(0, 6),
  };
}

function activityLabel(row: { feature: string; kind: string; meta?: Record<string, unknown> }) {
  const topic = typeof row.meta?.topicName === 'string' ? row.meta.topicName : '';
  if (row.kind.includes('complete')) return topic ? `Completed ${topic}` : 'Completed a task';
  if (row.feature === 'test-me') return topic ? `Studied ${topic}` : 'Practised questions';
  return topic ? `Worked on ${topic}` : 'Learning activity';
}
