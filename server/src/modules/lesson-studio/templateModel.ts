/**
 * Templates (#1239): the six built-in layouts, the files teachers and school admins upload, and
 * which template is each teacher's (and each school's) default.
 *
 * An upload keeps the **original** file (`file`, never sent to the browser) and what the engine
 * read from it: every piece of text as a slot, and whether a new lesson fills it (`role:
 * 'field'`), empties it (`'clear'`) or keeps it (`'fixed'`). The teacher checks that before the
 * template is `ready`; a download fills a copy of the original file.
 */

import mongoose, { type InferSchemaType } from 'mongoose';
import { StudioProfile } from './profile.js';

export const BUILT_IN_LAYOUTS = [
  'quick-daily',
  'detailed',
  'guided-mentoring',
  'adaptive',
  'enquiry-discussion',
  'lesson-sequence',
] as const;
export type BuiltInLayout = (typeof BUILT_IN_LAYOUTS)[number];

/** The platform default (slide 33): every teacher starts here until they or their school choose. */
export const PLATFORM_DEFAULT = 'builtin:detailed';
/** LessonStudio's own slides: the slides default when the teacher has no PowerPoint template. */
export const BUILT_IN_SLIDES = 'builtin:slides';

export type BuiltInTemplate = {
  id: `builtin:${BuiltInLayout}`;
  layout: BuiltInLayout;
  name: string;
  category: string;
  description: string;
  /** The sections the layout's Word file has, in order (engine `document.py` LAYOUTS), for the card (#1262). */
  sections: string[];
};

export const BUILT_INS: BuiltInTemplate[] = [
  {
    id: 'builtin:quick-daily',
    layout: 'quick-daily',
    name: 'Quick Daily Plan',
    category: 'Lesson Plan',
    description: 'A simple, time-saving lesson plan for everyday use.',
    sections: ['Lesson details', 'Learning objectives', 'Success criteria', 'The lesson', 'Resources', 'Exit ticket'],
  },
  {
    id: 'builtin:detailed',
    layout: 'detailed',
    name: 'Detailed Teaching Plan',
    category: 'Teaching Plan',
    description: 'A comprehensive plan with objectives, activities and support.',
    sections: [
      'Lesson details',
      'Learning objectives',
      'Success criteria',
      'Key vocabulary',
      'Builds on',
      'Curriculum standards',
      'Lesson sequence',
      'Teacher script',
      'Pupil activities',
      'Resources',
      'Differentiation',
      'Assessment',
    ],
  },
  {
    id: 'builtin:guided-mentoring',
    layout: 'guided-mentoring',
    name: 'Guided Planning & Mentoring',
    category: 'Planning',
    description: 'Support for lesson planning, modelling and reflection.',
    sections: [
      'Lesson details',
      'Learning objectives',
      'Success criteria',
      'Builds on',
      'Curriculum standards',
      'Lesson sequence',
      'Teacher script',
      'Pupil activities',
      'Differentiation',
      'Assessment',
      'Planning and mentoring',
    ],
  },
  {
    id: 'builtin:adaptive',
    layout: 'adaptive',
    name: 'Adaptive Teaching Plan',
    category: 'Adaptation',
    description: 'A flexible plan with differentiation and support strategies.',
    sections: [
      'Lesson details',
      'Learning objectives',
      'Success criteria',
      'Builds on',
      'Knowing the learners',
      'Support',
      'Challenge',
      'Lesson sequence',
      'Pupil activities',
      'Resources',
      'Assessment',
    ],
  },
  {
    id: 'builtin:enquiry-discussion',
    layout: 'enquiry-discussion',
    name: 'Practical, Enquiry & Discussion',
    category: 'Discussion',
    description: 'Engaging, hands-on and discussion-based lesson structure.',
    sections: [
      'Lesson details',
      'Enquiry question',
      'Learning objectives',
      'Key vocabulary',
      'Lesson sequence',
      'Pupil activities',
      'Discussion prompts',
      'Resources',
      'Exit ticket',
    ],
  },
  {
    id: 'builtin:lesson-sequence',
    layout: 'lesson-sequence',
    name: 'Lesson Sequence Plan',
    category: 'Sequence',
    description: 'The lesson as numbered learning episodes with a clear, timed progression.',
    sections: [
      'Lesson details',
      'Learning objectives',
      'Builds on',
      'Curriculum standards',
      'Learning episodes',
      'Assessment',
      'Across the sequence',
    ],
  },
];

