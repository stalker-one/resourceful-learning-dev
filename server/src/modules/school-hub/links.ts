import mongoose from 'mongoose';
import SkillProgress from '../../legacy/models/SkillProgress.js';

const MINUTES_PER_ACTIVITY = 12;

function startOfWeekUtc(): Date {
  const now = new Date();
  const day = now.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + diff));
}

/** Teacher Hub registers these collections; school hub only reads the admin's linked teachers. */
export function teacherStudentModel() {
  return mongoose.models.TeacherStudent ?? null;
}

export function teacherClassModel() {
  return mongoose.models.TeacherClass ?? null;
}

export type ProgressRow = {
  studentId: string;
  topicsCompleted: number;
  activitiesWeek: number;
  minutesWeek: number;
};

export async function progressForStudents(studentIds: string[]): Promise<Map<string, ProgressRow>> {
  const out = new Map<string, ProgressRow>();
  if (studentIds.length === 0) return out;
  const ids = studentIds.map((id) => new mongoose.Types.ObjectId(id));
  const weekStart = startOfWeekUtc();
  const rows = await SkillProgress.aggregate<{
    _id: mongoose.Types.ObjectId;
    topicsCompleted: number;
    activitiesWeek: number;
  }>([
    { $match: { userId: { $in: ids } } },
    {
      $group: {
        _id: '$userId',
        topicsCompleted: { $sum: { $cond: [{ $gt: ['$points', 0] }, 1, 0] } },
        activitiesWeek: { $sum: { $cond: [{ $gte: ['$updatedAt', weekStart] }, 1, 0] } },
      },
    },
  ]);
  for (const row of rows) {
    const studentId = String(row._id);
    out.set(studentId, {
      studentId,
      topicsCompleted: row.topicsCompleted || 0,
      activitiesWeek: row.activitiesWeek || 0,
      minutesWeek: (row.activitiesWeek || 0) * MINUTES_PER_ACTIVITY,
    });
  }
  return out;
}
