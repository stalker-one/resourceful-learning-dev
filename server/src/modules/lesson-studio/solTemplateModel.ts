/**
 * `lesson_studio_sol_templates` (#1267): a teacher's own scheme of learning templates. Each is a
 * Word file with a week-by-week table; the engine found that table and matched each column to a
 * scheme field by its heading. A scheme downloads into a copy of the file, one row per week.
 * The original (`file`) is never sent to the browser except as the teacher's own download.
 */

import mongoose, { type InferSchemaType } from 'mongoose';

export const SOL_FIELDS = ['week', 'dates', 'unit', 'topic', 'objective', 'lessons', 'assessment', 'support', 'standards'] as const;
export type SolField = (typeof SOL_FIELDS)[number];

const ColumnSchema = new mongoose.Schema(
  {
    index: { type: Number, required: true, min: 0 },
    header: { type: String, default: '', maxlength: 200 },
    field: { type: String, enum: [...SOL_FIELDS, null], default: null },
  },
  { _id: false },
);

const SolTemplateSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true, index: true },
    name: { type: String, required: true, maxlength: 80 },
    filename: { type: String, default: '', maxlength: 200 },
    size: { type: Number, default: 0 },
    file: { type: Buffer, required: true, select: false },
    tableIndex: { type: Number, required: true, min: 0 },
    headerRow: { type: Number, required: true, min: 0 },
    tableCount: { type: Number, default: 1 },
    columns: { type: [ColumnSchema], default: [] },
  },
  { timestamps: true, collection: 'lesson_studio_sol_templates' },
);

export type SolTemplateDoc = InferSchemaType<typeof SolTemplateSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const StudioSolTemplate = mongoose.model('LessonStudioSolTemplate', SolTemplateSchema);
