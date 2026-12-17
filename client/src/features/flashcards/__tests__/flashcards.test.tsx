/** @vitest-environment jsdom */
/**
 * Smart Flashcards, learner side (#129).
 *
 * The rules worth a test are the ones that are easy to break and expensive to notice: that a card
 * cannot be graded before its answer has been seen, that the sitting is sent once rather than per
 * card, and that the key stage decides which treatment the page gets.
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { api } from '../../../mock/apiPath';
import cardStyles from '../components/DeckCard.module.css';
import { server } from '../../../test/msw/server';
import { ToastProvider } from '../../../ui';
import FlashcardsPage from '../pages/FlashcardsPage';
import StudyPage from '../pages/StudyPage';

const DECK = {
  id: 'deck1',
  title: 'Fractions',
  subject: 'maths',
  unit: 'Number',
  tags: [],
  cards: 2,
  known: 0,
  due: 2,
};

const CARDS = [
  { id: 'c1', question: 'Half of 10?', answer: '5', due: true, streak: 0, seen: false },
  { id: 'c2', question: 'A quarter of 8?', answer: '2', due: true, streak: 0, seen: false },
];

let reviews: unknown[] = [];

function stubDeck() {
  server.use(
    http.get(api('/api/flashcards/decks'), () => HttpResponse.json({ decks: [DECK] })),
    http.get(api('/api/flashcards/decks/deck1'), () =>
      HttpResponse.json({ deck: DECK, cards: CARDS }),
    ),
    http.post(api('/api/flashcards/decks/deck1/review'), async ({ request }) => {
      reviews.push(await request.json());
      return HttpResponse.json({ reviewed: 2, known: 1, xp: 1 });
    }),
  );
}

function renderAt(path: string) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/flashcards" element={<FlashcardsPage />} />
          <Route path="/flashcards/:deckId" element={<StudyPage />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

beforeEach(() => {
  reviews = [];
  localStorage.clear();
  stubDeck();
});

describe('choosing a deck', () => {
  it('leads with what is waiting rather than with the title', async () => {
    server.use(
      http.get(api('/api/flashcards/decks'), () =>
        HttpResponse.json({
          decks: [
            { ...DECK, id: 'quiet', title: 'Algebra', due: 0 },
            { ...DECK, id: 'busy', title: 'Zebras', due: 9 },
          ],
        }),
      ),
    );
    renderAt('/flashcards');

    // Named, because the banner's reasons-to-use strip is a list on the same page.
    const list = await screen.findByRole('list', { name: 'Your decks' });
    const items = within(list).getAllByRole('listitem');
    // Nine cards waiting beats a title that starts with A: this tool exists to serve the due pile.
    expect(items[0]).toHaveTextContent('Zebras');
    expect(items[1]).toHaveTextContent('Algebra');
  });

  it('says so plainly when there are no decks', async () => {
    server.use(http.get(api('/api/flashcards/decks'), () => HttpResponse.json({ decks: [] })));
    renderAt('/flashcards');

    expect(await screen.findByText('No cards yet')).toBeInTheDocument();
  });
});

describe('studying', () => {
  it('will not let somebody grade a card they have not turned over', async () => {
    renderAt('/flashcards/deck1');
    const user = userEvent.setup();

    expect(await screen.findByText('Half of 10?')).toBeInTheDocument();
    // Marking "I knew that" against a face-down card is how the schedule gets fooled.
    expect(screen.getByRole('button', { name: /knew it/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /didn.t know/i })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /show the answer/i }));
    expect(screen.getByRole('button', { name: /knew it/i })).toBeEnabled();
  });

  it('sends the whole sitting once, at the end', async () => {
    renderAt('/flashcards/deck1');
    const user = userEvent.setup();

    await screen.findByText('Half of 10?');
    await user.click(screen.getByRole('button', { name: /show the answer/i }));
    await user.click(screen.getByRole('button', { name: /knew it/i }));

    // Still nothing sent: one card graded is not a sitting.
    expect(reviews).toHaveLength(0);

    await screen.findByText('A quarter of 8?');
    await user.click(screen.getByRole('button', { name: /show the answer/i }));
    await user.click(screen.getByRole('button', { name: /didn.t know/i }));

    await waitFor(() => expect(reviews).toHaveLength(1));
    expect(reviews[0]).toMatchObject({
      results: [
        { cardId: 'c1', known: true },
        { cardId: 'c2', known: false },
      ],
    });
    expect(await screen.findByText('1 / 2')).toBeInTheDocument();
  });

  it('keeps the score on screen even when saving fails', async () => {
    server.use(
      http.post(api('/api/flashcards/decks/deck1/review'), () =>
        HttpResponse.json({ message: 'nope' }, { status: 500 }),
      ),
    );
    renderAt('/flashcards/deck1');
    const user = userEvent.setup();

    await screen.findByText('Half of 10?');
    for (const grade of [/knew it/i, /knew it/i]) {
      await user.click(screen.getByRole('button', { name: /show the answer/i }));
      await user.click(screen.getByRole('button', { name: grade }));
    }

    // They did the work; a failed write is not a reason to throw the sitting away in front of them.
    expect(await screen.findByText('2 / 2')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});

describe('which treatment the learner gets', () => {
  it('is playful for a primary year and focused for an exam year', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 2', yearGroupName: 'Year 4' }));
    const { container, unmount } = renderAt('/flashcards');
    await screen.findByText('Fractions');
    expect(container.querySelector('[data-band="playful"]')).not.toBeNull();
    // The younger copy, in the younger band.
    expect(screen.getByText(/the tricky ones come back/i)).toBeInTheDocument();
    unmount();

    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'GCSE', yearGroupName: 'Year 11' }));
    const second = renderAt('/flashcards');
    await screen.findByText('Fractions');
    expect(second.container.querySelector('[data-band="focused"]')).not.toBeNull();
    expect(screen.getByText(/self-marked recall/i)).toBeInTheDocument();
  });
});

describe('the youngest learners (#968)', () => {
  it('gives KS1/KS2 a star per known card, a sound toggle and a celebration', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 1', yearGroupName: 'Year 2' }));
    renderAt('/flashcards/deck1');
    const user = userEvent.setup();

    await screen.findByText('Half of 10?');
    expect(screen.getByLabelText('0 stars')).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Turn sound effects off' });
    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Turn sound effects on' })).toHaveAttribute('aria-pressed', 'false');
    expect(localStorage.getItem('flashcardsSoundOff')).toBe('1');

    await user.click(screen.getByRole('button', { name: /show the answer/i }));
    await user.click(screen.getByRole('button', { name: /knew it/i }));
    expect(screen.getByLabelText('1 star')).toBeInTheDocument();

    await screen.findByText('A quarter of 8?');
    await user.click(screen.getByRole('button', { name: /show the answer/i }));
    await user.click(screen.getByRole('button', { name: /knew it/i }));

    // The result screen counts what the server saved (the stub says 1 of 2).
    expect(await screen.findByText(/You earned 1 star\./)).toBeInTheDocument();
  });

  it('keeps KS3 and the exam years without the stars', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 3', yearGroupName: 'Year 8' }));
    renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');
    expect(screen.queryByLabelText(/stars?$/)).toBeNull();
    expect(screen.queryByRole('button', { name: /turn sound/i })).toBeNull();
    // Shuffle is for everyone.
    expect(screen.getByRole('button', { name: /shuffle the deck/i })).toBeEnabled();
  });
});

describe('the world the deck is studied in (#972)', () => {
  /** The scene is decoration, so it is found by its data rather than by anything a reader sees. */
  function sceneIn(container: HTMLElement): HTMLElement | null {
    return container.querySelector('[data-level]');
  }

  it('puts a KS1 learner in a place, and leaves an exam year a plain page', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 1', yearGroupName: 'Year 2' }));
    const junior = renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');

    const scene = sceneIn(junior.container)!;
    expect(scene).not.toBeNull();
    expect(scene.dataset.level).toBe('junior');
    // Decoration: it says nothing the card does not, so it is hidden from a reader entirely.
    expect(scene).toHaveAttribute('aria-hidden', 'true');
    // Maths: the painted scene for this stage and this subject is what is showing.
    expect(scene.dataset.kind).toBe('maths');
    expect(scene.querySelector('img')).toHaveAttribute('src', '/images/scenes/ks1-maths.jpg');
    junior.unmount();

    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'GCSE', yearGroupName: 'Year 11' }));
    const exam = renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');

    // Somebody revising against the clock gets a tint and nothing else — no signpost, no mascot.
    const calm = sceneIn(exam.container)!;
    expect(calm.dataset.level).toBe('calm');
    expect(calm.querySelector('svg')).toBeNull();
  });

  it('gives KS3 the subject without the characters', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 3', yearGroupName: 'Year 8' }));
    const { container } = renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');

    const scene = sceneIn(container)!;
    expect(scene.dataset.level).toBe('lower');
    // Old enough that a mascot is embarrassing: no signpost, and KS3's own painted scene.
    expect(within(scene).queryByText('maths')).toBeNull();
    expect(scene.querySelector('img')).toHaveAttribute('src', '/images/scenes/ks3-maths.jpg');
  });

  /*
   * The drawing is the fallback for a painted scene that never arrives, so the thing worth
   * testing is the handover. It used to render underneath every painted scene and show through
   * around its edges (#1029); now it waits for the image to fail.
   */
  it('falls back to the drawn scene when the painted one will not load', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 1', yearGroupName: 'Year 2' }));
    const { container } = renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');

    const scene = sceneIn(container)!;
    // While the painting is up, there is exactly one scene on the screen — no drawing beneath it.
    expect(scene.querySelector('svg')).toBeNull();
    expect(within(scene).queryByText('maths')).toBeNull();

    fireEvent.error(scene.querySelector('img')!);

    // The file is gone, so the drawing is back: signpost, mascot and all.
    expect(scene.querySelector('img')).toBeNull();
    expect(within(scene).getByText('maths')).toBeInTheDocument();
    expect(scene.querySelector('svg')).not.toBeNull();
  });

  it('draws a different world for a different subject', async () => {
    const science = { ...DECK, subject: 'Biology' };
    server.use(
      http.get(api('/api/flashcards/decks/deck1'), () =>
        HttpResponse.json({ deck: science, cards: CARDS }),
      ),
    );
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 2', yearGroupName: 'Year 4' }));
    const { container } = renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');

    const scene = sceneIn(container)!;
    // A leaf and a green sky, not a calculator and a blue one — the point of the whole exercise.
    expect(scene.dataset.kind).toBe('biology');
    expect(scene.dataset.tone).toBe('green');
  });

  it('shows the youngest learners their streak and XP, and nobody else', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 1', yearGroupName: 'Year 2' }));
    const junior = renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');
    expect(screen.getByText(/Streak:/)).toBeInTheDocument();
    expect(screen.getByText(/XP:/)).toBeInTheDocument();
    junior.unmount();

    // The site nav carries both on every page; repeating them is only worth it for the band
    // that is here to play.
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'GCSE', yearGroupName: 'Year 11' }));
    renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');
    expect(screen.queryByText(/Streak:/)).toBeNull();
  });
});

