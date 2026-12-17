import { describe, expect, it } from 'vitest';
import { needsSymbolKeypad } from '../components/QuestionCard';
import type { TestQuestion } from '../types';

const base: TestQuestion = {
  id: 'q1',
  type: 'short',
  stem: 'What is the process called when a liquid turns into a gas?',
  marks: 1,
  difficulty: 'foundation',
  topicRef: 1,
};

describe('needsSymbolKeypad', () => {
  it('shows the strip for numeric answers and maths short answers', () => {
    expect(needsSymbolKeypad({ ...base, type: 'numeric' }, 'Science')).toBe(true);
    expect(needsSymbolKeypad(base, 'Mathematics')).toBe(true);
    expect(needsSymbolKeypad({ ...base, latex: true }, 'Biology')).toBe(true);
  });

  it('hides the strip for plain science or biology word answers', () => {
    expect(needsSymbolKeypad(base, 'Science')).toBe(false);
    expect(needsSymbolKeypad(base, 'Biology')).toBe(false);
    expect(needsSymbolKeypad({ ...base, type: 'mcq' }, 'Mathematics')).toBe(false);
  });
});
