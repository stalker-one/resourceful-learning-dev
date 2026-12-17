/**
 * My Lessons (#1238, slides 23-24): the tabs, filters and sort over the teacher's lessons.
 *
 * The list is loaded once (`view=all`, at most 500 lessons) and filtered here, so a filter or a
 * tab answers at once and its counts always agree with what is shown.
 */

import type { LessonSummary } from './types';

export type LessonTab = 'all' | 'draft' | 'ready' | 'taught' | 'favourites' | 'archived';
export type LessonSort = 'updated' | 'date' | 'title';

export type LessonFilters = {
  query: string;
  subject: string;
  yearGroup: string;
  classId: string;
  sort: LessonSort;
};

export const NO_FILTERS: LessonFilters = { query: '', subject: '', yearGroup: '', classId: '', sort: 'updated' };

export const LESSON_TABS: Array<{ key: LessonTab; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'draft', label: 'Drafts' },
  { key: 'ready', label: 'Ready to Teach' },
  { key: 'taught', label: 'Taught' },
  { key: 'favourites', label: 'Favourites' },
  { key: 'archived', label: 'Archived' },
];

export const SORTS: Array<{ key: LessonSort; label: string }> = [
  { key: 'updated', label: 'Recently updated' },
  { key: 'date', label: 'Lesson date' },
  { key: 'title', label: 'Title A–Z' },
];

/** Archived lessons only show under Archived; every other tab is the live lessons. */
export function inTab(lesson: LessonSummary, tab: LessonTab): boolean {
  if (tab === 'archived') return lesson.archived;
  if (lesson.archived) return false;
  if (tab === 'all') return true;
  if (tab === 'favourites') return lesson.favourite;
  return lesson.status === tab;
}

export function matches(lesson: LessonSummary, filters: LessonFilters): boolean {
  if (filters.subject && lesson.subject !== filters.subject) return false;
  if (filters.yearGroup && lesson.yearGroup !== filters.yearGroup) return false;
  if (filters.classId && lesson.classId !== filters.classId) return false;
  const query = filters.query.trim().toLowerCase();
  if (!query) return true;
  return [lesson.title, lesson.topic, lesson.className, lesson.subject].some((text) => text.toLowerCase().includes(query));
}

/** Newest first for dates; a lesson not on the timetable sorts after those that are. */
export function sortLessons(lessons: LessonSummary[], sort: LessonSort): LessonSummary[] {
  const copy = [...lessons];
  if (sort === 'title') return copy.sort((a, b) => a.title.localeCompare(b.title, 'en-GB', { sensitivity: 'base' }));
  if (sort === 'date') {
    return copy.sort((a, b) => {
      if (a.date && b.date) return b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt);
      if (a.date || b.date) return a.date ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }
  return copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function visibleLessons(lessons: LessonSummary[], tab: LessonTab, filters: LessonFilters): LessonSummary[] {
  return sortLessons(
    lessons.filter((lesson) => inTab(lesson, tab) && matches(lesson, filters)),
    filters.sort,
  );
}

export function tabCounts(lessons: LessonSummary[], filters: LessonFilters): Record<LessonTab, number> {
  const filtered = lessons.filter((lesson) => matches(lesson, filters));
  return Object.fromEntries(LESSON_TABS.map(({ key }) => [key, filtered.filter((lesson) => inTab(lesson, key)).length])) as Record<
    LessonTab,
    number
  >;
}

/** The distinct, non-empty values of one field, A–Z: the options of a filter. */
export function optionsOf(lessons: LessonSummary[], field: 'subject' | 'yearGroup'): string[] {
  return [...new Set(lessons.map((lesson) => lesson[field]).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'en-GB', { numeric: true }),
  );
}

export function classOptions(lessons: LessonSummary[]): Array<{ id: string; name: string }> {
  const seen = new Map<string, string>();
  for (const lesson of lessons) if (lesson.className && !seen.has(lesson.classId)) seen.set(lesson.classId, lesson.className);
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'en-GB', { numeric: true }));
}

/** `equivalent-fractions-2026-12-09.docx`, the same name the server gives the file. */
export function lessonFilename(lesson: Pick<LessonSummary, 'title' | 'date'>): string {
  const stem =
    lesson.title
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, 60) || 'lesson';
  return lesson.date ? `${stem}-${lesson.date}.docx` : `${stem}.docx`;
}

/** "Wed 9 Dec" for a timetabled lesson, "Not scheduled" otherwise. */
export function lessonDate(date: string): string {
  if (!date) return 'Not scheduled';
  const value = new Date(`${date}T12:00:00`);
  return Number.isNaN(value.getTime())
    ? date
    : value.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
