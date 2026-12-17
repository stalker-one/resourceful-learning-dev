import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QuestionCard } from '../components/QuestionCard';

function renderCard(selected: number | null = 1) {
  return render(
    <QuestionCard
      question={{ text: 'What is the median of this set of data?' }}
      qi={2}
      choices={['3', '5', '7', '9']}
      selected={selected}
      tone="y79"
      onChoose={vi.fn()}
    />,
  );
}

describe('QuestionCard', () => {
  it('marks the question number beside the stem', () => {
    renderCard();

    expect(screen.getByText('Q3')).toBeVisible();
    expect(screen.getByText('What is the median of this set of data?')).toBeVisible();
    expect(screen.getByRole('radio', { name: /Select option B/ })).toBeChecked();
  });

  it('gives away nothing about which option is right', () => {
    renderCard();

    // Right/wrong lives on the results screen, so the live card never receives a correct index —
    // and nothing in what it renders could be read as marking one option out (#698).
    const options = screen.getAllByRole('radio');
    expect(options).toHaveLength(4);
    for (const option of options) expect(option).toBeEnabled();
    expect(document.body.textContent).not.toMatch(/correct|incorrect|well done/i);
  });

  it('leaves every option unchecked until one is chosen', () => {
    renderCard(null);
    for (const option of screen.getAllByRole('radio')) expect(option).not.toBeChecked();
  });
});

describe('the helper picture (#144)', () => {
  const draw = (tone: 'y12' | 'y34' | 'y56' | 'y79' | 'gcse', text: string, imageUrl?: string) =>
    render(
      <QuestionCard
        question={{ text, ...(imageUrl ? { imageUrl } : {}) }}
        qi={0}
        choices={['6', '7']}
        selected={null}
        tone={tone}
        onChoose={vi.fn()}
      />,
    );

  it('draws counters for a young learner', () => {
    draw('y12', 'What is 3 + 4?');
    expect(screen.getByRole('img', { name: '3 counters and 4 more counters' })).toBeInTheDocument();
  });

  it('leaves the exam years alone', () => {
    // A GCSE question that needs a figure ships one. Counters in front of somebody doing
    // quadratics would be insulting rather than helpful.
    draw('gcse', 'What is 3 + 4?');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('never competes with a diagram the question already has', () => {
    draw('y12', 'What is 3 + 4?', '/uploads/figure.png');
    // The real diagram, and only the real diagram.
    expect(screen.getByAltText(/Diagram for question 1/)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /counters/ })).not.toBeInTheDocument();
  });

  it('shows nothing when it cannot draw the question honestly', () => {
    draw('y34', 'Which word is a noun?');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