export const builtInOf = (id: string): BuiltInTemplate | undefined => BUILT_INS.find((t) => t.id === id);
export const isBuiltInLayout = (value: string): value is BuiltInLayout => (BUILT_IN_LAYOUTS as readonly string[]).includes(value);

export const TEMPLATE_KINDS = ['docx', 'pptx'] as const;
export const TEMPLATE_STATUSES = ['draft', 'ready'] as const;
export const TEMPLATE_SCOPES = ['mine', 'school'] as const;
export const SLOT_ROLES = ['fixed', 'field', 'clear'] as const;
export const SLOT_MODES = ['replace', 'append', 'inline'] as const;

/** The educational fields a slot can hold; the engine's `FieldKey`. */
export const FIELD_KEYS = [
  'lesson_title',
  'subject',
  'class_name',
  'year_group',
  'teacher',
  'school',
  'date',
  'duration',
  'period',
  'pupil_count',
  'big_question',
  'learning_objectives',
  'success_criteria',
  'standards',
  'prior_learning',
  'key_vocabulary',
  'starter',
  'modelling',
  'guided_practice',
  'independent_practice',
  'main_activity',
  'group_activity',
  'plenary',
  'exit_ticket',
  'check_for_understanding',
  'differentiation',
  'support',
  'challenge',
  'send_eal',
  'resources',
  'literacy',
  'real_world',
  'homework',
  'reflection',
  'misconceptions',
  'timing',
  'teacher_notes',
  'other',
] as const;

const SlotSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    location: { type: String, default: '' },
    context: { type: String, default: '' },
    original: { type: String, default: '' },
    maxChars: { type: Number, default: 300 },
    slide: { type: Number, default: 0 },
    group: { type: String, default: '' },
    role: { type: String, enum: SLOT_ROLES, default: 'fixed' },
    field: { type: String, enum: FIELD_KEYS, default: null },
    label: { type: String, default: '' },
    purpose: { type: String, default: '' },
    mode: { type: String, enum: SLOT_MODES, default: 'replace' },
    confidence: { type: Number, default: 1 },
    needsConfirmation: { type: Boolean, default: false },
  },
  { _id: false },
);

/**
 * A plan the school already filled in with this template (#1262). Only its text is kept: the
 * fill prompt is told to match its standard (how much each section says, and how), never its
 * content.
 */
const ExampleSchema = new mongoose.Schema(
  {
    filename: { type: String, default: '', maxlength: 200 },
    kind: { type: String, enum: TEMPLATE_KINDS, required: true },
    size: { type: Number, default: 0 },
    text: { type: String, default: '', maxlength: 20_000 },
    chars: { type: Number, default: 0 },
    truncated: { type: Boolean, default: false },
    uploadedAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const TemplateSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true, index: true },
    schoolId: { type: String, default: '', index: true },
    /** `school`: a school admin's template, offered to every teacher in that school. */
    scope: { type: String, enum: TEMPLATE_SCOPES, default: 'mine' },
    name: { type: String, required: true, maxlength: 80 },
    kind: { type: String, enum: TEMPLATE_KINDS, required: true },
    filename: { type: String, default: '', maxlength: 200 },
    size: { type: Number, default: 0 },
    file: { type: Buffer, required: true, select: false },
    status: { type: String, enum: TEMPLATE_STATUSES, default: 'draft' },
    summary: { type: String, default: '' },
    sections: { type: [String], default: [] },
    repeatableSlides: { type: [Number], default: [] },
    slideCount: { type: Number, default: 0 },
    slots: { type: [SlotSchema], default: [] },
    example: { type: ExampleSchema, default: null },
  },
  { timestamps: true, collection: 'lesson_studio_templates' },
);

export type TemplateDoc = InferSchemaType<typeof TemplateSchema> & { _id: mongoose.Types.ObjectId };
export type TemplateSlot = InferSchemaType<typeof SlotSchema>;

export const StudioTemplate = mongoose.model('LessonStudioTemplate', TemplateSchema);

/** One row per school that has chosen a default template (a built-in id or an upload's id). */
const SchoolSettingsSchema = new mongoose.Schema(
  {
    schoolId: { type: String, required: true, unique: true },
    defaultTemplateId: { type: String, default: '' },
    defaultSlidesTemplateId: { type: String, default: '' },
  },
  { timestamps: true, collection: 'lesson_studio_school_settings' },
);

export const StudioSchoolSettings = mongoose.model('LessonStudioSchoolSettings', SchoolSettingsSchema);