describe('the deck list (#968)', () => {
  it('shows a shelf of decks with no filters above it', async () => {
    server.use(
      http.get(api('/api/flashcards/decks'), () =>
        HttpResponse.json({
          decks: [
            { ...DECK, id: 'started', title: 'Cell Structure', subject: 'Biology', cards: 10, known: 6, due: 2 },
            { ...DECK, id: 'fresh', title: 'Fractions', subject: 'Maths' },
          ],
        }),
      ),
    );
    const { container } = renderAt('/flashcards');

    const decks = await screen.findByRole('list', { name: 'Your decks' });
    expect(within(decks).getAllByRole('listitem')).toHaveLength(2);

    /*
     * The subject chips and the sort select moved off this shelf (#1051): it shows one row, and
     * narrowing a row of eight is not something anybody needs to do.
     *
     * Scoped to the shelf rather than the page, because the Explore section below it has its own
     * subject strip (#1052) and that one is meant to be there.
     */
    const explore = container.querySelector('[aria-labelledby="explore-heading"]') as HTMLElement;
    const subjectFilter = screen.queryByRole('group', { name: 'Filter by subject' });
    // There is exactly one, and it belongs to Explore — not to this shelf.
    expect(subjectFilter === null || explore?.contains(subjectFilter)).toBe(true);
    expect(screen.queryByLabelText('Sort decks')).toBeNull();
    expect(screen.getByRole('button', { name: /view all/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create flashcards/i })).toBeInTheDocument();
  });

  it('shows how much of each deck is known, as a percentage', async () => {
    server.use(
      http.get(api('/api/flashcards/decks'), () =>
        HttpResponse.json({
          decks: [{ ...DECK, id: 'started', title: 'Cell Structure', cards: 10, known: 6, due: 2 }],
        }),
      ),
    );
    renderAt('/flashcards');

    /*
     * `known / cards`, which is what the study screen records. The shelf used to show "2 ready
     * now" — a count of what is *waiting*, which goes up as a learner falls behind.
     */
    const decks = await screen.findByRole('list', { name: 'Your decks' });
    expect(within(decks).getByText('60%')).toBeInTheDocument();
  });
});

