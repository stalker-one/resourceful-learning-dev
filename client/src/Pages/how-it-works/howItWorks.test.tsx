/** How it Works: choose a year, take the free lesson end to end, and come back. */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import HowItWorks from '../HowItWorks';
import { DEMO_LESSONS, STAGES, lessonsFor } from './demoLessons';

function renderAt(path = '/how-it-works') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <HowItWorks />
    </MemoryRouter>,
  );
}

describe('demo lessons', () => {
  it('has one lesson per year, Reception to Year 13, each answerable', () => {
    expect(DEMO_LESSONS.map((l) => l.year)).toEqual([
      'Reception',
      ...Array.from({ length: 13 }, (_, i) => `Year ${i + 1}`),
    ]);
    for (const lesson of DEMO_LESSONS) {
      expect(STAGES.map((st) => st.key)).toContain(lesson.stage);
      for (const q of [...lesson.practice, ...lesson.quiz]) {
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(q.options.length);
      }
    }
    expect(lessonsFor('gcse').map((l) => l.year)).toEqual(['Year 10', 'Year 11']);
  });
});

describe('How it Works', () => {
  it('lets a visitor pick a stage and a year', async () => {
    const user = userEvent.setup();
    renderAt();
    expect(screen.getByRole('heading', { level: 1, name: /The smarter way to learn/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'What Animals Need to Stay Healthy' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /GCSE/ }));
    expect(screen.getByRole('button', { name: 'Year 10', pressed: true })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Energy Stores and Transfers' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Year 11' }));
    expect(screen.getByRole('heading', { name: 'Solving Quadratic Equations' })).toBeInTheDocument();
  });

  it('runs the free lesson from overview to Quest Complete', async () => {
    const user = userEvent.setup();
    renderAt();
    await user.click(screen.getByRole('button', { name: /Start Lesson/ }));

    expect(screen.getByRole('heading', { level: 1, name: 'What Animals Need to Stay Healthy' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Start: watch the video/ }));
    expect(screen.getByRole('heading', { name: 'Watch the Explainer' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Next: read the slides/ }));
    expect(screen.getByRole('heading', { name: 'What all animals need to stay healthy' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Next: practise/ }));

    // Practice: a wrong answer can be tried again.
    await user.click(screen.getByRole('button', { name: /Food/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Not quite');
    await user.click(screen.getByRole('button', { name: /Shelter/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Correct!');
    await user.click(screen.getByRole('button', { name: /Next question/ }));
    await user.click(screen.getByRole('button', { name: /False/ }));
    await user.click(screen.getByRole('button', { name: /Next: take the quiz/ }));

    const lesson = DEMO_LESSONS.find((l) => l.id === 'year-1')!;
    for (const [i, q] of lesson.quiz.entries()) {
      const answers = screen.getByRole('group', { name: 'Answers' });
      await user.click(within(answers).getByRole('button', { name: new RegExp(q.options[q.answer]) }));
      await user.click(screen.getByRole('button', { name: i === lesson.quiz.length - 1 ? /See my result/ : /Next question/ }));
    }

    expect(screen.getByRole('heading', { name: 'Quest Complete!' })).toBeInTheDocument();
    expect(screen.getByText(/Quiz score:/)).toHaveTextContent('Quiz score: 3 / 3');
    for (const join of screen.getAllByRole('link', { name: /Join Resourceful Learning/ })) {
      expect(join).toHaveAttribute('href', '/signup');
    }

    await user.click(screen.getByRole('button', { name: /Try Another Topic/ }));
    expect(screen.getByRole('heading', { name: /Choose your year/ })).toBeInTheDocument();
  });

  it('opens a lesson straight from ?lesson=', () => {
    renderAt('/how-it-works?lesson=year-13');
    expect(screen.getByRole('heading', { level: 1, name: 'Integration' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Exit Demo/ })).toBeInTheDocument();
  });
});
