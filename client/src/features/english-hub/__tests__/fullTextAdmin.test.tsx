import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { api } from '../../../mock/apiPath';
import { FullTextAdmin } from '../components/admin/FullTextAdmin';
import { englishHubHandlers } from '../mock/handlers';

const server = setupServer(...englishHubHandlers);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
});
afterAll(() => server.close());

let n = 0;
/** A fresh article id per test: the mock keeps one text per article. */
function renderAdmin() {
  n += 1;
  const article = { id: `article-${n}`, title: 'Macbeth', slug: 'macbeth' };
  render(<FullTextAdmin article={article} pollMs={10} />);
  return article;
}

const PLAY = 'ACT I\nSCENE I. An open place.\nFIRST WITCH.\nWhen shall we three meet again?';

describe('English Hub admin — Read the Full Text', () => {
  it('starts with nothing imported and checks the structure before any AI runs', async () => {
    const user = userEvent.setup();
    renderAdmin();
    expect(await screen.findByRole('heading', { name: 'Import the text' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: /Check structure/ }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a file or paste the text first.');

    await user.type(screen.getByLabelText('…or paste the text'), PLAY);
    await user.click(screen.getByRole('button', { name: /Check structure/ }));
    expect(await screen.findByText(/5 parts, 28 scenes, 2107/)).toBeVisible();
    expect(screen.getByText(/12 front-matter lines skipped/)).toBeVisible();
  });

  it('imports, shows progress, then the draft to review and publish', async () => {
    const user = userEvent.setup();
    renderAdmin();
    await user.type(await screen.findByLabelText('…or paste the text'), PLAY);
    await user.click(screen.getByRole('button', { name: /Start import/ }));

    const contents = await screen.findByRole('list', { name: 'Contents' });
    expect(within(contents).getByText('Act 1')).toBeVisible();
    expect(screen.getByText('Draft')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Import again' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: /Publish/ }));
    await waitFor(() => expect(screen.getByText('Published')).toBeVisible());
    expect(screen.getByRole('button', { name: 'Unpublish' })).toBeVisible();
    expect(screen.getByRole('link', { name: /Open learner page/ })).toHaveAttribute('href', '/english-hub/macbeth/full-text');
  });

  it('shows progress while the import runs', async () => {
    const user = userEvent.setup();
    const article = renderAdmin();
    server.use(
      http.get(api(`/api/english-hub/admin/articles/${article.id}/full-text/import`), () =>
        HttpResponse.json({
          status: 'draft',
          kind: 'play',
          parts: [],
          stats: { parts: 0, scenes: 0, lines: 0, notes: 0 },
          warnings: [],
          publishedAt: null,
          import: { status: 'running', jobId: 'j', percent: 45, stage: 'draft', error: null, source: 'text' },
        }),
      ),
    );
    await user.type(await screen.findByLabelText('…or paste the text'), PLAY);
    await user.click(screen.getByRole('button', { name: /Start import/ }));
    expect(await screen.findByRole('progressbar', { name: 'Import progress' })).toHaveAttribute('value', '45');
    expect(screen.getByText(/45% — draft/)).toBeVisible();
    expect(screen.getByRole('button', { name: /Import running/ })).toBeDisabled();
  });

  it('opens a scene to check its lines and fixes its title', async () => {
    const user = userEvent.setup();
    renderAdmin();
    await user.type(await screen.findByLabelText('…or paste the text'), PLAY);
    await user.click(screen.getByRole('button', { name: /Start import/ }));
    const contents = await screen.findByRole('list', { name: 'Contents' });

    await user.click(within(contents).getByRole('button', { name: /The Witches Meet/ }));
    expect(await screen.findByText('When shall we three meet again?')).toBeVisible();
    expect(screen.getByRole('list', { name: 'Notes' })).toHaveTextContent('When the fighting and chaos are over.');

    const title = screen.getByLabelText('Scene title');
    await user.clear(title);
    await user.type(title, 'Three Witches');
    await user.click(screen.getByRole('button', { name: 'Save title' }));
    await waitFor(() =>
      expect(within(screen.getByRole('list', { name: 'Contents' })).getByRole('button', { name: /Three Witches/ })).toBeVisible(),
    );
  });

  it('writes quizzes with AI, then reviews and publishes them one by one', async () => {
    const user = userEvent.setup();
    renderAdmin();
    await user.type(await screen.findByLabelText('…or paste the text'), PLAY);
    await user.click(screen.getByRole('button', { name: /Start import/ }));
    await screen.findByRole('list', { name: 'Contents' });

    const quizzes = await screen.findByRole('region', { name: 'Quizzes' });
    expect(within(quizzes).getByText('No quizzes yet.')).toBeVisible();
    await user.click(within(quizzes).getByRole('button', { name: /Write quizzes with AI/ }));
    // Wait for the quizzes themselves: the job runs for a poll or two first.
    expect(await within(quizzes).findByText('Quick Check: Act 1')).toBeVisible();
    const list = within(quizzes).getByRole('list', { name: 'Quizzes' });
    expect(within(list).getByText('Final Quiz: Macbeth')).toBeVisible();

    await user.click(within(list).getByRole('button', { name: /^Quick Check: Act 1/ }));
    expect((await within(list).findAllByText('(correct)')).length).toBe(5);

    await user.click(within(list).getByRole('button', { name: 'Publish Quick Check: Act 1' }));
    await waitFor(() => expect(within(list).getAllByText('Published')).toHaveLength(1));
    expect(within(list).getByRole('button', { name: 'Unpublish' })).toBeVisible();
  });

  it('shows a failed import and a server error', async () => {
    const user = userEvent.setup();
    const article = renderAdmin();
    server.use(
      http.get(api(`/api/english-hub/admin/articles/${article.id}/full-text/import`), () =>
        HttpResponse.json({
          status: 'draft',
          kind: 'play',
          parts: [],
          stats: { parts: 0, scenes: 0, lines: 0, notes: 0 },
          warnings: [],
          publishedAt: null,
          import: { status: 'failed', jobId: 'j', percent: 0, stage: '', error: 'No acts were recognised', source: 'text' },
        }),
      ),
    );
    await user.type(await screen.findByLabelText('…or paste the text'), 'just a list');
    await user.click(screen.getByRole('button', { name: /Start import/ }));
    expect(await screen.findByText(/The last import failed: No acts were recognised/)).toBeVisible();
  });

  it('deletes the text after confirming', async () => {
    const user = userEvent.setup();
    renderAdmin();
    await user.type(await screen.findByLabelText('…or paste the text'), PLAY);
    await user.click(screen.getByRole('button', { name: /Start import/ }));
    await screen.findByRole('list', { name: 'Contents' });

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: /Delete/ }));
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Contents' })).toBeNull());
    expect(screen.getByRole('heading', { name: 'Import the text' })).toBeVisible();
  });
});
