import { describe, expect, it } from 'vitest';
import { canOpen, matchesFilter, packSubject, type HomeworkItem } from '../homework';

const NOW = new Date('2026-12-03T12:00:00');

function item(over: Partial<HomeworkItem>): HomeworkItem {
  return {
    id: '0123456789abcdef01234567',
    type: 'custom',
    resourceId: '',
    title: 'Task',
    tags: [],
    assignedTo: { kind: 'class', count: 2 },
    assignedAt: '2026-11-30T12:00:00Z',
    dueAt: null,
    progress: { completed: 0, total: 2 },
    ...over,
  };
}

describe('homework filters (#1192)', () => {
  it('keeps overdue work under Active and gives it its own tab', () => {
    const overdue = item({ dueAt: '2026-11-30T12:00:00' });
    expect(matchesFilter(overdue, 'active', NOW)).toBe(true);
    expect(matchesFilter(overdue, 'overdue', NOW)).toBe(true);
    expect(matchesFilter(overdue, 'due-soon', NOW)).toBe(false);
  });

  it('counts work everyone finished as Completed only', () => {
    const done = item({ dueAt: '2026-11-30T12:00:00', progress: { completed: 2, total: 2 } });
    expect(matchesFilter(done, 'completed', NOW)).toBe(true);
    expect(matchesFilter(done, 'active', NOW)).toBe(false);
    expect(matchesFilter(done, 'overdue', NOW)).toBe(false);
  });

  it('opens tasks set through Assign Homework, not old worksheet assignments', () => {
    expect(canOpen(item({}))).toBe(true);
    expect(canOpen(item({ id: 'worksheet-0123456789abcdef01234567', progress: null }))).toBe(false);
  });
});

describe('flashcard subjects (#1192)', () => {
  it('shows primary science as one subject', () => {
    expect(packSubject({ subject: 'Biology', yearGroup: 'Year 4' })).toBe('Science');
    expect(packSubject({ subject: 'Physics', keyStage: 'KS1' })).toBe('Science');
    expect(packSubject({ subject: 'Mathematics', keyStage: 'KS2' })).toBe('Maths');
    expect(packSubject({ subject: 'English Language', yearGroup: 'Reception' })).toBe('English');
  });

  it('keeps the separate sciences from Year 7 up', () => {
    expect(packSubject({ subject: 'Biology', yearGroup: 'Year 9' })).toBe('Biology');
    expect(packSubject({ subject: 'Chemistry', keyStage: 'KS4' })).toBe('Chemistry');
  });
});
