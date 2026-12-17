/**
 * The teacher's school day (#1268): when it starts and ends, which days the school is open, how
 * many lessons there are and how long, and the breaks and lunch. One per teacher. My Timetable
 * draws its periods and break bands from it, and a block that repeats "every school day" runs on
 * its days. The periods themselves are worked out from it in the client (`dayPeriods`).
 */

import mongoose, { type InferSchemaType } from 'mongoose';

export const BREAK_KINDS = ['break', 'lunch'] as const;
export const LAYOUT_PATTERNS = ['same', 'varies'] as const;
export const MAX_LESSONS_A_DAY = 12;
export const MAX_BREAKS = 6;
/** Monday to Friday: the school days when a teacher has not set a layout. */
export const DEFAULT_SCHOOL_DAYS = [1, 2, 3, 4, 5];

const BreakSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: BREAK_KINDS, required: true },
    start: { type: String, required: true },
    minutes: { type: Number, required: true, min: 5, max: 120 },
  },
  { _id: false },
);

const DayLessonsSchema = new mongoose.Schema(
  {
    day: { type: Number, required: true, min: 1, max: 7 },
    lessons: { type: Number, required: true, min: 1, max: MAX_LESSONS_A_DAY },
  },
  { _id: false },
);

const DayLayoutSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true, unique: true },
    start: { type: String, required: true },
    end: { type: String, required: true },
    /** ISO weekdays the school is open: 1 is Monday. */
    days: { type: [Number], default: DEFAULT_SCHOOL_DAYS },
    lessons: { type: Number, required: true, min: 1, max: MAX_LESSONS_A_DAY },
    lessonMinutes: { type: Number, required: true, min: 10, max: 180 },
    /** 'varies': some days have their own number of lessons (`perDay`). */
    pattern: { type: String, enum: LAYOUT_PATTERNS, default: 'same' },
    perDay: { type: [DayLessonsSchema], default: [] },
    breaks: { type: [BreakSchema], default: [] },
  },
  { timestamps: true, collection: 'lesson_studio_day_layouts' },
);

export type DayLayoutDoc = InferSchemaType<typeof DayLayoutSchema> & { _id: mongoose.Types.ObjectId };

export const StudioDayLayout = mongoose.model('LessonStudioDayLayout', DayLayoutSchema);
