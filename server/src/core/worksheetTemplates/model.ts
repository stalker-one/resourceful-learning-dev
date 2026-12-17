import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

/**
 * A school's worksheet template (#200).
 *
 * The engine's key-stage tokens are what a worksheet looks like when nobody has said otherwise;
 * a template is a school saying otherwise. It is stored here, versioned, and handed to the engine
 * with the render request — the engine never looks a template up.
 *
 * Assignment is deliberately coarse: a template applies to a key stage, optionally narrowed to a
 * year group and a subject. The most specific match wins (see `resolve`), so a school can set one
 * house style and then a different one for GCSE Maths without listing every combination.
 */

const worksheetTemplateSchema = new Schema(
  {
    /** The school that owns it. The platform default is the one row with `schoolId: null`. */
    schoolId: { type: String, default: null, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    /** Bumped on every save, so a cached PDF from the previous version is never reused. */
    version: { type: Number, default: 1 },
    /** What it applies to. An empty year group or subject means "any". */
    keyStage: { type: String, required: true, trim: true },
    yearGroup: { type: String, default: '', trim: true },
    subjectId: { type: Number, default: null },
    /** A school's fallback for a key stage nothing else matches. */
    isDefault: { type: Boolean, default: false },
    /** The template's own overrides, exactly as the API validated them (zod, not Mongoose). */
    overrides: { type: Schema.Types.Mixed, default: () => ({}) },
    createdBy: { type: String, default: '' },
    updatedBy: { type: String, default: '' },
  },
  { collection: 'worksheet_templates', timestamps: true, minimize: true },
);

worksheetTemplateSchema.index({ schoolId: 1, keyStage: 1, yearGroup: 1, subjectId: 1 });

export type WorksheetTemplateDoc = HydratedDocument<InferSchemaType<typeof worksheetTemplateSchema>>;

export const WorksheetTemplate = model('WorksheetTemplate', worksheetTemplateSchema);

export type TemplateView = {
  id: string;
  schoolId: string | null;
  name: string;
  version: number;
  keyStage: string;
  yearGroup: string;
  subjectId: number | null;
  isDefault: boolean;
  overrides: Record<string, unknown>;
  updatedAt?: string;
};

export function toClient(doc: WorksheetTemplateDoc): TemplateView {
  const raw = doc.toObject({ depopulate: true }) as Record<string, unknown>;
  return {
    id: String(doc._id),
    schoolId: doc.schoolId ?? null,
    name: doc.name,
    version: doc.version,
    keyStage: doc.keyStage,
    yearGroup: doc.yearGroup ?? '',
    subjectId: doc.subjectId ?? null,
    isDefault: Boolean(doc.isDefault),
    overrides: (raw.overrides as Record<string, unknown>) ?? {},
    updatedAt: (raw.updatedAt as Date | undefined)?.toISOString(),
  };
}

/** What the engine is sent: the overrides, plus enough to identify the template in support. */
export function toEngine(doc: WorksheetTemplateDoc): Record<string, unknown> {
  const view = toClient(doc);
  // Upload URLs stay relative. One stored worksheet is read twice — by a browser and by
  // WeasyPrint — and `http://server:5002` only exists inside the compose network, so baking it in
  // served the PDF and left the alt text showing on screen. The renderer is given the base it
  // needs on its own side instead (#258).
  return { id: view.id, name: view.name, version: view.version, ...view.overrides };
}
