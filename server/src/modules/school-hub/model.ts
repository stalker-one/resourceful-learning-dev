import mongoose, { type InferSchemaType, type Types } from 'mongoose';

export const DEFAULT_TEACHER_LICENCES = 10;

const SchoolOrgSchema = new mongoose.Schema(
  {
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    teacherLicenceLimit: { type: Number, required: true, min: 1, max: 500, default: DEFAULT_TEACHER_LICENCES },
  },
  { timestamps: true },
);

export type SchoolOrgDoc = InferSchemaType<typeof SchoolOrgSchema> & {
  _id: Types.ObjectId;
};

export const SchoolOrg = mongoose.model('SchoolOrg', SchoolOrgSchema);

const SchoolTeacherSchema = new mongoose.Schema(
  {
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true },
);

SchoolTeacherSchema.index({ adminId: 1, teacherId: 1 }, { unique: true });

export type SchoolTeacherDoc = InferSchemaType<typeof SchoolTeacherSchema> & {
  _id: Types.ObjectId;
};

export const SchoolTeacher = mongoose.model('SchoolTeacher', SchoolTeacherSchema);

export type TeacherAccountDto = {
  id: string;
  name: string;
  email: string;
  linkedAt: string;
  classCode: string | null;
  studentCount: number;
};

export type SchoolOverviewDto = {
  name: string;
  teacherLicenceLimit: number;
  teacherLicenceUsed: number;
  teacherCount: number;
  classCount: number;
  studentCount: number;
  plan: string | null;
  hasActiveSubscription: boolean;
};
