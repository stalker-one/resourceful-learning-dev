/**
 * Client-side filtering for worksheets list.
 * Note: Pagination and primary filtering is now done server-side via query params.
 * This provides additional client-side filtering for cached/in-memory data.
 */

import type { WorksheetListItem } from './types';

export type WorksheetFilters = {
  keyStage?: string;
  subjectId?: number;
  purpose?: string;
  date?: string;
};

export function filterWorksheets(
  items: WorksheetListItem[],
  filters: WorksheetFilters,
): WorksheetListItem[] {
  return items.filter((item) => {
    const keyStageOk = !filters.keyStage || item.curriculum.keyStage === filters.keyStage;
    const subjectOk = !filters.subjectId || item.curriculum.subjectId === filters.subjectId;
    const purposeOk = !filters.purpose || item.purpose === filters.purpose;
    const dateOk = !filters.date || item.createdAt.slice(0, 10) === filters.date;
    return keyStageOk && subjectOk && purposeOk && dateOk;
  });
}
