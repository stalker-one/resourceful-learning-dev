import { describe, expect, it } from 'vitest';
import { builderLinkFor } from '../reuse';
import type { WorksheetListItem } from '../types';

const ITEM = {
  id: 'ws_1',
  status: 'failed',
  title: 'Ordering Fractions',
  subtitle: null,
  meta: { topic: '4. Ordering fractions' },
  curriculum: { keyStage: 'KS2', yearGroup: 'Year 4', subjectId: 9, unitId: 300, topicId: 1001 },
  purpose: 'homework',
  lengthMinutes: 30,
  difficulty: 'higher',
  style: 'printer_friendly',
  jobId: null,
  error: { code: 'WORKSHEET_INVALID_CURRICULUM', message: 'Not in the mirror' },
  assignments: [],
  readyAt: null,
  createdAt: '2026-09-23T10:00:00.000Z',
  updatedAt: '2026-09-23T10:00:00.000Z',
} as unknown as WorksheetListItem;

describe('builderLinkFor', () => {
  const paramsOf = (link: string) => new URLSearchParams(link.split('?')[1]);

  it('carries the whole curriculum position and the options back to the builder', () => {
    const params = paramsOf(builderLinkFor(ITEM));
    expect(params.get('keyStage')).toBe('KS2');
    expect(params.get('yearGroup')).toBe('Year 4');
    expect(params.get('subjectId')).toBe('9');
    expect(params.get('unitId')).toBe('300');
    expect(params.get('topicId')).toBe('1001');
    expect(params.get('topic')).toBe('4. Ordering fractions');
    expect(params.get('purpose')).toBe('homework');
    expect(params.get('minutes')).toBe('30');
    expect(params.get('difficulty')).toBe('higher');
    expect(params.get('style')).toBe('printer_friendly');
  });

  it('lands on review for Duplicate and Try again, and on the topic for Edit', () => {
    expect(paramsOf(builderLinkFor(ITEM)).get('step')).toBe('3');
    expect(paramsOf(builderLinkFor(ITEM, 3)).get('step')).toBe('3');
    expect(paramsOf(builderLinkFor(ITEM, 1)).get('step')).toBe('1');
  });

  it('goes to the builder, not to the server — nothing is spent until Generate', () => {
    expect(builderLinkFor(ITEM).startsWith('/worksheets/new?')).toBe(true);
  });

  it('leaves out what the worksheet does not have', () => {
    const bare = { ...ITEM, meta: null, curriculum: { keyStage: 'KS3', yearGroup: 'Year 7', subjectId: 11, topicId: 905 } } as unknown as WorksheetListItem;
    const params = paramsOf(builderLinkFor(bare));
    expect(params.has('unitId')).toBe(false);
    expect(params.has('topic')).toBe(false);
    expect(params.get('topicId')).toBe('905');
  });
});