describe('what a deck looks like in the list (#973)', () => {
  it('gives two maths decks different pictures and different shades of the same blue', async () => {
    server.use(
      http.get(api('/api/flashcards/decks'), () =>
        HttpResponse.json({
          decks: [
            { ...DECK, id: 'a', title: '4. Ordering fractions', unit: 'Number', subject: 'Maths' },
            { ...DECK, id: 'b', title: 'Recognising 2D shapes', unit: 'Geometry', subject: 'Maths' },
          ],
        }),
      ),
    );
    const { container } = renderAt('/flashcards');
    await screen.findByText('4. Ordering fractions');

    const art = Array.from(container.querySelectorAll('[data-motif]'));
    const motifs = art.map((node) => node.getAttribute('data-motif'));
    // The complaint that started this: every maths deck led with the same calculator.
    expect(motifs).toContain('fractions');
    expect(motifs).toContain('shapes');
    // Still both maths-blue, but not the same blue twice.
    expect(new Set(art.map((node) => node.getAttribute('data-shade'))).size).toBeGreaterThan(1);
  });
});

describe('the study screen, to the mock-ups (#986)', () => {
  it('names the subject, the key stage and the years, and counts the cards', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 1', yearGroupName: 'Year 2' }));
    server.use(
      http.get(api('/api/flashcards/decks/deck1'), () =>
        HttpResponse.json({ deck: { ...DECK, subject: 'Maths', keyStage: 'KS 1' }, cards: CARDS }),
      ),
    );
    const { container } = renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');

    // "Maths Flashcards" and a badge reading KS1 over the years it covers — "KS1" alone means
    // nothing to a six-year-old or the parent beside them.
    expect(screen.getByText('Maths Flashcards')).toBeInTheDocument();
    expect(screen.getByText('KS1')).toBeInTheDocument();
    expect(screen.getByText('Years 1 – 2')).toBeInTheDocument();

    // One pip per card, and the count spelled out beside them.
    expect(screen.getByText('Card 1 of 2')).toBeInTheDocument();
    expect(container.querySelectorAll('[class*="pip"]').length).toBeGreaterThanOrEqual(2);

    // The whole screen takes the subject's colour, not just a badge.
    expect(container.querySelector('[data-tone="blue"]')).not.toBeNull();
  });

  it('leaves Read Aloud out where the browser has no voice (#986)', async () => {
    // jsdom has no `speechSynthesis`, which is also true of plenty of real school devices. A
    // button that silently does nothing is worse than no button.
    renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');
    expect(screen.queryByRole('button', { name: /read aloud/i })).toBeNull();
  });
});