/**
 * The school a template is shared in: the School Hub organisation (#540). A school admin is the
 * organisation; a teacher belongs to the one whose admin linked them; anyone else has none, so
 * nothing is shared with them. (Every account's engine `schoolId` is still "default", which
 * would share a template with the whole platform.) The School Hub's links are read by collection
 * name rather than imported: features never import each other.
 */
export async function schoolKeyFor(userId: string, role: string): Promise<string> {
  if (role === 'school_admin') return `org:${userId}`;
  if (!mongoose.isValidObjectId(userId) || !mongoose.connection.db) return '';
  const link = await mongoose.connection
    .collection('schoolteachers')
    .findOne({ teacherId: new mongoose.Types.ObjectId(userId) }, { sort: { createdAt: -1 }, projection: { adminId: 1 } });
  return link?.adminId ? `org:${String(link.adminId)}` : '';
}

/** Templates a teacher may use: their own uploads and their school's shared ones. */
export const visibleFilter = (ownerId: string, schoolId: string) => ({
  $or: [{ ownerId }, ...(schoolId ? [{ schoolId, scope: 'school' as const, status: 'ready' as const }] : [])],
});

/**
 * A teacher has two defaults (#1319): one for Word and PDF (a built-in layout or a Word
 * template), and one for PowerPoint slides (a PowerPoint template, or LessonStudio's own slides
 * when there is none). Choosing one never replaces the other. Before #1319 a PowerPoint template
 * could sit in `defaultTemplateId`; it is read as the slides default.
 */
export type DefaultKind = 'docx' | 'pptx';

/** What a ready template the filter allows is: Word (built-ins are Word layouts) or PowerPoint. */
async function kindIf(id: string, filter: Record<string, unknown>): Promise<DefaultKind | ''> {
  if (!id) return '';
  if (id.startsWith('builtin:')) return builtInOf(id) ? 'docx' : '';
  if (!mongoose.isValidObjectId(id)) return '';
  const doc = await StudioTemplate.findOne({ _id: id, status: 'ready', ...filter }).select('kind').lean();
  return doc?.kind === 'pptx' ? 'pptx' : doc ? 'docx' : '';
}

/** The first id that is a usable template of the kind wanted. */
async function firstOfKind(kind: DefaultKind, ids: string[], filter: Record<string, unknown>): Promise<string> {
  for (const id of ids) if ((await kindIf(id, filter)) === kind) return id;
  return '';
}

async function schoolChoice(schoolId: string, kind: DefaultKind): Promise<string> {
  if (!schoolId) return '';
  const settings = await StudioSchoolSettings.findOne({ schoolId }).lean();
  const ids = [kind === 'pptx' ? (settings?.defaultSlidesTemplateId ?? '') : '', settings?.defaultTemplateId ?? ''];
  return firstOfKind(kind, ids, { schoolId, scope: 'school' });
}

/** The school's Word choice, if it made one that still exists. */
export const schoolDefaultId = (schoolId: string): Promise<string> => schoolChoice(schoolId, 'docx');

/** The school's PowerPoint choice for slides, if it made one that still exists. */
export const schoolSlidesDefaultId = (schoolId: string): Promise<string> => schoolChoice(schoolId, 'pptx');

async function teacherChoice(ownerId: string, schoolId: string, kind: DefaultKind): Promise<string> {
  const profile = await StudioProfile.findOne({ ownerId }).select('defaultTemplateId defaultSlidesTemplateId').lean();
  const ids = [kind === 'pptx' ? (profile?.defaultSlidesTemplateId ?? '') : '', profile?.defaultTemplateId ?? ''];
  return firstOfKind(kind, ids, visibleFilter(ownerId, schoolId));
}

/** Word and PDF: the teacher's own choice, else their school's, else the platform default. */
export async function defaultTemplateFor(ownerId: string, schoolId: string): Promise<string> {
  return (await teacherChoice(ownerId, schoolId, 'docx')) || (await schoolDefaultId(schoolId)) || PLATFORM_DEFAULT;
}

/** Slides: the teacher's PowerPoint template, else the school's; empty means LessonStudio slides. */
export async function defaultSlidesFor(ownerId: string, schoolId: string): Promise<string> {
  return (await teacherChoice(ownerId, schoolId, 'pptx')) || (await schoolSlidesDefaultId(schoolId));
}

/** The built-in layout a plain download uses: the default, when the default is a built-in. */
export async function defaultLayoutFor(ownerId: string, schoolId: string): Promise<BuiltInLayout> {
  const id = await defaultTemplateFor(ownerId, schoolId);
  return builtInOf(id)?.layout ?? 'detailed';
}
