/**
 * #1031: Essay Studio's filter chips only show categories the plans use, and the Essay Skills Quiz
 * is written from the plans themselves.
 */

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { buildEssayQuiz, ESSAY_QUIZ_LENGTH, type EssayForQuiz } from '../components/essays/essayQuiz';
import { EssaysIndex } from '../components/essays/EssaysIndex';
import type { EssaySummary } from '../types';

function plan(key: string, category: EssaySummary['category']): EssaySummary & EssayForQuiz {
  return {
    key,
    title: `Title ${key}`,
    question: `Question about ${key}?`,
    imageUrl: '',
    category,
    tags: [],
    thesis: `Thesis for ${key}.`,
    paragraphs: [{ key: 'p1', title: 'P1', point: `Point for ${key}`, evidence: `“Quote ${key}”`, evidenceRef: 'Act 1', analysis: `Why ${key}.` }],
    paragraph: {
      steps: [],
      versions: [
        { level: 'Basic', grade: 'Grade 4', text: `Basic ${key}`, why: [] },
        { level: 'Stronger', grade: 'Grade 8–9', text: `Stronger ${key}`, why: ['Precise.'] },
      ],
      breakdown: { point: '', evidence: '', analysis: '', significance: '' },
      keyTerms: [],
      tryIt: { point: '', quotation: '' },
    },
    understand: {
      breakdown: [],
      arguments: [
        { level: 'Simple', text: `Simple ${key}`, recommended: false },
        { level: 'Strong', text: `Strong ${key}`, recommended: true },
      ],
      takeaway: '',
      tips: [],
      aoFocus: [],
    },
  };
}

const PLANS = [plan('ambition', 'themes'), plan('guilt', 'themes'), plan('lady', 'characters'), plan('marriage', 'relationships')];

describe('the Essay Skills Quiz', () => {
  it('asks about the thesis, the evidence, the best paragraph and the strongest argument', () => {
    const quiz = buildEssayQuiz(PLANS, 'Macbeth')!;
    expect(quiz.title).toBe('Essay Skills Quiz: Macbeth');
    expect(quiz.questions.length).toBe(ESSAY_QUIZ_LENGTH);
    expect(new Set(quiz.questions.map((q) => q.tag))).toEqual(new Set(['Thesis', 'Evidence', 'Exam skills', 'Argument']));

    const thesis = quiz.questions.find((q) => q.id === 'thesis-ambition')!;
    expect(thesis.prompt).toContain('Question about ambition?');
    expect(thesis.options.find((o) => o.id === thesis.answerId)!.label).toBe('Thesis for ambition.');
    expect(thesis.options).toHaveLength(4);

    const best = quiz.questions.find((q) => q.id === 'version-ambition')!;
    expect(best.options.find((o) => o.id === best.answerId)!.label).toBe('Stronger ambition');
    // The same plans give the same quiz.
    expect(buildEssayQuiz(PLANS, 'Macbeth')).toEqual(quiz);
  });

  it('is not offered when the plans hold too little to ask about', () => {
    expect(buildEssayQuiz([{ key: 'x', title: 'X' }], 'Macbeth')).toBeNull();
  });
});

describe('Essay Studio', () => {
  it('only shows chips for the categories in use, and runs the quiz as practice', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <EssaysIndex essays={PLANS} guidedKey={null} completedKeys={[]} essayHref={(k) => `/e/${k}`} articleTitle="Macbeth" />
      </MemoryRouter>,
    );
    const chips = screen.getAllByRole('button', { pressed: false }).concat(screen.getAllByRole('button', { pressed: true }));
    const labels = chips.map((c) => c.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Characters', 'Themes', 'Relationships']));
    expect(screen.queryByRole('button', { name: 'Writer’s Methods' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Relationships' }));
    expect(screen.getByRole('heading', { name: 'Title marriage' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Title ambition' })).toBeNull();

    await user.click(screen.getByRole('button', { name: /Start the quiz/ }));
    const quiz = screen.getByRole('region', { name: /Essay Skills Quiz: Macbeth/ });
    expect(within(quiz).getByText(/Question 1 of 10/)).toBeVisible();
  });
});
