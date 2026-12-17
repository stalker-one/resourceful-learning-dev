import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QuestionCard } from '../components/QuestionCard';
import type { QuizTone } from '../presentation';
import { arrangement, visualFromPayload } from '../../../core/visuals';

/**
 * #911 — the picture the question is about.
 *
 * A Year 1–2 quiz asked a child "How many stars can you see?" over four numbers and an empty
 * card. The generator knows there are eight; these tests are about that number surviving the
 * trip and eight shapes actually appearing on the screen.
 */

function card(question: Record<string, unknown>, choices: string[], tone: QuizTone = 'y12') {
  return render(
    <QuestionCard
      question={question as { text: string }}
      qi={0}
      choices={choices}
      selected={null}
      tone={tone}
      onChoose={vi.fn()}
    />,
  );
}

/** Shapes are drawn one SVG node each, so counting them is counting what a child would count. */
function drawn(container: HTMLElement): number {
  const svg = container.querySelector('[data-testid="question-visual"] svg');
  return svg ? svg.querySelectorAll('circle, rect, polygon, path, g > g').length : 0;
}

describe('reading the generator‘s drawing instructions', () => {
  it('takes a counting grid', () => {
    expect(
      visualFromPayload({ renderType: 'counting_objects', object: 'star', count: 8, columns: 4 }),
    ).toEqual({ kind: 'objects', object: 'star', count: 8, columns: 4 });
  });

  it('takes groups to compare', () => {
    expect(
      visualFromPayload({
        renderType: 'compare_groups',
        object: 'apple',
        groupLabels: ['Group A', 'Group B'],
        groupCounts: [6, 3],
      }),
    ).toEqual({
      kind: 'groups',
      object: 'apple',
      groups: [
        { label: 'Group A', count: 6 },
        { label: 'Group B', count: 3 },
      ],
    });
  });

  it('declines anything it cannot draw exactly', () => {
    expect(visualFromPayload(null)).toBeNull();
    expect(visualFromPayload({ renderType: 'photograph', count: 8 })).toBeNull();
    expect(visualFromPayload({ renderType: 'counting_objects', count: 0 })).toBeNull();
    // Half a comparison is not a comparison.
    expect(
      visualFromPayload({
        renderType: 'compare_groups',
        groupLabels: ['Group A', 'Group B'],
        groupCounts: [6],
      }),
    ).toBeNull();
    // More than can be counted on a card.
    expect(visualFromPayload({ renderType: 'counting_objects', count: 400 })).toBeNull();
  });

  it('falls back to an unknown shape rather than drawing nothing', () => {
    expect(
      visualFromPayload({ renderType: 'counting_objects', object: 'unicorn', count: 3 }),
    ).toMatchObject({ object: 'circle', count: 3 });
  });
});

describe('the stars actually appear', () => {
  it('draws exactly as many as the question says', () => {
    const { container } = card(
      {
        text: 'How many stars can you see?',
        visual: { renderType: 'counting_objects', object: 'star', count: 8, columns: 4 },
      },
      ['9', '8', '7', '6'],
    );

    expect(drawn(container)).toBe(8);
  });

  it('draws the picture for an older year group too, because the question needs it', () => {
    // The invented helper diagrams are for the younger tones only. This one is not invented —
    // without it the question has no answer at any age.
    const { container } = card(
      {
        text: 'How many squares are shown?',
        visual: { renderType: 'counting_objects', object: 'square', count: 5, columns: 5 },
      },
      ['4', '5', '6', '7'],
      'gcse',
    );

    expect(drawn(container)).toBe(5);
  });

  it('labels each group so the learner can say which one they picked', () => {
    card(
      {
        text: 'Which group has fewer items?',
        visual: {
          renderType: 'compare_groups',
          object: 'circle',
          groupLabels: ['Group A', 'Group B'],
          groupCounts: [6, 3],
        },
      },
      ['Group A', 'Group B', 'Group C', 'Group D'],
    );

    expect(screen.getAllByText('Group A').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Group B').length).toBeGreaterThan(0);
  });

  it('shows nothing where there is nothing to show', () => {
    const { container } = card({ text: 'How many stars can you see?' }, ['9', '8', '7', '6']);
    expect(container.querySelector('[data-testid="question-visual"]')).toBeNull();
  });
});

describe('a picture on every option', () => {
  it('draws one per choice instead of one above them all', () => {
    const { container } = card(
      {
        text: 'Which picture shows exactly 6 circles?',
        optionCounts: [6, 4, 5, 7],
        optionObject: 'circle',
      },
      ['Picture A', 'Picture B', 'Picture C', 'Picture D'],
    );

    // One picture above four option labels would be the answer in plain sight, so there is none.
    expect(container.querySelector('[data-testid="question-visual"]')).toBeNull();

    const perOption = [...container.querySelectorAll('li svg')].map(
      (svg) => svg.querySelectorAll('circle').length,
    );
    expect(perOption).toEqual([6, 4, 5, 7]);
  });

  it('keeps the words, so the choice can still be named and read aloud', () => {
    card(
      { text: 'Which picture shows exactly 6 circles?', optionCounts: [6, 4, 5, 7] },
      ['Picture A', 'Picture B', 'Picture C', 'Picture D'],
    );

    expect(screen.getByText('Picture A')).toBeVisible();
    expect(screen.getByRole('radio', { name: /Select option A/ })).toBeInTheDocument();
  });

  it('ignores a set of pictures that does not line up with the choices', () => {
    const { container } = card(
      { text: 'Which picture shows exactly 6 circles?', optionCounts: [6, 4] },
      ['Picture A', 'Picture B', 'Picture C', 'Picture D'],
    );

    expect(container.querySelectorAll('li svg')).toHaveLength(0);
  });
});

describe('what a screen reader is told', () => {
  it('describes the arrangement rather than the total', () => {
    // Saying "eight stars" would answer the question for anyone using a screen reader; saying
    // nothing would make it unanswerable. The rows are what a sighted learner sees.
    expect(arrangement(8, 4)).toBe('2 rows of 4');
    expect(arrangement(9, 4)).toBe('2 rows of 4 and 1 more');
    expect(arrangement(3, 5)).toBe('a row of 3');
  });

  it('puts that description on the figure', () => {
    const { container } = card(
      {
        text: 'How many stars can you see?',
        visual: { renderType: 'counting_objects', object: 'star', count: 8, columns: 4 },
      },
      ['9', '8', '7', '6'],
    );

    const figure = container.querySelector('[data-testid="question-visual"]');
    expect(figure?.getAttribute('aria-label')).toBe('stars, 2 rows of 4');
  });
});