describe('a deck with a generated cover (#994)', () => {
  it('shows the picture when there is one, and the drawn motif when there is not', async () => {
    server.use(
      http.get(api('/api/flashcards/decks'), () =>
        HttpResponse.json({
          decks: [
            { ...DECK, id: 'shot', title: 'Fractions', titleImage: '/uploads/covers/abc.png' },
            { ...DECK, id: 'drawn', title: 'Telling the time' },
          ],
        }),
      ),
    );
    const { container } = renderAt('/flashcards');
    await screen.findByText('Telling the time');

    const pictures = container.querySelectorAll('img[src*="/uploads/covers/abc.png"]');
    expect(pictures.length).toBeGreaterThan(0);
    // Decoration: the deck's own title says what it is.
    expect(pictures[0]).toHaveAttribute('alt', '');
    // The one without a cover still gets its topic drawn rather than a hole.
    expect(container.querySelector('[data-motif="time"]')).not.toBeNull();
  });
});

/*
 * The search box and the Year / Subject / Topic dropdowns are gone (#1043), and with them the
 * hub-curriculum fetching that filled them — it existed only for those three selects.
 *
 * What is left is the subject chip row, which filters the same list and is covered above.
 */
describe('the deck filters (#1043)', () => {
  it('has no search box and no curriculum dropdowns', async () => {
    server.use(
      http.get(api('/api/flashcards/decks'), () =>
        HttpResponse.json({
          decks: [
            { ...DECK, id: 'd1', title: 'Fractions', subject: 'Mathematics', unit: 'Number', yearGroup: 'Year 7' },
            { ...DECK, id: 'd2', title: 'Cell structure', subject: 'Biology', unit: 'Cells', yearGroup: 'Year 8' },
          ],
        }),
      ),
    );
    renderAt('/flashcards');
    await screen.findByRole('list', { name: 'Your decks' });

    expect(screen.queryByLabelText('Search decks')).toBeNull();
    expect(screen.queryByLabelText('Year group')).toBeNull();
    expect(screen.queryByLabelText('Subject')).toBeNull();
    expect(screen.queryByLabelText('Topic')).toBeNull();

    // Both decks are listed: with nothing to filter by, nothing is filtered out.
    expect(within(screen.getByRole('list', { name: 'Your decks' })).getAllByRole('listitem')).toHaveLength(2);
  });
});

