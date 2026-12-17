/** @vitest-environment jsdom */
/**
 * The Explore shelf (#1009).
 *
 * 18,786 seeded cards were unreachable: the list showed the decks a learner had already made, so
 * a new account saw an empty page in front of a full library. What matters here is that the
 * library appears, that opening one is the ordinary generate call rather than a special path,
 * and that a shelf which cannot be read never takes the learner's own decks down with it.
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { ExploreRows } from '../components/ExploreRows';
import { ExploreShelf } from '../components/ExploreShelf';
import type { ShelfDeck } from '../types';

const SHELF: ShelfDeck[] = [
  {
    topicId: 431,
    keyStage: 'KS2',
    yearGroup: 'Year 4',
    subject: 'Maths',
    unit: 'Unit 8: Fractions',
    topic: '4. Ordering fractions',
    cards: 12,
    titleImage: '/uploads/covers/abc.jpg',
  },
  {
    topicId: 432,
    keyStage: 'KS2',
    yearGroup: 'Year 4',
    subject: 'Science',
    unit: 'Unit 2: Plants',
    topic: '1. What plants need',
    cards: 10,
    titleImage: null,
  },
];

let asked: URL[] = [];

function shelfReturning(decks: ShelfDeck[], status = 200) {
  server.use(
    http.get(api('/api/flashcards/explore'), ({ request }) => {
      asked.push(new URL(request.url));
      if (status !== 200) return new HttpResponse(null, { status });
      return HttpResponse.json({ decks, scope: 'learner' });
    }),
  );
}

/** Different decks per key stage, so a row can be empty while the rest are not. */
function shelfPerKeyStage(byStage: Record<string, ShelfDeck[]>) {
  server.use(
    http.get(api('/api/flashcards/explore'), ({ request }) => {
      const url = new URL(request.url);
      asked.push(url);
      const stage = url.searchParams.get('keyStage') ?? '';
      return HttpResponse.json({ decks: byStage[stage] ?? [], scope: 'all' });
    }),
  );
}

function renderRows() {
  const onOpen = vi.fn();
  render(
    <MemoryRouter>
      <ExploreRows opening={null} onOpen={onOpen} />
    </MemoryRouter>,
  );
  return { onOpen };
}

function renderShelf(props: Partial<React.ComponentProps<typeof ExploreShelf>> = {}) {
  const onOpen = vi.fn();
  render(
    <MemoryRouter>
      <ExploreShelf keyStage="KS2" onOpen={onOpen} {...props} />
    </MemoryRouter>,
  );
  return { onOpen };
}

