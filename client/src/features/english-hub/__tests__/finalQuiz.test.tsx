/**
 * #997: the Final Challenge page that replaced Extract walkthrough, and the Overview's act rows and
 * theme cards that now open their own pages.
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { englishHubHandlers } from '../mock/handlers';
import { mockArticles, mockBlocks, mockNav, mockOverviewSection } from '../mock/fixtures';
import ArticleSectionPage from '../pages/ArticleSectionPage';
import type { EnglishHubBlock, Quiz } from '../types';

const server = setupServer(...englishHubHandlers);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const macbeth = mockArticles.find((a) => a.slug === 'macbeth')!;

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/english-hub/:slug/:sectionKey" element={<ArticleSectionPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const FINAL: Quiz = {
  key: 'final',
  kind: 'final',
  title: 'Final Quiz: Macbeth',
  questions: [
    {
      id: 'f1',
      tag: 'Recall',
      prompt: 'Who kills King Duncan?',
      options: [
        { id: 'a', label: 'Banquo' },
        { id: 'b', label: 'Macbeth' },
      ],
      answerId: 'b',
      explanation: 'Macbeth murders Duncan in his sleep.',
    },
  ] as Quiz['questions'],
};

describe('Final Challenge', () => {
  it('is in the sidebar instead of Extract walkthrough, and can be taken', async () => {
    let sent: unknown = null;
    server.use(
      http.get('*/api/english-hub/articles/macbeth/quizzes/final', () => HttpResponse.json({ quiz: FINAL })),
      http.post('*/api/english-hub/articles/macbeth/quizzes/final/attempts', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ correct: 1, total: 1, xpAwarded: 20, completedKeys: ['final'] });
      }),
    );
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/final-quiz');

    expect(await screen.findByRole('heading', { level: 2, name: 'Final Challenge: Macbeth' })).toBeVisible();
    const nav = screen.getByRole('navigation', { name: 'Macbeth sections' });
    expect(within(nav).getByRole('link', { name: /Final Challenge/ })).toHaveAttribute('href', '/english-hub/macbeth/final-quiz');
    expect(within(nav).queryByText(/Extract walkthrough/)).toBeNull();

    expect(screen.getByRole('heading', { name: 'Who kills King Duncan?' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Macbeth/ }));
    expect(screen.getByText('Correct!')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /See Results/ }));

    expect(await screen.findByText('Final Challenge Complete!')).toBeVisible();
    expect(screen.getByText('+20 XP')).toBeVisible();
    expect(sent).toEqual({ answers: [{ questionId: 'f1', optionId: 'b' }] });
  });

  it('says the quiz is not published yet when there is none', async () => {
    server.use(
      http.get('*/api/english-hub/articles/macbeth/quizzes/final', () =>
        HttpResponse.json({ code: 'NOT_FOUND', message: 'Quiz not found' }, { status: 404 }),
      ),
    );
    renderAt('/english-hub/macbeth/final-quiz');
    expect(await screen.findByText(/has not been published here yet/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /See Results/ })).toBeNull();
  });
});

function block(over: Partial<EnglishHubBlock>): EnglishHubBlock {
  return { ...mockBlocks[0], primaryHref: '', secondaryLabel: '', secondaryHref: 'hub-band:plot', ...over };
}

describe('Overview links', () => {
  it('opens each act from its plot row and each theme from its card', async () => {
    const blocks = [
      block({ id: 'p1', eyebrow: 'ACT 1', title: 'The Prophecy and the Temptation', primaryLabel: 'Coming soon' }),
      block({ id: 'p2', eyebrow: 'ACT 2', title: 'The Murder of King Duncan', primaryLabel: 'Coming soon' }),
      block({ id: 'p3', eyebrow: 'ACT 3', title: 'A Crown Built on Fear', primaryLabel: 'Read on', primaryHref: '/somewhere' }),
      block({ id: 't1', title: 'Ambition', primaryLabel: 'View details', secondaryHref: 'hub-band:themes' }),
      block({ id: 't2', title: 'Supernatural', primaryLabel: 'View details', secondaryHref: 'hub-band:themes' }),
      block({ id: 't3', title: 'Loyalty', primaryLabel: 'View details', secondaryHref: 'hub-band:themes' }),
    ];
    server.use(
      http.get('*/api/english-hub/articles/macbeth/sections/overview', () =>
        HttpResponse.json({ article: macbeth, nav: mockNav, section: { ...mockOverviewSection, articleId: macbeth.id }, blocks }),
      ),
    );
    renderAt('/english-hub/macbeth/overview');

    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Explore Act 2' })).toHaveAttribute('href', '/english-hub/macbeth/act-by-act?act=act-2'),
    );
    expect(screen.getByRole('link', { name: 'Explore Act 1' })).toHaveAttribute('href', '/english-hub/macbeth/act-by-act?act=act-1');
    // An admin's own link is kept.
    expect(screen.getByRole('link', { name: 'Read on' })).toHaveAttribute('href', '/somewhere');
    expect(screen.queryByText('Coming soon')).toBeNull();

    const themes = screen.getByRole('region', { name: /Key themes/ });
    const details = within(themes).getAllByRole('link', { name: /View details/ });
    await waitFor(() => expect(details[0]).toHaveAttribute('href', '/english-hub/macbeth/themes?theme=ambition'));
    // "Supernatural" matches "The Supernatural"; no theme is called "Loyalty", so it opens the list.
    expect(details[1]).toHaveAttribute('href', '/english-hub/macbeth/themes?theme=the-supernatural');
    expect(details[2]).toHaveAttribute('href', '/english-hub/macbeth/themes');
  });
});