/*
 * The answer side (#1037).
 *
 * Read Aloud and the two grade buttons used to sit in a row under the card. They are now on the
 * header's speaker and on the back of the card, and the answer side carries an explanation and a
 * picture beside it.
 */
describe('the answer side (#1037)', () => {
  beforeEach(() => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 2', yearGroupName: 'Year 4' }));
  });

  function deckWith(cards: unknown[]) {
    server.use(
      http.get(api('/api/flashcards/decks/deck1'), () => HttpResponse.json({ deck: DECK, cards })),
    );
  }

  it('shows the explanation the engine wrote, under the answer', async () => {
    deckWith([
      {
        id: 'c1',
        question: 'Half of 10?',
        answer: '5',
        detail: ['Halving splits a number into two equal parts.', '5 and 5 make 10.'],
        icon: '🍰',
        due: true,
        streak: 0,
        seen: false,
      },
    ]);
    const { container } = renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');

    await userEvent.click(screen.getByRole('button', { name: /show the answer/i }));

    /*
     * A list, not a paragraph (#1037). The first cut of this shipped as prose and read as a wall
     * of text on a card a seven-year-old had just turned over.
     */
    const points = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(points).toEqual([
      'Halving splits a number into two equal parts.',
      '5 and 5 make 10.',
    ]);

    // The picture is the card's own, chosen for this answer — not the subject's emblem, which is
    // the same calculator on every maths card.
    expect(screen.getByText('🍰')).toBeInTheDocument();
    /*
     * The picture is on the left and the words on the right, on every card (#1112).
     *
     * It used to alternate, which meant the answer landed somewhere different on each flip and
     * the eye had to find it again every time. `data-figure` is gone with it, so the back face
     * is found by its class — the suite maps CSS modules to identity.
     */
    const face = container.querySelector('.back') as HTMLElement;
    expect(face).not.toBeNull();
    expect(face.hasAttribute('data-figure')).toBe(false);
    // The figure comes before the words in the DOM as well as on screen.
    const parts = [...face.children].map((node) => node.className);
    expect(parts[0]).toContain('answerFigure');
    expect(parts[1]).toContain('answerBody');
  });

  it('keeps the card emoji ahead of the drawn question picture', async () => {
    deckWith([
      {
        id: 'c1',
        question: 'How many stars?',
        answer: '3',
        icon: '🔭',
        visual: { renderType: 'counting_objects', count: 3, object: 'star' },
        due: true,
        streak: 0,
        seen: false,
      },
    ]);
    const { container } = renderAt('/flashcards/deck1');
    await screen.findByText('How many stars?');
    await userEvent.click(screen.getByRole('button', { name: /show the answer/i }));

    /*
     * The drawing was made for the *question* — "how many stars?" — so repeating it beside the
     * answer says nothing the learner has not just looked at. The card's own emoji wins.
     */
    const back = container.querySelector('.back') as HTMLElement;
    expect(within(back).getByText('🔭')).toBeInTheDocument();
  });

  /*
   * The ~18,800 cards seeded before this field existed have no `detail`. The answer side has to
   * look finished for them, which is what `hint` is doing here — it was already written for a
   * learner who is stuck.
   */
  it('falls back to the hint on a card written before explanations existed', async () => {
    deckWith([
      { id: 'c1', question: 'Half of 10?', answer: '5', hint: 'Think of two equal piles.', due: true, streak: 0, seen: false },
    ]);
    const { container } = renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');

    await userEvent.click(screen.getByRole('button', { name: /show the answer/i }));

    /*
     * Queried inside the back face on purpose: a flip card keeps both faces in the DOM, so this
     * hint is present twice — once as the nudge on the front, once as the explanation here. The
     * learner never sees both at once, and an answer side with the context on it beats one with
     * a single word floating on white, which is what every card seeded before #1037 would show.
     */
    const back = container.querySelector('.back')!;
    expect(back).not.toBeNull();
    expect(within(back as HTMLElement).getByText('Think of two equal piles.')).toBeInTheDocument();
  });

  it('leaves the answer alone when there is neither', async () => {
    deckWith([{ id: 'c1', question: 'Half of 10?', answer: '5', due: true, streak: 0, seen: false }]);
    renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');

    await userEvent.click(screen.getByRole('button', { name: /show the answer/i }));
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  /*
   * The bug this nearly shipped with: a flip card keeps both faces in the DOM, so grade buttons
   * on the back sit inside the card whether or not it is turned over. If the card were still a
   * button they would be buttons inside a button.
   */
  it('never nests the grading inside a button', async () => {
    deckWith(CARDS);
    const { container } = renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');

    const grade = screen.getByRole('button', { name: /knew it/i });
    expect(grade.closest('button')).toBe(grade);
    expect(container.querySelector('button button')).toBeNull();
  });

  it('grades from the back of the card, and nothing sits under it', async () => {
    deckWith(CARDS);
    renderAt('/flashcards/deck1');
    await screen.findByText('Half of 10?');

    // Not gradeable until the answer has been seen — marking yourself against a face-down card
    // is how the schedule gets fooled.
    expect(screen.getByRole('button', { name: /knew it/i })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: /show the answer/i }));
    expect(screen.getByRole('button', { name: /knew it/i })).toBeEnabled();

    // Read Aloud is no longer a wide button under the card.
    expect(screen.queryByRole('button', { name: /^Read Aloud$/ })).toBeNull();
  });
});
/*
 * The deck card's subject colour (#1051).
 *
 * These are CSS-module class names, so they are hashed in the document. The first cut returned
 * the literal `'tone-blue'`, which matches nothing — every card got no `--tone` and the shelf
 * rendered grey with the gradient unresolved. Nothing failed; it just looked washed out.
 */