beforeEach(() => {
  asked = [];
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('the Explore shelf', () => {
  it('shows the decks already written, with where each one sits', async () => {
    shelfReturning(SHELF);
    renderShelf();

    const shelf = await screen.findByRole('list', { name: 'Flashcards to explore' });
    expect(within(shelf).getByText('4. Ordering fractions')).toBeInTheDocument();
    expect(within(shelf).getByText('1. What plants need')).toBeInTheDocument();
    // Enough to choose between them without opening either.
    expect(within(shelf).getByText(/KS2 · Year 4 · 12 cards/)).toBeInTheDocument();
    /*
     * "Ready to play" is gone (#1052). It was on every card on this shelf — a label true of all
     * of them tells a learner nothing — and it was the thing pushing "Open deck" to a different
     * height on each card. Every deck now has the same two-line title, one meta line and an
     * action pinned to the foot.
     */
    expect(within(shelf).queryByText('Ready to play')).toBeNull();
    expect(within(shelf).getAllByRole('button', { name: /open deck/i })).toHaveLength(2);
  });

  it('asks for the learner key stage it was given', async () => {
    shelfReturning(SHELF);
    renderShelf({ keyStage: 'KS1' });

    await screen.findByRole('list', { name: 'Flashcards to explore' });
    expect(asked[0].searchParams.get('keyStage')).toBe('KS1');
  });

  it('opens a deck by handing it back, not by inventing its own request', async () => {
    shelfReturning(SHELF);
    const { onOpen } = renderShelf();

    const shelf = await screen.findByRole('list', { name: 'Flashcards to explore' });
    await userEvent.click(within(shelf).getAllByRole('button')[0]);

    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ topicId: 431 }));
  });

  it('says which one is opening, without disabling the rest', async () => {
    shelfReturning(SHELF);
    renderShelf({ opening: 431 });

    const shelf = await screen.findByRole('list', { name: 'Flashcards to explore' });
    const [first, second] = within(shelf).getAllByRole('button');
    expect(first).toHaveTextContent('Opening…');
    expect(first).toBeDisabled();
    expect(second).toBeEnabled();
  });

  it('shows nothing at all when nothing is seeded, rather than an empty heading', async () => {
    shelfReturning([]);
    renderShelf();

    await waitFor(() => expect(asked).toHaveLength(1));
    expect(screen.queryByRole('heading', { name: /Explore flashcards/ })).not.toBeInTheDocument();
  });

  it('disappears quietly when the shelf cannot be read', async () => {
    // The learner's own decks are a separate request; a broken shelf must not look like a
    // broken page.
    shelfReturning([], 503);
    renderShelf();

    await waitFor(() => expect(asked).toHaveLength(1));
    expect(screen.queryByRole('heading', { name: /Explore flashcards/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('tells a teacher the shelf is the whole curriculum, not their year', async () => {
    shelfReturning(SHELF);
    renderShelf({ forOthers: true });

    expect(await screen.findByText(/whole curriculum/i)).toBeInTheDocument();
  });
});

/*
 * Every card the same shape (#1052).
 *
 * The shelf drew its own card: no line clamp on the title, a unit line of whatever length the
 * unit was, and a "Ready to play" chip wherever the content left it. A row of four had the title
 * running one to three lines and the "Open deck" button at four different heights.
 */
describe('the Explore shelf lines its cards up', () => {
  it('gives a long title and a short one the same card', async () => {
    shelfReturning([
      {
        ...SHELF[0],
        topicId: 1,
        topic: 'The composition and evolution of the Earth’s atmosphere over geological time',
        unit: 'Chemistry of the Atmosphere',
      },
      { ...SHELF[0], topicId: 2, topic: 'Fractions', unit: 'Number' },
    ]);
    renderShelf();

    const shelf = await screen.findByRole('list', { name: 'Flashcards to explore' });
    const cards = within(shelf).getAllByRole('button', { name: /open deck/i });
    expect(cards).toHaveLength(2);

    /*
     * The title is clamped to two lines, so the longest topic in the curriculum cannot push the
     * button down. Asserted through the class rather than by measuring: jsdom has no layout, so
     * a height comparison here would pass whatever the CSS said.
     */
    for (const card of cards) {
      const title = within(card).getByText(/atmosphere|Fractions/);
      expect(title.className).toContain('title');
    }

    // The unit no longer appears at all: it was the variable-length line doing the pushing.
    expect(within(shelf).queryByText(/Chemistry of the Atmosphere/)).toBeNull();
  });
});

/*
 * The library is for everybody (#1052).
 *
 * The shelf this replaces asked for **one** key stage — the learner's — and returned `null` when
 * that came back empty. A parent, a teacher and a school admin have no key stage of their own,
 * so all three were shown a blank page where the library should be.
 */
describe('Explore shows every key stage, to everybody', () => {
  it('asks for each key stage rather than for one', async () => {
    shelfReturning(SHELF);
    renderRows();

    await screen.findByRole('heading', { name: /explore flashcards/i });

    const stages = asked.map((url) => url.searchParams.get('keyStage'));
    /*
     * The hub's codes, KS1 to KS5 (#1096).
     *
     * It used to ask for `GCSE`, which is a *year group* inside KS4 and not a key stage the hub
     * has — so that request matched nothing and the GCSE row was dropped as empty every single
     * time. KS5 was not asked for at all, so A Level decks were unreachable.
     */
    expect(stages).toEqual(expect.arrayContaining(['KS1', 'KS2', 'KS3', 'KS4', 'KS5']));
    expect(stages).not.toContain('GCSE');
    // Never a request without one: a bare call would return a shuffled mix and no full row.
    expect(stages.filter((k) => !k)).toHaveLength(0);
  });

  it('shows GCSE and A Level under the names a learner uses', async () => {
    shelfPerKeyStage({ KS4: SHELF, KS5: SHELF });
    renderRows();

    await screen.findByRole('heading', { name: /explore flashcards/i });

    // Queried as KS4 and KS5; labelled as the learner knows them.
    expect(await screen.findByRole('heading', { name: 'GCSE' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'A Level' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'KS4' })).toBeNull();
  });

  it('does not vanish when one key stage is empty', async () => {
    // KS1 has nothing; the rest do. The row goes, the library stays.
    shelfPerKeyStage({ KS1: [], KS2: SHELF, KS3: SHELF, GCSE: SHELF });
    renderRows();

    await screen.findByRole('heading', { name: /explore flashcards/i });
    expect(await screen.findByRole('list', { name: /KS2 flashcards/i })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: /KS1 flashcards/i })).toBeNull();
  });
});
