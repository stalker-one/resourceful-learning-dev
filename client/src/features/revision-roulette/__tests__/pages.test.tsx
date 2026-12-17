/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { revisionRouletteFeature } from '../index';
import { resetRouletteMocks } from '../mock/handlers';
import RouletteBuildPage from '../pages/RouletteBuildPage';
import RouletteSpinPage from '../pages/RouletteSpinPage';
import { DRAFT_KEY, EMPTY_DRAFT, type WheelSegment } from '../types';

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

function mockMotion(reduced: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: reduced && query.includes('prefers-reduced-motion: reduce'),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

beforeEach(() => {
  sessionStorage.clear();
  resetRouletteMocks();
  mockMotion(true);
});

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/roulette" element={<RouletteBuildPage />} />
        <Route path="/roulette/build" element={<RouletteBuildPage />} />
        <Route path="/roulette/spin" element={<RouletteSpinPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const MATHS: WheelSegment = {
  unitId: 160,
  unitName: 'Number',
  subjectId: 12,
  subjectName: 'Mathematics',
};

function seedWheel(segments: WheelSegment[] = [MATHS], minutes: 5 | 10 | 20 = 10) {
  sessionStorage.setItem(
    DRAFT_KEY,
    JSON.stringify({
      ...EMPTY_DRAFT,
      segments,
      subjectIds: [...new Set(segments.map((segment) => segment.subjectId))],
      minutes,
      keyStage: 'KS3',
      yearGroup: 'Year 7',
    }),
  );
}

describe('Revision Roulette routes', () => {
  it('registers the overview, the builder and the spin stage', () => {
    expect(revisionRouletteFeature.key).toBe('revision-roulette');
    expect(revisionRouletteFeature.routes.map((route) => route.path)).toEqual([
      '/roulette',
      '/roulette/build',
      '/roulette/spin',
    ]);
  });
});

/** A subject card in the shared picker's grid, which replaced this tool's own tabs (#327). */
async function subjectCard(name: string | RegExp) {
  // The subjects arrive from the curriculum, so wait for the group before looking inside it.
  const group = await screen.findByRole('group', { name: 'Subject' });
  return within(group).findByRole('button', { name });
}

describe('The front page', () => {
  it('is the wheel being built, not a page about the wheel', async () => {
    // #320: the front page used to say what the tool was, offer two cards and stop, leaving most
    // of a screen empty above the footer. It is now the tool itself.
    renderApp('/roulette');
    expect(await screen.findByRole('heading', { level: 1, name: /Revision Roulette/ })).toBeVisible();
    expect(screen.getByText(/Spin the wheel and let us pick a topic for you/)).toBeVisible();
    expect(screen.getByRole('link', { name: /Back to Tools & Games/ })).toBeVisible();
    // The reasons to spin survived the page they used to live on, as pastel cards (#536).
    expect(screen.getByText('Turn revision into a game')).toBeVisible();
    expect(screen.getByText('Make practice fun and engaging')).toBeVisible();
    expect(screen.getByText('Discover topics you forget')).toBeVisible();
    expect(screen.getByText('Fill knowledge gaps')).toBeVisible();
    expect(screen.getByText('Links directly to Skill Quest')).toBeVisible();
    expect(screen.getByText('Jump straight into learning')).toBeVisible();
    expect(screen.getByText('Perfect for quick revision')).toBeVisible();
    expect(screen.getByText('Short, focused practice')).toBeVisible();
    // And the choosing happens right here rather than one click away.
    expect(await subjectCard(/^Biology/)).toBeVisible();
    expect(screen.getByText('Surprise me')).toBeVisible();
  });

  it('builds a wheel from the learner year and spins it when they ask to be surprised', async () => {
    const user = userEvent.setup();
    renderApp('/roulette');
    await user.click(await screen.findByText('Surprise me'));

    // The wheel it built is the learner's own curriculum, and the spin page opened with it.
    expect(await screen.findByText(/Spinning|Landed on/)).toBeVisible();
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '{}') as { segments: WheelSegment[] };
    expect(draft.segments.length).toBeGreaterThanOrEqual(1);
    expect(draft.segments.every((segment) => segment.unitId > 0)).toBe(true);
  });
});

describe('Build your wheel to the dashboard design (#289)', () => {
  it('lets the learner say how long they have, which nothing ever asked', async () => {
    const user = userEvent.setup();
    renderApp('/roulette/build');

    // The draft has carried `minutes` all along and no control set it, so every wheel spun a
    // ten-minute task and the engine's five and twenty minute tasks were unreachable.
    const ten = await screen.findByRole('radio', { name: /10 minutes/ });
    expect(ten).toHaveAttribute('aria-checked', 'true');

    await user.click(screen.getByRole('radio', { name: /20 minutes/ }));
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '{}') as { minutes: number };
    expect(draft.minutes).toBe(20);
  });

  it('gives each choice and each subject its own colour', async () => {
    renderApp('/roulette/build');
    await subjectCard('Mathematics');
    const tones = Array.from(document.querySelectorAll('[data-tone]')).map((node) =>
      node.getAttribute('data-tone'),
    );
    // The spin-length tiles, and a subject card that knows Maths is the blue one.
    expect(tones).toEqual(expect.arrayContaining(['teal', 'blue', 'violet']));
  });
});