describe('the deck card wears its subject colour (#1051)', () => {
  it('puts a real, hashed tone class on the card', async () => {
    server.use(
      http.get(api('/api/flashcards/decks'), () =>
        HttpResponse.json({
          decks: [
            { ...DECK, id: 'm', title: 'Fractions', subject: 'Maths' },
            { ...DECK, id: 'b', title: 'Cells', subject: 'Biology' },
          ],
        }),
      ),
    );
    const { container } = renderAt('/flashcards');
    await screen.findByText('Fractions');

    const cards = [...container.querySelectorAll('[aria-label="Your decks"] button')];
    expect(cards).toHaveLength(2);

    /*
     * Vitest maps CSS modules to identity, so the hashing itself cannot be observed here — which
     * is exactly why the bug reached the browser. What can be checked is that the class comes
     * from the stylesheet object rather than being invented, and that two subjects differ.
     */
    for (const card of cards) {
      expect([...card.classList].length).toBeGreaterThan(1);
    }

    // By name, not by index: the shelf sorts ready-now first and then by title, so "Cells"
    // leads "Fractions" and the order is not the order they were stubbed in.
    const byTitle = (t: string) => cards.find((c) => c.textContent?.includes(t))!;
    const maths = [...byTitle('Fractions').classList].at(-1);
    const biology = [...byTitle('Cells').classList].at(-1);
    expect(maths).toBe(cardStyles['tone-blue']);
    expect(biology).toBe(cardStyles['tone-teal']);
    expect(maths).not.toBe(biology);
  });
});

