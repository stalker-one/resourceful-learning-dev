/**
 * `lesson_studio_lessons`: one lesson plan (#1237). A draft is saved from the first field the
 * teacher fills, so nothing typed is ever lost; the AI's lesson lands in `plan` once its job
 * finishes. A lesson may be linked to a timetable slot on a date, which is how My Timetable shows
 * "Plan lesson", "Continue planning" or "Teach lesson" for that block.
 */

import mongoose, { type InferSchemaType } from 'mongoose';

export const LESSON_STATUSES = ['draft', 'ready', 'taught'] as const;
export type LessonState = (typeof LESSON_STATUSES)[number];

export const PHASES = ['starter', 'main', 'plenary'] as const;

/**
 * How a part is broken into timed chunks (#1269). '' is the default: every 10 minutes for a main
 * part of 20 minutes or more, none otherwise.
 */
export const BREAKDOWNS = ['', 'none', 'every-10', 'every-5', 'minute'] as const;
/** The longest target length a teacher can set for one part (#1302). */
export const MAX_SECTION_WORDS = 5000;

export const GENERATION_STATES = ['idle', 'running', 'failed'] as const;

/** How far the lesson's goal was met, as the teacher judged it afterwards (#1241). */
export const EVALUATION_OUTCOMES = ['achieved', 'mostly', 'revisit', 'not-assessed'] as const;
export type EvaluationOutcome = (typeof EVALUATION_OUTCOMES)[number];

/** The teacher's reflection after teaching (slides 34-35). */
const EvaluationSchema = new mongoose.Schema(
  {
    outcome: { type: String, enum: EVALUATION_OUTCOMES, required: true },
    nextTime: { type: [String], default: [] },
    notes: { type: String, default: '', maxlength: 2000 },
    /** Opted in: the next lessons planned for this class are told about it. */
    useForPlanning: { type: Boolean, default: true },
    recordedAt: { type: Date, required: true },
  },
  { _id: false },
);

const SectionSchema = new mongoose.Schema(
  {
    phase: { type: String, enum: PHASES, required: true },
    title: { type: String, default: '', maxlength: 80 },
    minutes: { type: Number, default: 0, min: 0, max: 180 },
    teacherNotes: { type: String, default: '', maxlength: 1500 },
    /** At least this many words for the part; 0 is the default (about 200 for a long main part). */
    words: { type: Number, default: 0, min: 0, max: MAX_SECTION_WORDS },
    breakdown: { type: String, enum: BREAKDOWNS, default: '' },
  },
  { _id: false },
);

const GenerationSchema = new mongoose.Schema(
  {
    state: { type: String, enum: GENERATION_STATES, default: 'idle' },
    engineJobId: { type: String, default: '' },
    percent: { type: Number, default: 0 },
    message: { type: String, default: '' },
    error: { type: String, default: '' },
    startedAt: { type: Date },
  },
  { _id: false },
);

const LessonSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true, index: true },
    classId: { type: String, required: true, index: true },
    slotId: { type: String, default: '' },
    date: { type: String, default: '' },
    status: { type: String, enum: LESSON_STATUSES, default: 'draft', index: true },
    /** The furthest planner step the teacher reached (1 Class & Goal, 2 Shape, 3 Review). */
    step: { type: Number, default: 1, min: 1, max: 3 },
    title: { type: String, default: '', maxlength: 160 },
    subject: { type: String, default: '', maxlength: 80 },
    yearGroup: { type: String, default: '', maxlength: 40 },
    /** The unit the lesson sits in: a Hub unit (`hubUnitId`) or one the teacher named. */
    unit: { type: String, default: '', maxlength: 160 },
    hubUnitId: { type: Number },
    topic: { type: String, default: '', maxlength: 160 },
    hubTopicId: { type: Number },
    duration: { type: Number, default: 60, min: 20, max: 180 },
    goal: { type: String, default: '', maxlength: 400 },
    standards: { type: String, default: '', maxlength: 2000 },
    sections: { type: [SectionSchema], default: [] },
    resources: { type: [String], default: [] },
    differentiation: { type: [String], default: [] },
    assessment: { type: [String], default: [] },
    instructions: { type: String, default: '', maxlength: 2000 },
    shape: { type: mongoose.Schema.Types.Mixed },
    plan: { type: mongoose.Schema.Types.Mixed },
    qa: { type: [mongoose.Schema.Types.Mixed], default: [] },
    generation: { type: GenerationSchema, default: () => ({}) },
    favourite: { type: Boolean, default: false },
    /** The file the teacher wants (#1304): Word, PowerPoint slides or PDF. Download opens on it. */
    outputFormat: { type: String, enum: ['docx', 'pptx', 'pdf'], default: 'docx' },
    /** The scheme of learning (and week) this lesson was planned from (#1240), if any. */
    schemeId: { type: String, default: '' },
    schemeWeek: { type: Number, default: 0 },
    evaluation: { type: EvaluationSchema, default: undefined },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'lesson_studio_lessons', minimize: false },
);

LessonSchema.index({ ownerId: 1, slotId: 1, date: 1 });
LessonSchema.index({ ownerId: 1, classId: 1, 'evaluation.recordedAt': -1 });

export type LessonDoc = InferSchemaType<typeof LessonSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const StudioLesson = mongoose.model('LessonStudioLesson', LessonSchema);