describe('Build your wheel', () => {
  it('adds the learner topics to the wheel and keeps the count', async () => {
    const user = userEvent.setup();
    renderApp('/roulette/build');

    // Subjects are the kit's cards (#327); the topics under them come from the curriculum, not
    // a list in the app.
    const maths = await subjectCard('Mathematics');
    expect(maths).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: /Number/ }));
    await user.click(screen.getByRole('button', { name: /Geometry/ }));
    expect(screen.getByText('(2/5)')).toBeVisible();

    // Spinning needs three segments, and the button says so by staying disabled.
    expect(screen.getByRole('button', { name: /Spin the wheel/ })).toBeDisabled();

    await user.click(await subjectCard('Biology'));
    await user.click(await screen.findByRole('button', { name: /Cells/ }));
    expect(screen.getByText('(3/5)')).toBeVisible();
    expect(screen.getByRole('button', { name: /Spin the wheel/ })).toBeEnabled();

    // The chosen topics are on the wheel, across both subjects.
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '{}') as {
      segments: WheelSegment[];
      subjectIds: number[];
    };
    expect(draft.segments.map((segment) => segment.unitName)).toEqual(['Number', 'Geometry', 'Cells']);
    expect(draft.subjectIds).toEqual([12, 5]);
  });

  it('removes one topic and clears them all', async () => {
    const user = userEvent.setup();
    seedWheel([MATHS, { ...MATHS, unitId: 161, unitName: 'Algebra' }]);
    renderApp('/roulette/build');

    const selected = await screen.findByText('(2/5)');
    expect(selected).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Remove Algebra' }));
    expect(screen.getByText('(1/5)')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.getByText('(0/5)')).toBeVisible();
    expect(screen.getByText(/Nothing on the wheel yet/)).toBeVisible();
  });
});

