/** @vitest-environment jsdom */
/**
 * Choosing what to make cards about (#129, #937, #971, #1008, #1020).
 *
 * The screen this replaced asked the learner to type the cards themselves. What matters now is
 * that the tool behaves like every other one here — a topic goes in, a deck comes back — and
 * that it asks for as little as possible on the way: it is one screen, and the topic is optional.
 *
 * The curriculum is the **Resource Hub's**, driven through the hub's `/api/curriculum/*` mock,
 * level by level, exactly as a learner would.
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { ToastProvider } from '../../../ui';
import MakeCardsPage from '../pages/MakeCardsPage';

let sent: Record<string, unknown>[] = [];
let asked: string[] = [];

const track = ({ request }: { request: Request }) => {
  asked.push(new URL(request.url).pathname);
};

function renderPage() {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/flashcards/new']}>
        <Routes>
          <Route path="/flashcards/new" element={<MakeCardsPage />} />
          <Route path="/flashcards/:deckId" element={<div>Studying this deck</div>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

/** Choose from a dropdown once its options have arrived from the mirror. */
async function select(label: string | RegExp, name: string) {
  const field = await screen.findByLabelText(label);
  const option = await within(field).findByRole('option', { name });
  await userEvent.selectOptions(field, option.getAttribute('value')!);
}

/** The subject tiles are buttons, not a dropdown — they carry the subject's own icon. */
async function pickSubject(name: string) {
  const group = await screen.findByRole('group', { name: 'Subject' });
  await userEvent.click(await within(group).findByRole('button', { name: new RegExp(name) }));
}

/** Walk the picker the way a learner does: two dropdowns, a tile, then two more dropdowns. */
async function pickQuadratics() {
  await select('Key stage', 'GCSE');
  await select('Year', 'Year 10');
  await pickSubject('Mathematics');
  await select('Unit', 'Algebra');
  await select(/^Topic/, 'Quadratic equations');
}

/** Everything but the topic — the whole-unit case (#1020). */
async function pickTheWholeUnit() {
  await select('Key stage', 'GCSE');
  await select('Year', 'Year 10');
  await pickSubject('Mathematics');
  await select('Unit', 'Algebra');
}

/** The form card, so an assertion cannot be satisfied by the rail's copy of the same words. */
function formCard() {
  return screen.getByRole('heading', { level: 2, name: 'Create flashcards' })
    .closest('div')!.parentElement!;
}

const make = () => screen.findByRole('button', { name: /make my cards/i });

beforeEach(() => {
  sent = [];
  asked = [];
  localStorage.clear();
  server.events.on('request:start', track);
  server.use(
    http.post(api('/api/flashcards/decks/generate'), async ({ request }) => {
      sent.push((await request.json()) as Record<string, unknown>);
      return HttpResponse.json({ deck: { id: 'deck9', title: 'Quadratic equations', cards: 12 } });
    }),
  );
});

afterEach(() => {
  server.events.removeListener('request:start', track);
});

