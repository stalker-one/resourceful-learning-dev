import crypto from 'node:crypto';
import mongoose, { type InferSchemaType, type Types } from 'mongoose';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateClassCode(length = 4): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return out;
}

/** e.g. KAREN-7B24 — prefix from the teacher's first name. */
export function buildDisplayClassCode(teacherName: string): string {
  const raw = String(teacherName || 'CLASS').trim().split(/\s+/)[0] ?? 'CLASS';
  const prefix = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 12) || 'CLASS';
  return `${prefix}-${generateClassCode(4)}`;
}

const ClassroomSchema = new mongoose.Schema(
  {
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 24 },
    maxStudents: { type: Number, required: true, min: 1, max: 30 },
    /** Optional on the Create Class form (#1049). */
    subject: { type: String, trim: true, maxlength: 60, default: '' },
    yearGroup: { type: String, trim: true, maxlength: 20, default: '' },
  },
  { timestamps: true },
);

export type ClassroomDoc = InferSchemaType<typeof ClassroomSchema> & { _id: Types.ObjectId };

export const Classroom = mongoose.model('Classroom', ClassroomSchema);

const ClassroomMemberSchema = new mongoose.Schema(
  {
    classroomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Classroom', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true },
);

ClassroomMemberSchema.index({ classroomId: 1, studentId: 1 }, { unique: true });
ClassroomMemberSchema.index({ studentId: 1, classroomId: 1 });

export type ClassroomMemberDoc = InferSchemaType<typeof ClassroomMemberSchema> & { _id: Types.ObjectId };

export const ClassroomMember = mongoose.model('ClassroomMember', ClassroomMemberSchema);
