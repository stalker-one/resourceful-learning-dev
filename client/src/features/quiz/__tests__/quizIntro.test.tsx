/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { QuizIntro } from '../components/QuizIntro';

describe('QuizIntro', () => {
  it('starts the quiz from the ready screen', async () => {
    const onStart = vi.fn();
    const onBack = vi.fn();
    render(
      <QuizIntro tone="y12" questionCount={10} title="Counting in twos" onStart={onStart} onBack={onBack} />,
    );

    expect(screen.getByRole('heading', { name: /Ready to test your knowledge/i })).toBeVisible();
    expect(screen.getByText('10 questions')).toBeVisible();
    expect(screen.getByText('KS1 + 2')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: /Start Quiz/i }));
    expect(onStart).toHaveBeenCalledOnce();
  });

  it('shows the secondary tip for older years', () => {
    render(
      <QuizIntro tone="y79" questionCount={10} onStart={vi.fn()} onBack={vi.fn()} />,
    );
    expect(screen.getByText(/last few questions are more challenging/i)).toBeVisible();
  });
});
