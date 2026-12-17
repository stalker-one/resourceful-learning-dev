/**
 * `lesson_studio_schemes`: a scheme of learning (#1240, slide 22). One class's term planned week
 * by week: the units and topics (Hub ids kept for UK curricula), then the AI's weeks, each with
 * its lessons. A lesson planned from a week is linked by `lessonIds`, which runs alongside the
 * week's `lessons` (an empty string where nothing has been planned yet).
 */

import mongoose, { type InferSchemaType } from 'mongoose';
import { SOL_FIELDS } from './solTemplateModel.js';

export const SCHEME_LAYOUTS = ['term-overview', 'weekly-sequence', 'inclusive'] as const;
export type SchemeLayout = (typeof SCHEME_LAYOUTS)[number];
export const SCHEME_STATUSES = ['draft', 'ready'] as const;

export const MAX_WEEKS = 20;
export const MAX_LESSONS_PER_WEEK = 7;
/** The teacher's own table (#1320): at most this many headings, each up to this many words a week. */
export const MAX_COLUMNS = 12;
export const MAX_COLUMN_WORDS = 300;
/** The longest a week's column may be: room for the most words a teacher may ask for. */
export const MAX_CELL = 2400;

/** One heading of the teacher's table: what it holds (a week's field, or null: its own text). */
const ColumnSchema = new mongoose.Schema(
  {
    heading: { type: String, required: true, maxlength: 80 },
    field: { type: String, enum: [...SOL_FIELDS, null], default: null },
    words: { type: Number, default: 0, min: 0, max: MAX_COLUMN_WORDS },
  },
  { _id: false },
);

/** A week's text under one of the teacher's own headings. */
const CellSchema = new mongoose.Schema(
  {
    heading: { type: String, required: true, maxlength: 80 },
    text: { type: String, default: '', maxlength: MAX_CELL },
  },
  { _id: false },
);

const TopicSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, maxlength: 160 },
    hubTopicId: { type: Number },
  },
  { _id: false },
);

const UnitSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, maxlength: 160 },
    hubUnitId: { type: Number },
    topics: { type: [TopicSchema], default: [] },
  },
  { _id: false },
);

const StandardSchema = new mongoose.Schema(
  {
    code: { type: String, default: '', maxlength: 40 },
    text: { type: String, default: '', maxlength: 300 },
    aiSuggested: { type: Boolean, default: true },
  },
  { _id: false },
);

const WeekSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true, min: 1, max: MAX_WEEKS },
    unit: { type: String, default: '', maxlength: 160 },
    topic: { type: String, default: '', maxlength: MAX_CELL },
    objective: { type: String, default: '', maxlength: MAX_CELL },
    lessons: { type: [String], default: [] },
    lessonIds: { type: [String], default: [] },
    assessment: { type: String, default: '', maxlength: MAX_CELL },
    support: { type: String, default: '', maxlength: MAX_CELL },
    standards: { type: [StandardSchema], default: [] },
    cells: { type: [CellSchema], default: [] },
  },
  { _id: false },
);

const SchemeSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true, index: true },
    classId: { type: String, required: true, index: true },
    title: { type: String, required: true, maxlength: 160 },
    layout: { type: String, enum: SCHEME_LAYOUTS, default: 'term-overview' },
    units: { type: [UnitSchema], default: [] },
    weekCount: { type: Number, default: 6, min: 1, max: MAX_WEEKS },
    lessonsPerWeek: { type: Number, default: 2, min: 1, max: MAX_LESSONS_PER_WEEK },
    /** The Monday of week 1 (YYYY-MM-DD), or '' when the teacher has not said. */
    startDate: { type: String, default: '' },
    notes: { type: String, default: '', maxlength: 2000 },
    /** Standards the teacher or school supplied; always ahead of the AI's. */
    standards: { type: String, default: '', maxlength: 2000 },
    overview: { type: String, default: '', maxlength: 800 },
    /** The teacher's table headings (#1320); empty: the layout's own. */
    columns: { type: [ColumnSchema], default: [] },
    /** The SOL template the headings came from, which the download opens on. */
    solTemplateId: { type: String, default: '' },
    weeks: { type: [WeekSchema], default: [] },
    status: { type: String, enum: SCHEME_STATUSES, default: 'draft' },
    archived: { type: Boolean, default: false },
    generatedAt: { type: Date },
  },
  { timestamps: true, collection: 'lesson_studio_schemes', minimize: false },
);

export type SchemeDoc = InferSchemaType<typeof SchemeSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type SchemeWeekDoc = SchemeDoc['weeks'][number];

export const StudioScheme = mongoose.model('LessonStudioScheme', SchemeSchema);
