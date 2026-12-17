import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { api } from '../../../mock/apiPath';
import { getQuiz } from '../api';
import { englishHubHandlers } from '../mock/handlers';
import ArticleSectionPage from '../pages/ArticleSectionPage';

/**
 * The live site today (#959): the article and its nav exist, but the server has no store for these
 * six pages, so every one of their routes answers 404. Macbeth's shipped content fills them.
 */
const notFound = () => HttpResponse.json({ code: 'NOT_FOUND', message: 'API route not found' }, { status: 404 });
const LIVE_TODAY = [
  http.all(api('/api/english-hub/articles/:slug/characters*'), notFound),
  http.all(api('/api/english-hub/articles/:slug/themes*'), notFound),
  http.all(api('/api/english-hub/articles/:slug/context'), notFound),
  http.all(api('/api/english-hub/articles/:slug/quotations*'), notFound),
  http.all(api('/api/english-hub/articles/:slug/essay-plans*'), notFound),
  http.all(api('/api/english-hub/articles/:slug/extracts*'), notFound),
  http.all(api('/api/english-hub/articles/:slug/quizzes/*'), notFound),
];

const server = setupServer(...englishHubHandlers);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => {
  window.localStorage.clear();
  server.use(...LIVE_TODAY);
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/english-hub/:slug/:sectionKey" element={<ArticleSectionPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Macbeth pages with no server store yet', () => {
  it.each([
    ['characters', /Macbeth/],
    ['themes', /Themes in Macbeth/],
    ['context', 'Explore the Context'],
    ['quotations', 'Key Quotations'],
    ['essay-plans', 'Essay Studio'],
  ])('%s shows its page, not Coming soon', async (section, heading) => {
    renderAt(`/english-hub/macbeth/${section}`);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: heading })).toBeVisible());
    expect(screen.queryByText('Coming soon')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Back to Overview' })).toBeNull();
  });

  it('saves quotes in the browser and keeps them', async () => {
    const user = userEvent.setup();
    const first = renderAt('/english-hub/macbeth/quotations');
    await screen.findByRole('heading', { name: /^All \d+ Quotes$/ });
    await user.click(screen.getByRole('button', { name: 'Save', pressed: false }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Saved', pressed: true })).toBeVisible());
    expect(screen.queryByText('That change could not be saved. Try again.')).toBeNull();
    first.unmount();

    renderAt('/english-hub/macbeth/quotations?tab=saved');
    const list = await screen.findByRole('region', { name: 'Saved quotations' });
    expect(within(list).getByText('“Vaulting ambition, which o’erleaps itself”')).toBeVisible();
  });

  it('runs the context quick check and remembers it was done', async () => {
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/context?tab=quiz');
    const check = await screen.findByRole('region', { name: 'Quick Check: Macbeth Context' });
    const answers = [/James I/, /authority came from God/, /Gunpowder Plot/];
    for (const [i, answer] of answers.entries()) {
      await user.click(within(check).getByRole('button', { name: answer }));
      await user.click(within(check).getByRole('button', { name: i === answers.length - 1 ? /See Results/ : /Next Question/ }));
    }
    await waitFor(() => expect(within(check).getByText('Context Checked!')).toBeVisible());
    expect(within(check).getByText('3 / 3 Correct')).toBeVisible();
    expect(window.localStorage.getItem('englishHub:macbeth:progress')).toContain('context-macbeth');
  });

  it('never fakes act checks or the final quiz, which are the server’s', async () => {
    await expect(getQuiz('macbeth', 'act-1')).rejects.toMatchObject({ status: 404 });
    await expect(getQuiz('macbeth', 'final')).rejects.toMatchObject({ status: 404 });
  });

  it('keeps Coming soon for an article with no content at all', async () => {
    renderAt('/english-hub/a-christmas-carol/quotations');
    await waitFor(() => expect(screen.getByRole('link', { name: 'Back to Overview' })).toBeVisible());
  });
});
