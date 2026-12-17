import type { WorksheetListItem } from './types';

/**
 * Where "Duplicate", "Edit" and "Try again" go (#191).
 *
 * All three mean the same thing: open the builder on this sheet's own choices. Nothing is copied
 * on the server, so none of them spends a worksheet from the monthly allowance until the teacher
 * presses Generate — which is what they would expect of a button called Duplicate, and what makes
 * Try again safe to press on a row that has already failed once.
 *
 * `step` picks where they land: `1` to change the topic (Edit), `3` to review and generate the
 * same thing again (Duplicate, Try again).
 */
export function builderLinkFor(item: WorksheetListItem, step: 1 | 3 = 3): string {
  const params = new URLSearchParams({ step: String(step) });
  const { keyStage, yearGroup, subjectId, unitId, topicId } = item.curriculum;
  if (keyStage) params.set('keyStage', keyStage);
  if (yearGroup) params.set('yearGroup', yearGroup);
  if (subjectId) params.set('subjectId', String(subjectId));
  if (unitId) params.set('unitId', String(unitId));
  if (topicId) params.set('topicId', String(topicId));
  if (item.meta?.topic) params.set('topic', item.meta.topic);
  if (item.purpose) params.set('purpose', item.purpose);
  if (item.lengthMinutes) params.set('minutes', String(item.lengthMinutes));
  if (item.difficulty) params.set('difficulty', item.difficulty);
  if (item.style) params.set('style', item.style);
  return `/worksheets/new?${params.toString()}`;
}
