import { randomInt } from 'node:crypto';
import mongoose, { type InferSchemaType, type Types } from 'mongoose';

/**
 * Thin teacher ↔ student link for My students (#430).
 * Full classes / school tenancy stay on #30.
 */

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function mintClassCode(): string {
  let body = '';
  for (let i = 0; i < 6; i += 1) {
    body += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return `CLS-${body}`;
}
const TeacherStudentSchema = new mongoose.Schema(
  {
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true },
);

TeacherStudentSchema.index({ teacherId: 1, studentId: 1 }, { unique: true });

export type TeacherStudentDoc = InferSchemaType<typeof TeacherStudentSchema> & {
  _id: Types.ObjectId;
};

export const TeacherStudent = mongoose.model('TeacherStudent', TeacherStudentSchema);

export type LinkedStudentDto = {
  id: string;
  name: string;
  email: string;
  linkedAt: string;
};

const TeacherClassSchema = new mongoose.Schema(
  {
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
  },
  { timestamps: true },
);

export type TeacherClassDoc = InferSchemaType<typeof TeacherClassSchema> & {
  _id: Types.ObjectId;
};

export const TeacherClass = mongoose.model('TeacherClass', TeacherClassSchema);

export type ClassCodeDto = {
  code: string;
  studentCount: number;
};

export type StudentReportDto = {
  id: string;
  name: string;
  email: string;
  topicsCompleted: number;
  activitiesWeek: number;
  minutesWeek: number;
};

export async function ensureClassCode(teacherId: string): Promise<string> {
  const existing = await TeacherClass.findOne({ teacherId }).lean();
  if (existing?.code) return existing.code;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = mintClassCode();
    try {
      const created = await TeacherClass.create({ teacherId, code });
      return created.code;
    } catch (err) {
      const codeName = err && typeof err === 'object' && 'code' in err ? Number((err as { code: number }).code) : 0;
      if (codeName !== 11000) throw err;
    }
  }
  throw new Error('Could not allocate a class code.');
}