/*
 * The finished screen's key stage (#1056).
 *
 * Everything sized per key stage on the study screen keys off `data-stage`, and the finished
 * screen was still reading the *profile* long after #1029 pointed the card screen at the deck.
 */
describe('the finished screen follows the deck, not the learner (#1056)', () => {
  it('sizes a KS3 result for KS3 even on a KS1 account', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 1', yearGroupName: 'Year 2' }));
    server.use(
      http.get(api('/api/flashcards/decks/deck1'), () =>
        HttpResponse.json({
          deck: { ...DECK, keyStage: 'KS3', yearGroup: 'Year 8' },
          cards: [{ id: 'c1', question: 'Half of 10?', answer: '5', due: true, streak: 0, seen: false }],
        }),
      ),
    );
    const { container } = renderAt('/flashcards/deck1');
    const user = userEvent.setup();
    await screen.findByText('Half of 10?');

    await user.click(screen.getByRole('button', { name: /show the answer/i }));
    await user.click(screen.getByRole('button', { name: /knew it/i }));

    // The result screen, not the card screen.
    await screen.findByRole('button', { name: /go again/i });

    /*
     * A Year 2 account finishing a KS3 deck used to get the KS1 box — the biggest type and the
     * tallest minimum — around a KS3 result.
     */
    const page = container.querySelector('[data-stage]') as HTMLElement;
    expect(page.dataset.stage).toBe('ks3');
  });

  /*
   * The finished screen is the same deck (#1058).
   *
   * `data-tone` was on the card screen and not on this one, so `--fc-theme` was never set here
   * and every themed colour fell back to the generic primary — a chemistry deck went pink for
   * twelve cards and then finished purple. Nothing failed; it just looked like another screen.
   */
  it('carries the deck subject colour onto the result', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 3', yearGroupName: 'Year 8' }));
    server.use(
      http.get(api('/api/flashcards/decks/deck1'), () =>
        HttpResponse.json({
          deck: { ...DECK, subject: 'Chemistry', keyStage: 'KS3', yearGroup: 'Year 8' },
          cards: [{ id: 'c1', question: 'Half of 10?', answer: '5', due: true, streak: 0, seen: false }],
        }),
      ),
    );
    const { container } = renderAt('/flashcards/deck1');
    const user = userEvent.setup();
    await screen.findByText('Half of 10?');

    const beforeTone = (container.querySelector('[data-tone]') as HTMLElement).dataset.tone;

    await user.click(screen.getByRole('button', { name: /show the answer/i }));
    await user.click(screen.getByRole('button', { name: /knew it/i }));
    await screen.findByRole('button', { name: /go again/i });

    const after = container.querySelector('[data-tone]') as HTMLElement;
    expect(after).not.toBeNull();
    expect(after.dataset.tone).toBe(beforeTone);

    // And it keeps the header, so there is a way back and the deck is still named. Two links:
    // the header's arrow and the main action under the score.
    expect(screen.getAllByRole('link', { name: /back to decks/i })).toHaveLength(2);
    expect(screen.getByText(/Chemistry Flashcards/)).toBeInTheDocument();
  });
});

