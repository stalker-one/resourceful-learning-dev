/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { completeMockGame, hasAnswerLeak, resetWordQuestMocks, startMockGame } from '../../../mock/fixtures/word-quest';
import { wordQuestFeature } from '../index';
import WordQuestGamePage from '../pages/WordQuestGamePage';
import WordQuestSetupPage from '../pages/WordQuestSetupPage';

afterEach(() => {
  cleanup();
  resetWordQuestMocks();
});

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/word-quest" element={<WordQuestSetupPage />} />
        <Route path="/word-quest/:gameId" element={<WordQuestGamePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Word Quest', () => {
  it('registers the feature routes', () => {
    expect(wordQuestFeature.key).toBe('word-quest');
    expect(wordQuestFeature.routes.map((route) => route.path)).toEqual([
      '/word-quest',
      '/word-quest/:gameId',
    ]);
  });

  it('starts from the mode picker and accepts a guess', async () => {
    const user = userEvent.setup();
    renderApp('/word-quest');
    await user.click(screen.getByRole('button', { name: 'Biology' }));
    await user.click(screen.getByRole('button', { name: 'Play' }));

    expect(await screen.findByText('Round 1/10')).toBeInTheDocument();
    expect(screen.getByText('The building block of life.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'C' }));
    expect(screen.getByRole('button', { name: 'C' })).toBeDisabled();
    expect(screen.getByLabelText('Word tiles')).toHaveTextContent('C');
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('C is in the word.');
  });

  it('decrements hints when a hint is used', async () => {
    const user = userEvent.setup();
    startMockGame('fun', 'medium');
    renderApp('/word-quest/wq_demo');
    expect(await screen.findByRole('button', { name: 'Hint (2)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hint (2)' }));
    expect(await screen.findByRole('button', { name: 'Hint (1)' })).toBeInTheDocument();
    expect(screen.getByLabelText('Word tiles')).toHaveTextContent('H');
  });

  it('advances to the next round after a solved word', async () => {
    const user = userEvent.setup();
    startMockGame('fun', 'medium');
    renderApp('/word-quest/wq_demo');
    expect(await screen.findByText('Round 1/10')).toBeInTheDocument();
    for (const letter of ['H', 'E', 'A', 'R', 'T']) {
      await user.click(screen.getByRole('button', { name: letter }));
    }
    expect(await screen.findByRole('heading', { name: 'HEART' })).toBeInTheDocument();
    expect(screen.getByText(/The organ that pumps blood/)).toBeInTheDocument();
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('You found HEART.');
    await user.click(screen.getByRole('button', { name: 'Next word' }));
    expect(await screen.findByText('Round 2/10')).toBeInTheDocument();
    expect(screen.getByText('It lives inside the skull.')).toBeInTheDocument();
  });

  it('accepts a physical keyboard guess', async () => {
    const user = userEvent.setup();
    startMockGame('fun', 'medium');
    renderApp('/word-quest/wq_demo');
    expect(await screen.findByText('Round 1/10')).toBeInTheDocument();
    await user.keyboard('e');
    expect(screen.getByRole('button', { name: 'E' })).toBeDisabled();
    expect(screen.getByLabelText('Word tiles')).toHaveTextContent('E');
  });

  it('resumes the same mock game from the URL', async () => {
    const user = userEvent.setup();
    startMockGame('fun', 'medium');
    const first = renderApp('/word-quest/wq_demo');
    expect(await screen.findByText('Round 1/10')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'H' }));
    first.unmount();
    renderApp('/word-quest/wq_demo');
    expect(await screen.findByRole('button', { name: 'H' })).toBeDisabled();
    expect(screen.getByLabelText('Word tiles')).toHaveTextContent('H');
  });

  it('does not put the answer in client state while the round is in play', () => {
    const game = startMockGame('fun', 'medium');
    expect(game.status).toBe('playing');
    expect(game.roundResult).toBeNull();
    expect(JSON.stringify(game)).not.toContain('HEART');
    expect(hasAnswerLeak(game)).toBe(false);
  });

  it('shows the summary after a completed quest', async () => {
    completeMockGame();
    renderApp('/word-quest/wq_demo');
    expect(await screen.findByRole('heading', { name: 'Quest complete' })).toBeInTheDocument();
    expect(screen.getByText('10/10 words')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Play again' })).toHaveAttribute('href', '/word-quest');
    expect(screen.getByRole('link', { name: 'Test me on these words' })).toHaveAttribute('href', '/test-me');
  });

  it('runs the game inside the focused shell with a way back to setup', () => {
    const game = wordQuestFeature.routes.find((route) => route.path === '/word-quest/:gameId');
    expect(game).toMatchObject({ layout: 'focused', focus: { title: 'Word Quest', exitTo: '/word-quest' } });
    expect(wordQuestFeature.routes.find((route) => route.path === '/word-quest')?.layout).toBeUndefined();
  });
});
