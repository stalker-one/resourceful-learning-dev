/**
 * Schemes of Learning (#1240, slide 22): the three starting layouts, and the small sums behind the
 * wizard and the weeks table.
 */

import { addDays } from './timetableGrid';
import type { SchemeColumn, SchemeLayout, SchemeUnit, SolField, SolTemplate } from './types';

export type LayoutInfo = { key: SchemeLayout; name: string; description: string; points: string[] };

export const SCHEME_LAYOUTS: LayoutInfo[] = [
  {
    key: 'term-overview',
    name: 'Term Overview',
    description: 'The whole term at a glance: each week’s unit, focus, objective, lessons and assessment.',
    points: ['One row per week', 'Assessment points through the term'],
  },
  {
    key: 'weekly-sequence',
    name: 'Weekly Learning Sequence',
    description: 'Lessons that build step by step, each week starting from what came before.',
    points: ['A title for every lesson', 'Retrieval built in'],
  },
  {
    key: 'inclusive',
    name: 'Inclusive Learning Plan',
    description: 'Every week adapted for your class’s learning needs and support groups.',
    points: ['Support and adaptations each week', 'Vocabulary to pre-teach and stretch'],
  },
];

export const layoutName = (key: SchemeLayout): string => SCHEME_LAYOUTS.find((item) => item.key === key)?.name ?? key;

export const isLayout = (value: string | null): value is SchemeLayout => SCHEME_LAYOUTS.some((item) => item.key === value);

/** The Monday a week starts on, when the scheme has a start date: week 1 is `startDate`. */
export function weekStarts(startDate: string, number: number): string {
  return startDate ? addDays(startDate, (number - 1) * 7) : '';
}

/** "4 Jan" for a week's start. */
export function shortDate(iso: string): string {
  if (!iso) return '';
  const date = new Date(`${iso}T12:00:00Z`);
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/**
 * Units typed by a teacher whose curriculum is not mirrored: one unit per line, its topics after
 * a colon and separated by semicolons ("Forces: Balanced forces; Friction").
 */
export function unitsFromText(text: string): SchemeUnit[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((line) => {
      const [title, rest = ''] = line.split(/:(.*)/s);
      return {
        title: title.trim().slice(0, 160),
        hubUnitId: null,
        topics: rest
          .split(';')
          .map((topic) => topic.trim())
          .filter(Boolean)
          .slice(0, 30)
          .map((topic) => ({ title: topic.slice(0, 160), hubTopicId: null })),
      };
    })
    .filter((unit) => unit.title);
}

export function unitsToText(units: SchemeUnit[]): string {
  return units.map((unit) => (unit.topics.length ? `${unit.title}: ${unit.topics.map((t) => t.title).join('; ')}` : unit.title)).join('\n');
}

/** "3 of 12 lessons planned". */
export const progressText = (planned: number, total: number): string => (total ? `${planned} of ${total} lessons planned` : 'Not generated yet');

/** `fractions-and-ratio.docx`: a scheme's title as an ASCII file name (#1267). */
export const schemeFilename = (title: string): string =>
  `${title.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 70) || 'scheme-of-learning'}.docx`;

// --- The teacher's own headings (#1320) ---------------------------------------------------------

export const MAX_COLUMNS = 12;
export const MAX_COLUMN_WORDS = 300;

/** What a heading can hold: a week's field, or its own text that the AI writes under it. */
export const COLUMN_FIELDS: Array<{ value: SolField | ''; label: string }> = [
  { value: '', label: 'Its own text (the AI writes it)' },
  { value: 'week', label: 'Week number' },
  { value: 'dates', label: 'Week dates' },
  { value: 'unit', label: 'Unit' },
  { value: 'topic', label: 'Focus' },
  { value: 'objective', label: 'Objective' },
  { value: 'lessons', label: 'Lessons' },
  { value: 'assessment', label: 'Assessment' },
  { value: 'support', label: 'Support and adaptations' },
  { value: 'standards', label: 'Standards' },
];

/** Fields whose length a teacher may set: lesson titles, units, weeks and standards keep theirs. */
export const takesWords = (field: SolField | null): boolean => field === null || field === 'topic' || field === 'objective' || field === 'assessment' || field === 'support';

/** The layout's own headings, for a teacher who starts from them and changes a few. */
export function layoutColumns(layout: SchemeLayout): SchemeColumn[] {
  const columns: SchemeColumn[] = [
    { heading: 'Week', field: 'week', words: 0 },
    { heading: 'Unit', field: 'unit', words: 0 },
    { heading: 'Focus', field: 'topic', words: 0 },
    { heading: 'Objective', field: 'objective', words: 0 },
    { heading: 'Lessons', field: 'lessons', words: 0 },
    { heading: 'Assessment', field: 'assessment', words: 0 },
  ];
  return layout === 'inclusive' ? [...columns, { heading: 'Support and adaptations', field: 'support', words: 0 }] : columns;
}

/** A school template's headings, each holding what the template matched (or its own text). */
export const templateColumns = (template: SolTemplate): SchemeColumn[] =>
  template.columns
    .filter((column) => column.header.trim())
    .slice(0, MAX_COLUMNS)
    .map((column) => ({ heading: column.header.trim().slice(0, 80), field: column.field, words: 0 }));

/** What is wrong with the headings, if anything: a name for each, and no more than twelve. */
export function columnsProblem(columns: SchemeColumn[]): string {
  if (columns.length > MAX_COLUMNS) return `Use at most ${MAX_COLUMNS} headings.`;
  const blank = columns.findIndex((column) => !column.heading.trim());
  if (blank >= 0) return `Heading ${blank + 1}: give it a name, or remove it.`;
  return '';
}