describe('the make-cards screen', () => {
  it('is one screen, with no stepper over it', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { level: 2, name: 'Create flashcards' })).toBeVisible();
    // A progress indicator over a single step is a bar with one state (#1020).
    expect(screen.queryByRole('list', { name: 'Flashcard builder progress' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /next step/i })).not.toBeInTheDocument();
    // Both halves of the form are on it at once.
    expect(await make()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Standard set/ })).toBeInTheDocument();
  });

  it('opens with none of the shortcuts that did nothing', async () => {
    renderPage();

    await screen.findByRole('region', { name: 'Curriculum picker' });
    expect(screen.queryByRole('switch', { name: 'Use my weak areas' })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/search subjects, units or topics/i)).not.toBeInTheDocument();
    // And no "Recently used" row, which was not wanted (#1020).
    expect(screen.queryByText(/recently used/i)).not.toBeInTheDocument();
  });

  it('asks for unit and topic as dropdowns, not grids of boxes', async () => {
    renderPage();
    await select('Key stage', 'GCSE');
    await select('Year', 'Year 10');
    await pickSubject('Mathematics');

    // Fourteen unit cards and six topic cards was most of a screen to answer two questions.
    expect(await screen.findByLabelText('Unit')).toHaveProperty('tagName', 'SELECT');
    expect(screen.getByLabelText(/^Topic/)).toHaveProperty('tagName', 'SELECT');
    expect(screen.queryByRole('group', { name: 'Unit' })).not.toBeInTheDocument();
  });

  it('says the topic is optional, and what happens without one', async () => {
    renderPage();
    await pickTheWholeUnit();

    const card = formCard();
    /*
     * The word "optional" on the label is the whole message now (#1055). The sentence under the
     * field — "Cards will cover the whole unit." — explained the mechanism rather than telling
     * anybody what to do, and the rail already says "Topic: The whole unit" when none is picked.
     */
    expect(within(card).getByText('optional')).toBeInTheDocument();
    expect(within(card).queryByText(/cards will cover the whole unit/i)).toBeNull();
    expect(within(card).queryByText(/leave this to cover the whole unit/i)).toBeNull();

    // The three panels, in the order they are answered (#1055).
    expect(within(card).getByText(/key stage & year/i)).toBeInTheDocument();
    expect(within(card).getByText(/^subject$/i)).toBeInTheDocument();
    expect(within(card).getByText(/unit & topic/i)).toBeInTheDocument();
  });

  it('will not run without a unit, and says so rather than sitting dead', async () => {
    renderPage();

    await userEvent.click(await make());

    const refusal = await screen.findByRole('alert');
    expect(refusal).toHaveTextContent(/choose a unit to carry on/i);
    // Against the control it is about, not in a card at the foot of the page (#981).
    expect(screen.getByRole('region', { name: 'Curriculum picker' })).toContainElement(refusal);
    expect(sent).toHaveLength(0);
  });

  it('picks from the Resource Hub curriculum, not the Content Manager', async () => {
    renderPage();
    await select('Key stage', 'GCSE');

    await waitFor(() => expect(asked).toContain('/api/curriculum/years'));
    expect(asked.some((path) => path.startsWith('/api/flashcards/curriculum'))).toBe(false);
  });

  it('suggests a size for the learner, without taking the choice away', async () => {
    renderPage();
    await pickQuadratics();

    const card = formCard();
    expect(within(card).getByText(/Suggested for Year 10/)).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /Standard set/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(card).getByRole('button', { name: /Deep dive/ })).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('what it sends', () => {
  it('posts the topic, the unit and where they were picked', async () => {
    renderPage();
    await pickQuadratics();
    await userEvent.click(await make());

    await waitFor(() => expect(sent).toHaveLength(1));
    // Ids, not names: the server looks the names up in the mirror and checks they are taught
    // there. Kind and difficulty still ride along at their defaults (#1008).
    expect(sent[0]).toMatchObject({
      topicId: 431,
      keyStage: 'KS4',
      yearGroup: 'Year 10',
      count: 12,
      difficulty: 'mixed',
      style: 'mixed',
    });
    expect(await screen.findByText('Studying this deck')).toBeInTheDocument();
  });

  it('posts the unit alone when no topic was chosen (#1020)', async () => {
    renderPage();
    await pickTheWholeUnit();
    await userEvent.click(await make());

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).not.toHaveProperty('topicId');
    expect(sent[0]).toHaveProperty('unitId');
    expect(await screen.findByText('Studying this deck')).toBeInTheDocument();
  });

  it('sends the size the learner picked', async () => {
    renderPage();
    await pickQuadratics();
    await userEvent.click(await screen.findByRole('button', { name: /Deep dive/ }));
    await userEvent.click(await make());

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ count: 20, style: 'mixed', difficulty: 'mixed' });
  });
});

describe('when the engine cannot write them', () => {
  it('says so, and leaves the learner where they were', async () => {
    server.use(
      http.post(api('/api/flashcards/decks/generate'), () =>
        HttpResponse.json(
          { message: 'We could not write those cards just now. Please try again.' },
          { status: 503 },
        ),
      ),
    );
    renderPage();
    await pickQuadratics();
    await userEvent.click(await make());

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not write those cards/i);
    // The choices are intact, so trying again is one click.
    expect(screen.queryByText('Studying this deck')).not.toBeInTheDocument();
    expect(await make()).toBeEnabled();
  });
});

/*
 * The generating screen (#1092).
 *
 * A cold topic takes a while — cards, then a cover — and the screen is the only thing telling a
 * learner the work is happening. If it names nothing, the page gets abandoned and the work is
 * thrown away.
 */
describe('while the deck is being written (#1092)', () => {
  it('names the deck and shows the four steps', async () => {
    // Hold the request open so the generating screen stays up to be looked at.
    let release: (() => void) | undefined;
    server.use(
      http.post(api('/api/flashcards/decks/generate'), async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return HttpResponse.json({ deck: { id: 'deck9', title: 'Quadratic equations', cards: 12 } });
      }),
    );

    renderPage();
    await pickTheWholeUnit();
    await userEvent.click(await make());

    expect(await screen.findByRole('heading', { name: /your flashcards/i })).toBeInTheDocument();

    /*
     * The key stage and the subject, not the topic: a whole-unit deck has no topic, and the old
     * copy fell back to "A deck for your topic", which names nothing at all.
     */
    expect(screen.getByText(/deck is taking shape/i)).toHaveTextContent(/KS\d|GCSE/);

    const steps = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(steps).toEqual(
      expect.arrayContaining(['Plan the deck', 'Write the cards', 'Add pictures', 'Check the cards']),
    );
    // Five steps became four: "Almost there" named no work and implied a closeness we cannot know.
    expect(screen.queryByText('Almost there')).toBeNull();

    release?.();
  });
});