describe('Spin and result', () => {
  it('names the tool and offers the way back, like every other page in it', async () => {
    // #304: the spin screen opened straight onto the wheel with no heading anywhere, so a
    // learner arriving from a link had nothing telling them what they were looking at.
    seedWheel([MATHS, { ...MATHS, unitId: 161, unitName: 'Algebra' }, { ...MATHS, unitId: 162, unitName: 'Geometry' }]);
    renderApp('/roulette/spin');

    expect(await screen.findByRole('heading', { level: 1, name: 'Revision Roulette' })).toBeVisible();
    expect(screen.getByText(/Spin the wheel and let us pick a topic for you/)).toBeVisible();
    expect(screen.getByRole('link', { name: /Back to Tools & Games/ })).toHaveAttribute('href', '/tools');
    expect(screen.getByRole('button', { name: /Customise wheel/ })).toBeVisible();
  });

  it('spins the wheel the learner built and shows the pick', async () => {
    seedWheel([MATHS, { ...MATHS, unitId: 161, unitName: 'Algebra' }, { ...MATHS, unitId: 162, unitName: 'Geometry' }]);
    renderApp('/roulette/spin');

    expect(await screen.findByRole('heading', { name: 'Your revision pick is…' })).toBeVisible();
    expect(screen.getByRole('heading', { name: '2. Adding and subtracting fractions' })).toBeVisible();
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent(
      'Landed on 2. Adding and subtracting fractions, Mathematics.',
    );
    // The segments are the learner's topics, not their subjects.
    expect(screen.getByRole('img', { name: /Revision wheel: Number, Algebra, Geometry/ })).toBeVisible();
    expect(screen.getByTestId('wheel-hub')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Spin the Wheel' })).toBeEnabled();
    expect(screen.getByRole('link', { name: /Start/ }))
      .toHaveAttribute('href', expect.stringContaining('/test-me?'));
    expect(screen.getByText('Recommended time')).toBeVisible();
    expect(screen.getByRole('link', { name: /Edit wheel/ })).toHaveAttribute('href', '/roulette/build');
  });

  it('sends the chosen topics to the server so the wheel decides the pool', async () => {
    const asked: Array<{ unitIds?: number[] }> = [];
    server.use(
      http.post(api('/api/roulette/spin'), async ({ request }) => {
        asked.push((await request.json()) as { unitIds?: number[] });
        return HttpResponse.json(
          {
            id: 'spin_1',
            status: 'spun',
            minutes: 10,
            subjectId: 12,
            subjectName: 'Mathematics',
            unitId: 161,
            unitName: 'Algebra',
            topicId: 701,
            topic: 'Solving equations',
            task: {
              kind: '5 questions',
              minutes: 10,
              activity: { type: 'test-me', ref: '1', url: '/test-me?topicId=1' },
              blurb: 'Five questions.',
            },
            didYouKnow: 'A fact.',
            reason: 'You have not practised this one yet.',
          },
          { status: 201 },
        );
      }),
    );

    seedWheel([MATHS, { ...MATHS, unitId: 161, unitName: 'Algebra' }]);
    renderApp('/roulette/spin');
    await screen.findByRole('heading', { name: 'Solving equations' });
    expect(asked[0]?.unitIds).toEqual([160, 161]);
  });

  it('credits the time when the learner says they did it', async () => {
    const user = userEvent.setup();
    seedWheel();
    renderApp('/roulette/spin');
    await user.click(await screen.findByRole('button', { name: 'I did it' }));
    expect(await screen.findByText('Done · +10 XP')).toBeVisible();
  });

  it('spins again without repeating the topic it just showed', async () => {
    const user = userEvent.setup();
    const asked: Array<number[]> = [];
    server.use(
      http.post(api('/api/roulette/spin'), async ({ request }) => {
        const body = (await request.json()) as { excludeTopicIds?: number[] };
        asked.push(body.excludeTopicIds ?? []);
        return HttpResponse.json(
          {
            id: `spin_${asked.length}`,
            status: 'spun',
            minutes: 10,
            subjectId: 12,
            subjectName: 'Mathematics',
            unitId: 160,
            unitName: 'Number',
            topicId: 700 + asked.length,
            topic: `Topic ${asked.length}`,
            task: {
              kind: '5 questions',
              minutes: 10,
              activity: { type: 'test-me', ref: '1', url: '/test-me?topicId=1' },
              blurb: 'Five questions.',
            },
            didYouKnow: 'A fact.',
            reason: 'You have not practised this one yet.',
          },
          { status: 201 },
        );
      }),
    );

    seedWheel();
    renderApp('/roulette/spin');
    await screen.findByRole('heading', { name: 'Topic 1' });
    await user.click(screen.getByRole('button', { name: /Spin again/ }));
    await screen.findByRole('heading', { name: 'Topic 2' });

    expect(asked[0]).toEqual([]);
    expect(asked[1]).toEqual([701]);
  });

  it('waits for the wheel to stop when motion is allowed, and never traps the learner', async () => {
    mockMotion(false);
    seedWheel();
    renderApp('/roulette/spin');
    // The state, not the sentence: the control's wording is the design's business (#270 / #530),
    // what this test is about is that the learner is told it is spinning and is not left stuck.
    expect(screen.getByRole('button', { name: /Spinning/ })).toBeDisabled();
    fireEvent.transitionEnd(screen.getByRole('img', { name: /Revision wheel/ }), {
      propertyName: 'transform',
    });
    expect(await screen.findByRole('heading', { name: 'Your revision pick is…' })).toBeVisible();
  });

  it('shows what today added up to once a spin has landed', async () => {
    server.use(
      http.get(api('/api/roulette/history'), () => HttpResponse.json({
        items: [
          {
            id: 'spin_a',
            status: 'completed',
            minutes: 10,
            subjectId: 12,
            subjectName: 'Mathematics',
            unitId: 160,
            unitName: 'Number',
            topicId: 700,
            topic: 'Place value',
            task: {
              kind: '5 questions',
              minutes: 10,
              activity: { type: 'test-me', ref: '1', url: '/test-me?topicId=1' },
              blurb: 'Five questions.',
            },
            didYouKnow: 'A fact.',
            reason: 'Fresh.',
            createdAt: new Date().toISOString(),
          },
        ],
      })),
    );

    seedWheel();
    renderApp('/roulette/spin');
    expect(await screen.findByRole('heading', { name: 'Keep going!' })).toBeVisible();
    expect(await screen.findByText('Recent picks')).toBeVisible();
    expect(screen.getByText('Place value')).toBeVisible();
    expect(screen.getByText('Spins today')).toBeVisible();
  });

  it('explains a spin that found nothing rather than showing an empty wheel', async () => {
    server.use(
      http.post(api('/api/roulette/spin'), () => HttpResponse.json(
        { code: 'ROULETTE_NO_TOPICS', message: 'No topics are available for those subjects yet' },
        { status: 422 },
      )),
    );
    seedWheel();
    renderApp('/roulette/spin');
    expect(await screen.findByText('Nothing to spin for yet')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Edit wheel' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
  });
});

describe('the world the wheel turns in (#982)', () => {
  it('draws the scene behind the build screen, keyed to the learner', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 2', yearGroupName: 'Year 4' }));
    const { container } = render(
      <MemoryRouter initialEntries={['/roulette']}>
        <Routes>
          <Route path="/roulette" element={<RouletteBuildPage />} />
        </Routes>
      </MemoryRouter>,
    );
    // Decoration: found by its data, not by anything a reader hears.
    await screen.findByText(/How long have you got\?/i);
    const drawn = container.querySelector('[data-level]')!;
    expect(drawn).toHaveAttribute('aria-hidden', 'true');
    expect(drawn.getAttribute('data-level')).toBe('junior');
    localStorage.clear();
  });
});
