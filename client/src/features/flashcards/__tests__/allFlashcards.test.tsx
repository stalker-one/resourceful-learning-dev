/**
 * The View All page (#1053).
 *
 * Written because this page could not be checked in a browser — Chrome's renderer froze partway
 * through the work — so a render test is what stands in for opening it. It covers the thing a
 * blank screen would be: that the page mounts at all, under both entry points.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { ToastProvider } from '../../../ui';
import AllFlashcardsPage from '../pages/AllFlashcardsPage';

const OWN = [
  {
    id: 'd1',
    title: 'Ordering fractions',
    subject: 'Maths',
    unit: 'Number',
    tags: [],
    cards: 12,
    known: 6,
    due: 4,
    keyStage: 'KS2',
    yearGroup: 'Year 4',
  },
  {
    id: 'd2',
    title: 'Cell structure',
    subject: 'Biology',
    unit: 'Cells',
    tags: [],
    cards: 10,
    known: 10,
    due: 0,
    keyStage: 'KS3',
    yearGroup: 'Year 8',
  },
];

const SHELF = [
  {
    topicId: 7,
    keyStage: 'KS2',
    yearGroup: 'Year 4',
    subject: 'Science',
    unit: 'Plants',
    topic: 'What plants need',
    cards: 12,
    titleImage: null,
  },
];

function stub() {
  server.use(
    http.get(api('/api/flashcards/decks'), () => HttpResponse.json({ decks: OWN })),
    http.get(api('/api/flashcards/explore'), () => HttpResponse.json({ decks: SHELF, scope: 'all' })),
  );
}

function renderAt(path: string) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/flashcards/all" element={<AllFlashcardsPage />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  stub();
});

describe('the View All page (#1053)', () => {
  it('lists the learner own decks, and is called My Flashcards', async () => {
    renderAt('/flashcards/all');

    expect(await screen.findByRole('heading', { name: 'My Flashcards' })).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'All flashcards' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText('Ordering fractions')).toBeInTheDocument();

    // Their own deck shows how much of it they know; "Study deck", not "Open deck".
    expect(within(list).getByText('50%')).toBeInTheDocument();
    expect(within(list).getAllByRole('button', { name: /study deck/i })).toHaveLength(2);
  });

  it('is titled and filtered for the key stage it was opened from', async () => {
    renderAt('/flashcards/all?keyStage=KS2');

    expect(await screen.findByRole('heading', { name: 'KS2 Flashcards' })).toBeInTheDocument();

    const list = await screen.findByRole('list', { name: 'All flashcards' });
    expect(within(list).getByText('What plants need')).toBeInTheDocument();
    /*
     * A library deck is not theirs yet, so there is no progress to show — a 0% bar says
     * something different from no bar at all — and it is opened rather than studied.
     */
    expect(within(list).getByRole('button', { name: /open deck/i })).toBeInTheDocument();
  });

  it('filters by subject and searches, together', async () => {
    renderAt('/flashcards/all');
    const user = userEvent.setup();
    await screen.findByRole('list', { name: 'All flashcards' });

    await user.selectOptions(screen.getByLabelText('Subject'), 'Biology');
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'All flashcards' })).getAllByRole('listitem'),
      ).toHaveLength(1),
    );
    expect(screen.getByText('Cell structure')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Subject'), '');
    await user.type(screen.getByLabelText('Search decks'), 'fractions');
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'All flashcards' })).getAllByRole('listitem'),
      ).toHaveLength(1),
    );
    expect(screen.getByText('Ordering fractions')).toBeInTheDocument();
  });

  it('says so when nothing matches, rather than showing a bare grid', async () => {
    renderAt('/flashcards/all');
    const user = userEvent.setup();
    await screen.findByRole('list', { name: 'All flashcards' });

    await user.type(screen.getByLabelText('Search decks'), 'nothing like this exists');
    expect(await screen.findByText(/Nothing matches that/i)).toBeInTheDocument();
  });
});

/*
 * The year group filter (#1096).
 *
 * Under the key stage, and only when one is chosen — there is no year to pick among a learner's
 * own decks, and a dead select is worse than no select.
 */
describe('the year group filter (#1096)', () => {
  it('appears only once a key stage is chosen', async () => {
    renderAt('/flashcards/all');
    await screen.findByRole('list', { name: 'All flashcards' });
    expect(screen.queryByLabelText('Year group')).toBeNull();
  });

  it('offers GCSE under KS4, not a key stage called GCSE', async () => {
    renderAt('/flashcards/all?keyStage=KS4');
    await screen.findByRole('heading', { name: 'GCSE Flashcards' });

    /*
     * The select shows the learner's word; the request carries the hub's code. Conflating the
     * two is what stopped GCSE appearing anywhere at all.
     */
    const stages = screen.getByLabelText('Key stage') as HTMLSelectElement;
    expect([...stages.options].map((o) => o.value)).toEqual(
      expect.arrayContaining(['KS1', 'KS2', 'KS3', 'KS4', 'KS5']),
    );
    expect([...stages.options].map((o) => o.value)).not.toContain('GCSE');
    expect([...stages.options].map((o) => o.textContent)).toEqual(
      expect.arrayContaining(['GCSE', 'A Level']),
    );
  });
});