/*
 * Three endings, one per band (#1091).
 *
 * The result screen was one design for every age — the thing the rest of this screen stopped
 * doing in #968. The band is the deck's, not the learner's, so a Year 2 account finishing a GCSE
 * deck gets the GCSE ending.
 */
describe('the finished screen speaks to the age it is for (#1091)', () => {
  async function finishA(deck: Record<string, unknown>) {
    server.use(
      http.get(api('/api/flashcards/decks/deck1'), () =>
        HttpResponse.json({
          deck: { ...DECK, ...deck },
          cards: [{ id: 'c1', question: 'Half of 10?', answer: '5', due: true, streak: 0, seen: false }],
        }),
      ),
    );
    const view = renderAt('/flashcards/deck1');
    const user = userEvent.setup();
    await screen.findByText('Half of 10?');
    await user.click(screen.getByRole('button', { name: /show the answer/i }));
    await user.click(screen.getByRole('button', { name: /knew it/i }));
    await screen.findByRole('button', { name: /go again/i });
    return view;
  }

  it('cheers a KS1 learner, and reports to an exam year', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 1', yearGroupName: 'Year 2' }));
    const first = await finishA({ keyStage: 'KS1', yearGroup: 'Year 2', unit: 'UNIT 12: Time' });
    expect(screen.getByText('You did it!')).toBeInTheDocument();
    // The unit these cards covered, not the deck's title.
    expect(screen.getByText('UNIT 12: Time')).toBeInTheDocument();
    first.unmount();

    /*
     * Still a KS1 *account*, but a GCSE deck — the ending follows the deck, like every other
     * per-stage thing on this screen since #1056.
     */
    await finishA({ keyStage: 'GCSE', yearGroup: 'Year 11', unit: 'UNIT 3: Bonding' });
    expect(screen.getByText('Revision complete')).toBeInTheDocument();
    expect(screen.queryByText('You did it!')).toBeNull();
  });

  /*
   * The mark is an emoji, one per key stage (#1102), and it follows the **deck**.
   *
   * That last part is the bug this screen keeps growing back: `band` and `early` are computed
   * from the learner's profile at mount, so a KS1 account finishing a GCSE deck got a star. It
   * has been fixed once for the words and once for the colour; the mark is the third face of it.
   */
  it('marks the ending with the deck key stage emoji, not the account one', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 1', yearGroupName: 'Year 2' }));

    const first = await finishA({ keyStage: 'KS1', yearGroup: 'Year 2' });
    expect(screen.getByText('\u{1f31f}')).toBeInTheDocument();
    first.unmount();

    // Same KS1 account, a GCSE deck: the tick, not the star.
    await finishA({ keyStage: 'GCSE', yearGroup: 'Year 11' });
    expect(screen.getByText('✅')).toBeInTheDocument();
    expect(screen.queryByText('\u{1f31f}')).toBeNull();
  });

  it('marks a clean sweep only when every card was right', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 2', yearGroupName: 'Year 4' }));
    await finishA({ keyStage: 'KS2', yearGroup: 'Year 4' });

    /*
     * One card, answered right, so this is a clean sweep. A badge shown whatever the score
     * congratulates a learner for nothing and stops meaning anything by the second deck.
     */
    expect(screen.getByText('Full marks — clean sweep')).toBeInTheDocument();
  });

  it('says how many were right, rather than a generic well done', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 2', yearGroupName: 'Year 4' }));
    await finishA({ keyStage: 'KS2', yearGroup: 'Year 4' });

    expect(screen.getByText('Great work!')).toBeInTheDocument();
    expect(screen.getByText('All 1 card correct')).toBeInTheDocument();
    expect(screen.queryByText(/Nice work\. The ones you missed/)).toBeNull();
  });
});
