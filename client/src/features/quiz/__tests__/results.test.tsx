import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Results } from '../components/Results';

const quiz = {
  questions: [
    { text: 'What is 2 + 2?' },
    { text: 'Capital of France?' },
  ],
};

const review = [
  {
    qi: 0,
    isCorrect: true,
    yourText: '4',
    correctText: '4',
    explanation: 'Basic arithmetic.',
  },
  {
    qi: 1,
    isCorrect: false,
    yourText: 'Berlin',
    correctText: 'Paris',
    explanation: 'Paris is the capital of France.',
  },
];

const base = {
  remark: 'Getting Stronger',
  review,
  quiz,
  showAllReview: false,
  onToggleReview: vi.fn(),
  onRetry: vi.fn(),
  onBack: vi.fn(),
};

describe('quiz results', () => {
  it('shows the score, time and try-again action', () => {
    render(
      <Results
        {...base}
        result={{ passed: true, correct: 8, total: 10, scorePct: 80 }}
        elapsed={252}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Well done!' })).toBeInTheDocument();
    expect(screen.getByText((_, node) => node?.textContent === 'You scored 8 out of 10')).toBeInTheDocument();
    expect(screen.getByText('04:12')).toBeInTheDocument();
    expect(screen.getByText('Time taken')).toBeInTheDocument();
    expect(screen.getByText('+80 XP')).toBeInTheDocument();
    expect(screen.getByText(/Great effort/)).toBeInTheDocument();
    expect(screen.getByText(/Keep practising to master this topic/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review answers' })).toBeInTheDocument();
  });

  it('uses keep-going copy when the attempt did not pass', () => {
    render(
      <Results
        {...base}
        result={{ passed: false, correct: 2, total: 10, scorePct: 20 }}
        elapsed={59}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Keep going' })).toBeInTheDocument();
    expect(screen.getByText(/You scored/)).toBeInTheDocument();
    expect(screen.getByText('+20 XP')).toBeInTheDocument();
    expect(screen.getByText(/Every try makes you stronger/)).toBeInTheDocument();
  });

  it('lists right and wrong answers when review is open', async () => {
    const onToggleReview = vi.fn();
    const { rerender } = render(
      <Results
        {...base}
        onToggleReview={onToggleReview}
        result={{ passed: false, correct: 1, total: 2, scorePct: 50 }}
        elapsed={29}
      />,
    );

    expect(screen.queryByLabelText('Answer review')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Review answers' }));
    expect(onToggleReview).toHaveBeenCalled();

    rerender(
      <Results
        {...base}
        showAllReview
        onToggleReview={onToggleReview}
        result={{ passed: false, correct: 1, total: 2, scorePct: 50 }}
        elapsed={29}
      />,
    );

    const reviewRegion = screen.getByLabelText('Answer review');
    expect(reviewRegion).toHaveTextContent('Q1. What is 2 + 2?');
    expect(reviewRegion).toHaveTextContent('Your answer: 4');
    expect(reviewRegion).toHaveTextContent('Q2. Capital of France?');
    expect(reviewRegion).toHaveTextContent('Your answer: Berlin');
    expect(reviewRegion).toHaveTextContent('Correct answer: Paris');
    expect(reviewRegion).toHaveTextContent('Paris is the capital of France.');
    expect(screen.getByRole('button', { name: 'Hide review' })).toBeInTheDocument();
  });
});
