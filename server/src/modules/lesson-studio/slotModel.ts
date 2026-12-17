/**
 * A timetable slot (#1236): one weekly recurring block on the teacher's timetable. Kept apart from
 * `timetable.ts` so `classes.ts` can remove a deleted class's slots without an import cycle.
 */

import mongoose, { type InferSchemaType } from 'mongoose';

export const SLOT_KINDS = ['lesson', 'planning', 'lunch', 'meeting', 'other'] as const;
export type SlotKind = (typeof SLOT_KINDS)[number];

/** 'weekly' runs on `day`; 'daily' runs on every school day of the teacher's layout (#1268). */
export const SLOT_REPEATS = ['weekly', 'daily'] as const;
export type SlotRepeat = (typeof SLOT_REPEATS)[number];

const SlotSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true, index: true },
    kind: { type: String, enum: SLOT_KINDS, required: true },
    /** The block's label; a lesson shows its class name instead. */
    title: { type: String, default: '', trim: true, maxlength: 60 },
    classId: { type: String, default: '' },
    subject: { type: String, default: '', trim: true, maxlength: 80 },
    room: { type: String, default: '', trim: true, maxlength: 40 },
    period: { type: String, default: '', trim: true, maxlength: 20 },
    /** ISO weekday: 1 is Monday, 7 is Sunday. A daily block keeps the day it was added on. */
    day: { type: Number, required: true, min: 1, max: 7 },
    repeat: { type: String, enum: SLOT_REPEATS, default: 'weekly' },
    start: { type: String, required: true },
    end: { type: String, required: true },
    /** First and last dates the slot runs (YYYY-MM-DD), empty for open-ended. */
    from: { type: String, default: '' },
    until: { type: String, default: '' },
  },
  { timestamps: true, collection: 'lesson_studio_slots' },
);

export type SlotDoc = InferSchemaType<typeof SlotSchema> & { _id: mongoose.Types.ObjectId };

export const StudioSlot = mongoose.model('LessonStudioSlot', SlotSchema);
