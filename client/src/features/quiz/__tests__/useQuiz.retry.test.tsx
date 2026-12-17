/** @vitest-environment jsdom */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getQuiz = vi.fn();
const submitQuizAttempt = vi.fn();
const authMe = vi.fn();

vi.mock('../../../utils/api.js', () => ({
  authMe: (...args: unknown[]) => authMe(...args),
  getQuiz: (...args: unknown[]) => getQuiz(...args),
  submitQuizAttempt: (...args: unknown[]) => submitQuizAttempt(...args),
}));

vi.mock('../../../core/features', () => ({
  useSubjectClaim: () => vi.fn(),
}));

vi.mock('../hooks/useConfetti', () => ({
  useConfetti: () => undefined,
}));

vi.mock('../../../utils/navigation.js', async () => {
  const actual = await vi.importActual<typeof import('../../../utils/navigation.js')>('../../../utils/navigation.js');
  return { ...actual, scrollToTop: vi.fn() };
});

import { useQuiz } from '../hooks/useQuiz';

function Harness() {
  const vm = useQuiz();
  return (
    <div>
      <p data-testid="session">{vm.quiz?.sessionId || ''}</p>
      <p data-testid="has-result">{vm.result ? 'yes' : 'no'}</p>
      <button type="button" onClick={() => void vm.retry()}>Try again</button>
      <button
        type="button"
        onClick={() => {
          vm.beginAttempt();
          void vm.submit();
        }}
      >
        Finish
      </button>
    </div>
  );
}

const sampleQuiz = (sessionId: string) => ({
  id: 'quiz_1',
  sessionId,
  subject: 'Science',
  title: 'Diffusion',
  questions: [
    { text: 'Q1', choices: ['a', 'b', 'c', 'd'] },
  ],
});

describe('useQuiz retry', () => {
  beforeEach(() => {
    authMe.mockResolvedValue({ loggedIn: true, user: { id: 'u1', role: 'student' } });
    getQuiz.mockResolvedValue(sampleQuiz('sess_1'));
    submitQuizAttempt.mockResolvedValue({
      attempt: { id: 'a1', correct: 0, total: 1, scorePct: 0, passed: false },
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('reloads a fresh quiz session when Try again is pressed', async () => {
    getQuiz
      .mockResolvedValueOnce(sampleQuiz('sess_1'))
      .mockResolvedValueOnce(sampleQuiz('sess_2'));

    render(
      <MemoryRouter initialEntries={['/quiz/quiz_1']}>
        <Routes>
          <Route path="/quiz/:id" element={<Harness />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByTestId('session')).toHaveTextContent('sess_1'));
    expect(getQuiz).toHaveBeenCalledWith('quiz_1');

    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    await waitFor(() => expect(screen.getByTestId('has-result')).toHaveTextContent('yes'));

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByTestId('session')).toHaveTextContent('sess_2'));
    expect(screen.getByTestId('has-result')).toHaveTextContent('no');
    expect(getQuiz).toHaveBeenCalledTimes(2);
  });
});
