import { describe, expect, it } from 'vitest';
import { filterWorksheets } from '../filter';
import type { WorksheetListItem } from '../types';

const items: WorksheetListItem[] = [
  {
    id: 'ws_quad_20',
    status: 'ready',
    title: 'Quadratic Equations',
    subtitle: 'GCSE Mathematics · Year 10',
    meta: { topic: 'Algebra', skill: 'Quadratic Equations', timeMinutes: 20, totalMarks: 24 },
    curriculum: { keyStage: 'KS4', yearGroup: 'Year 10', subjectId: 12, topicId: 431 },
    purpose: 'practice',
    lengthMinutes: 20,
    difficulty: 'mixed',
    style: 'colourful',
    jobId: null,
    error: null,
    assignments: [],
    readyAt: '2026-09-13T12:00:00.000Z',
    createdAt: '2026-09-13T12:00:00.000Z',
    updatedAt: '2026-09-13T12:00:00.000Z',
  },
  {
    id: 'ws_cells_10',
    status: 'ready',
    title: 'Cell structure',
    subtitle: 'KS3 Biology · Year 8',
    meta: { topic: 'Cells', skill: 'Cell structure', timeMinutes: 10, totalMarks: 15 },
    curriculum: { keyStage: 'KS3', yearGroup: 'Year 8', subjectId: 5, topicId: 201 },
    purpose: 'homework',
    lengthMinutes: 10,
    difficulty: 'mixed',
    style: 'colourful',
    jobId: null,
    error: null,
    assignments: [],
    readyAt: '2026-09-10T09:00:00.000Z',
    createdAt: '2026-09-10T09:00:00.000Z',
    updatedAt: '2026-09-10T09:00:00.000Z',
  },
];

describe('My Worksheets filters', () => {
  it('filters by keyStage, subjectId, purpose and date', () => {
    expect(filterWorksheets(items, { keyStage: 'KS3' })).toEqual([items[1]]);
    expect(filterWorksheets(items, { subjectId: 12 })).toEqual([items[0]]);
    expect(filterWorksheets(items, { purpose: 'practice' })).toEqual([items[0]]);
    expect(filterWorksheets(items, { date: '2026-09-10' })).toEqual([items[1]]);
    expect(filterWorksheets(items, { keyStage: 'KS4', purpose: 'homework' })).toEqual([]);
  });

  it('returns all items when no filters applied', () => {
    expect(filterWorksheets(items, {})).toEqual(items);
  });
});
