/**
 * Templates (#1239, slides 33 and 37–39): the words the review shows for each part of a school's
 * file, and the small sums behind the review and the download dialog.
 */

import type { BuiltInLayout, SlotEdit, SlotMode, SlotRole, SolField, SolTemplate, TemplateKind, TemplateList, TemplateSlot } from './types';

/** The engine's field keys, in the order the review offers them, with the teacher's words. */
export const FIELD_LABELS: Record<string, string> = {
  lesson_title: 'Lesson title',
  subject: 'Subject',
  class_name: 'Class',
  year_group: 'Year group',
  teacher: 'Teacher',
  school: 'School',
  date: 'Date',
  duration: 'Lesson length',
  period: 'Period',
  pupil_count: 'Number of pupils',
  big_question: 'Big question',
  learning_objectives: 'Learning objectives',
  success_criteria: 'Success criteria',
  standards: 'Curriculum standards',
  prior_learning: 'Prior learning',
  key_vocabulary: 'Key vocabulary',
  starter: 'Starter',
  modelling: 'Modelling (I do)',
  guided_practice: 'Guided practice (we do)',
  independent_practice: 'Independent practice (you do)',
  main_activity: 'Main activity',
  group_activity: 'Group activity',
  plenary: 'Plenary',
  exit_ticket: 'Exit ticket',
  check_for_understanding: 'Checking understanding',
  differentiation: 'Differentiation',
  support: 'Support',
  challenge: 'Challenge',
  send_eal: 'SEND and EAL',
  resources: 'Resources',
  literacy: 'Literacy',
  real_world: 'Real-world links',
  homework: 'Homework',
  reflection: 'Reflection',
  misconceptions: 'Misconceptions',
  timing: 'Timing',
  teacher_notes: 'Teacher notes',
  other: 'Other',
};

export const FIELD_OPTIONS = Object.entries(FIELD_LABELS).map(([key, label]) => ({ key, label }));

export const fieldLabel = (field: string | null | undefined): string => (field ? (FIELD_LABELS[field] ?? field) : '');

export const ROLE_LABELS: Record<SlotRole, string> = {
  field: 'Fill from lesson',
  fixed: 'Keep as is',
  clear: 'Leave blank',
};

export const MODE_LABELS: Record<SlotMode, string> = {
  replace: 'Replace the text',
  append: 'Write below it',
  inline: 'Write after the label',
};

export const KIND_LABELS: Record<TemplateKind, string> = { docx: 'Word', pptx: 'PowerPoint' };

/** What a SOL template column is filled with (#1267). */
export const SOL_FIELD_LABELS: Record<SolField, string> = {
  week: 'Week',
  dates: 'Dates',
  unit: 'Unit',
  topic: 'Topic',
  objective: 'Objective',
  lessons: 'Lessons',
  assessment: 'Assessment',
  support: 'Support',
  standards: 'Standards',
};

/** "Fills 5 of 7 columns: Week, Unit, Objective, Lessons and Assessment." */
export function solSummary(template: SolTemplate): string {
  const filled = template.columns.filter((column) => column.field).map((column) => SOL_FIELD_LABELS[column.field as SolField]);
  const list = filled.length > 1 ? `${filled.slice(0, -1).join(', ')} and ${filled.at(-1)}` : (filled[0] ?? '');
  return `Fills ${filled.length} of ${template.columns.length} columns: ${list}.`;
}

export const BUILT_IN_PREFIX = 'builtin:';

export const isBuiltIn = (id: string): boolean => id.startsWith(BUILT_IN_PREFIX);

export const layoutOf = (id: string): BuiltInLayout | undefined =>
  isBuiltIn(id) ? (id.slice(BUILT_IN_PREFIX.length) as BuiltInLayout) : undefined;

/** A slot as the review shows it: one row for a strip repeated on several slides. */
export type ReviewRow = TemplateSlot & { repeats: number };

/**
 * The rows to check: every part LessonStudio writes or empties, and the kept text too when the
 * teacher asks to see it. A group (the same strip on many slides) is one row, edited as one.
 */
export function reviewRows(slots: TemplateSlot[], showFixed: boolean): ReviewRow[] {
  const counts = new Map<string, number>();
  for (const slot of slots) if (slot.group) counts.set(slot.group, (counts.get(slot.group) ?? 0) + 1);
  const seen = new Set<string>();
  const rows: ReviewRow[] = [];
  for (const slot of slots) {
    if (slot.group) {
      if (seen.has(slot.group)) continue;
      seen.add(slot.group);
    }
    if (!showFixed && slot.role === 'fixed') continue;
    rows.push({ ...slot, repeats: slot.group ? (counts.get(slot.group) ?? 1) : 1 });
  }
  return rows;
}

/** The changes the teacher made, as the server takes them. */
export function slotEdits(before: TemplateSlot[], after: TemplateSlot[]): SlotEdit[] {
  const original = new Map(before.map((slot) => [slot.id, slot]));
  const edits: SlotEdit[] = [];
  for (const slot of after) {
    const was = original.get(slot.id);
    if (!was) continue;
    if (was.role === slot.role && was.field === slot.field && was.mode === slot.mode && was.label === slot.label && !was.needsConfirmation) continue;
    edits.push({ id: slot.id, role: slot.role, field: slot.role === 'field' ? (slot.field ?? 'other') : slot.field, label: slot.label, mode: slot.mode });
  }
  return edits;
}

/** Applies one change to a slot and the rest of its group. */
export function editSlot(slots: TemplateSlot[], id: string, change: Partial<TemplateSlot>): TemplateSlot[] {
  const target = slots.find((slot) => slot.id === id);
  if (!target) return slots;
  return slots.map((slot) =>
    slot.id === id || (target.group && slot.group === target.group) ? { ...slot, ...change, needsConfirmation: false } : slot,
  );
}

/** What a download of a template is called: `name.docx`, the way the server names it. */
export function templateFilename(name: string, kind: TemplateKind): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'template'}.${kind}`;
}

/** Where a slot is, said briefly: "Slide 3" or the location the engine gave. */
export const whereOf = (slot: Pick<TemplateSlot, 'slide' | 'location'>): string => (slot.slide ? `Slide ${slot.slide}` : slot.location);

/** A teacher's default for a kind of file (#1319): slides have their own. */
export const defaultFor = (list: TemplateList, kind: 'docx' | 'pptx'): string => (kind === 'pptx' ? list.slidesDefaultId : list.defaultId);
