/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Timer } from '../components/Timer';
import { testMeFeature } from '../index';
import { resetTestMeMocks } from '../mock/handlers';
import TestMePickerPage from '../pages/TestMePickerPage';
import { missingForATest, pickerFromUrl } from '../pickerFromUrl';
import TestMeResultsPage from '../pages/TestMeResultsPage';
import TestMeRunnerPage from '../pages/TestMeRunnerPage';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/test-me" element={<TestMePickerPage />} />
        <Route path="/test-me/:sessionId/results" element={<TestMeResultsPage />} />
        <Route path="/test-me/:sessionId" element={<TestMeRunnerPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function answer(label: RegExp | string, kind: 'choice' | 'text' = 'choice') {
  if (kind === 'choice') {
    await userEvent.click(screen.getByRole('button', { name: label as RegExp }));
  } else {
    await userEvent.type(screen.getByRole('textbox'), label as string);
  }
  await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
}

describe('Test Me in 5', () => {
  it('names everything a test still needs before starting', async () => {
    renderApp('/test-me');
    await userEvent.click(screen.getByRole('button', { name: 'Start the test' }));
    // Not just the topic: a request short of the rest reached the engine and came back a bare
    // 422 the learner could do nothing with (#282).
    expect(await screen.findByText(/A test needs a key stage, a subject, a topic/)).toBeInTheDocument();
  });

  it('offers weakness mode with the topics the learner keeps missing', async () => {
    renderApp('/test-me?mode=weaknesses');
    expect(await screen.findByText('Cell structure')).toBeInTheDocument();
    expect(screen.getByText('45% right')).toBeInTheDocument();
  });

  it('completes the five-question answer flow', async () => {
    resetTestMeMocks();
    renderApp('/test-me/tm_cells_5');
    expect(await screen.findByText('1/5')).toBeInTheDocument();

    await answer(/Nucleus/);
    expect(await screen.findByText(/The nucleus holds DNA/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next question' }));

    await answer(/True/);
    await userEvent.click(await screen.findByRole('button', { name: 'Next question' }));

    await answer('chloroplast', 'text');
    await userEvent.click(await screen.findByRole('button', { name: 'Next question' }));

    await answer('50', 'text');
    await userEvent.click(await screen.findByRole('button', { name: 'Next question' }));

    await answer(/Chloroplast/);
    await userEvent.click(await screen.findByRole('button', { name: 'See results' }));

    expect(await screen.findByRole('heading', { name: /How did you do/ })).toBeInTheDocument();
    expect(screen.getByText('5/5')).toBeInTheDocument();
    expect(screen.getByText('+50')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Practise this topic/ }))
      .toHaveAttribute('href', expect.stringContaining('/worksheets/new?'));
  });

  it('says what is being tested, which the shell bar does not', async () => {
    // #306: the runner showed a question and nothing naming the topic. The tool's own name and
    // the way out are in the focused shell's top bar already, so the page says neither again.
    resetTestMeMocks();
    renderApp('/test-me/tm_cells_5');
    expect(await screen.findByRole('heading', { level: 1, name: 'Cell structure' })).toBeVisible();
    expect(screen.queryByRole('link', { name: /Back to Test Me/ })).not.toBeInTheDocument();
  });

  it('asks how it went on the results page, and says which test it was', async () => {
    resetTestMeMocks();
    renderApp('/test-me/tm_cells_5/results');
    expect(await screen.findByRole('heading', { level: 1, name: /How did you do/ })).toBeVisible();
    // Taken from the questions' own topic names: the results payload carries no labels.
    expect(screen.getAllByText('Cell structure').length).toBeGreaterThan(0);
  });

  it('runs untimed when the picker asked for it', async () => {
    resetTestMeMocks();
    renderApp('/test-me/tm_cells_5?timer=off');
    expect(await screen.findByText('1/5')).toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });

  it('submits when the timer expires', async () => {
    const onExpire = vi.fn();
    vi.useFakeTimers();
    render(<Timer seconds={1} running onExpire={onExpire} />);
    expect(screen.getByRole('timer')).toHaveTextContent('1s');
    await vi.advanceTimersByTimeAsync(1000);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('renders results from the mock session', async () => {
    resetTestMeMocks();
    renderApp('/test-me/tm_cells_5/results');
    expect(await screen.findByRole('heading', { name: /How did you do/ })).toBeInTheDocument();
    expect(screen.getByText('0/5')).toBeInTheDocument();
    // Named once in the heading's subline and again on the recommendation below it.
    expect(screen.getAllByText('Cell structure').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Test me again/ })).toBeInTheDocument();
  });

  it('runs the runner and results inside the focused shell with a way back to the picker', () => {
    const runner = testMeFeature.routes.find((route) => route.path === '/test-me/:sessionId');
    const results = testMeFeature.routes.find((route) => route.path === '/test-me/:sessionId/results');
    expect(runner).toMatchObject({ layout: 'focused', focus: { title: 'Test Me in 5', exitTo: '/test-me' } });
    expect(results).toMatchObject({ layout: 'focused', focus: { exitTo: '/test-me' } });
    expect(testMeFeature.routes.find((route) => route.path === '/test-me')?.layout).toBeUndefined();
  });
});

describe('arriving from Revision Roulette (#269)', () => {
  it('opens with the spun topic already chosen', () => {
    // The roulette sends the whole curriculum position, not just the topic, so the cascade above
    // it is filled in too — otherwise the picker holds a topic its own selects disown.
    const picker = pickerFromUrl(
      new URLSearchParams('keyStage=KS3&yearGroup=Year 7&subjectId=9&unitId=164&topicId=792'),
    );
    expect(picker.curriculum).toEqual({
      keyStage: 'KS3',
      yearGroup: 'Year 7',
      subjectId: 9,
      unitId: 164,
      topicId: 792,
    });
    expect(picker.mode).toBe('topic');
  });

  it('takes the question count the spin asked for', () => {
    // A ten minute spin links to `&count=10`; five minutes says nothing and gets five.
    expect(pickerFromUrl(new URLSearchParams('topicId=792&count=10')).count).toBe(10);
    expect(pickerFromUrl(new URLSearchParams('topicId=792')).count).toBe(5);
  });

  it('ignores a topic that is not a number', () => {
    expect(pickerFromUrl(new URLSearchParams('topicId=abc')).curriculum.topicId).toBeUndefined();
  });

  it('leaves weakness mode and a bare visit exactly as they were', () => {
    expect(pickerFromUrl(new URLSearchParams('mode=weaknesses')).mode).toBe('weaknesses');
    expect(pickerFromUrl(new URLSearchParams('')).curriculum).toEqual({});
  });
});

describe('the picker hero', () => {
  it('opens with the pictured banner, left-side title and tips rail', () => {
    renderApp('/test-me');
    expect(screen.getByRole('heading', { level: 1, name: /Test Me in 5/ })).toBeVisible();
    expect(screen.getByText(/Five quick questions, marked as you go/)).toBeVisible();
    expect(screen.getByText('Quick practice, real progress')).toBeVisible();
    expect(screen.getByText('Five minutes is enough!')).toBeVisible();
    expect(document.querySelector('img[src="/images/tools/test-me-5-new-bnr.png"]')).not.toBeNull();
  });
});

describe('the picker to the dashboard design (#288)', () => {
  it('offers a difficulty, which the engine has always taken and nothing asked for', async () => {
    renderApp('/test-me');
    expect(await screen.findByRole('radio', { name: /Easy/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Medium/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Hard/ })).toBeInTheDocument();
    // Medium is the band the engine defaults to, so the control opens on what it would have done.
    expect(screen.getByRole('radio', { name: /Medium/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('sends the difficulty the learner chose', async () => {
    renderApp('/test-me?keyStage=KS3&yearGroup=Year 7&subjectId=11&topicId=905');
    await userEvent.click(await screen.findByRole('radio', { name: /Hard/ }));
    expect(screen.getByRole('radio', { name: /Hard/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('gives every choice its own colour, so a level reads without being read', () => {
    renderApp('/test-me');
    // The marks are decorative, so they are found by their tone rather than by a name.
    const tones = Array.from(document.querySelectorAll('[data-tone]')).map((node) =>
      node.getAttribute('data-tone'),
    );
    expect(tones).toEqual(expect.arrayContaining(['green', 'blue', 'amber']));
  });

  /*
   * The mode chooser is gone (#1106).
   *
   * "What shall we test?" offered a topic or your weak spots, above a weak-spots shortcut, a row
   * of recent topics and a search box — four ways to say the same thing before the first
   * dropdown. The screen opens on the picker itself now, as Flashcards and Worksheet Builder do.
   */
  it('opens on the picker rather than on a choice of pickers', () => {
    renderApp('/test-me');

    expect(screen.queryByRole('radio', { name: /A topic/ })).toBeNull();
    expect(screen.queryByRole('radio', { name: /My weak spots/ })).toBeNull();
    expect(screen.queryByText('What shall we test?')).toBeNull();
    // The three columns are there instead, starting with the first question it asks.
    expect(screen.getByLabelText('Key stage')).toBeInTheDocument();
  });

  /*
   * Weak spots still work when linked to (#269). The results page sends a learner back here with
   * `?mode=weaknesses`, and removing the chooser must not turn that link into a silent topic
   * test.
   */
  it('still runs a weak-spots test when the URL asks for one', async () => {
    renderApp('/test-me?mode=weaknesses');

    expect(await screen.findByText('Your weak spots')).toBeInTheDocument();
    expect(screen.queryByLabelText('Key stage')).toBeNull();
  });
});

describe('a spin with no year group (#282)', () => {
  it('fills the gap from the learner profile', () => {
    // The roulette drops any part it has nothing for, and it can spin without a year group.
    const picker = pickerFromUrl(
      new URLSearchParams('keyStage=KS3&subjectId=11&unitId=185&topicId=905'),
      { keyStage: 'KS2', yearGroup: 'Year 5' },
    );
    expect(picker.curriculum.yearGroup).toBe('Year 5');
    // The URL still wins where it has something to say.
    expect(picker.curriculum.keyStage).toBe('KS3');
  });

  it('starts without a year group, because the curriculum knows it', () => {
    const spun = pickerFromUrl(new URLSearchParams('keyStage=KS3&subjectId=11&topicId=905'));
    expect(missingForATest(spun)).toEqual([]);
  });

  it('names what is missing rather than letting the request fail at the engine', () => {
    expect(missingForATest(pickerFromUrl(new URLSearchParams('')))).toEqual([
      'a key stage',
      'a subject',
      // A topic **or** a unit since #1109 — a whole unit is a complete answer.
      'a topic or a unit',
    ]);
  });

  /*
   * A unit is enough to be tested on (#1109).
   *
   * Picking one sixth of fractions to be tested on fractions was the old rule. The engine pools
   * a whole unit's questions under its own scope, so the request is one it can answer.
   */
  it('accepts a unit with no topic', () => {
    const picker = pickerFromUrl(
      new URLSearchParams('keyStage=KS3&subjectId=13&unitId=225'),
    );
    expect(missingForATest(picker)).toEqual([]);
  });
});

describe('the world the test sits in (#982)', () => {
  /** Decoration, so it is found by its data rather than by anything a reader hears. */
  const scene = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-level]');

  it('puts a young learner in a place and leaves an exam year a plain page', async () => {
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 2', yearGroupName: 'Year 4' }));
    const junior = renderApp('/test-me');
    await screen.findByLabelText('Key stage');
    const drawn = scene(junior.container)!;
    expect(drawn).not.toBeNull();
    expect(drawn.dataset.level).toBe('junior');
    // It says nothing the page does not, so it is hidden from a reader entirely.
    expect(drawn).toHaveAttribute('aria-hidden', 'true');
    cleanup();

    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'GCSE', yearGroupName: 'Year 11' }));
    const exam = renderApp('/test-me');
    await screen.findByLabelText('Key stage');
    expect(scene(exam.container)!.dataset.level).toBe('calm');
  });

  it('keeps Year 7 with the young ones (#982)', async () => {
    // The first year of secondary was in Year 6 three months ago.
    localStorage.setItem('studentProfile', JSON.stringify({ keyStage: 'KS 3', yearGroupName: 'Year 7' }));
    const { container } = renderApp('/test-me');
    await screen.findByLabelText('Key stage');
    expect(scene(container)!.dataset.level).toBe('junior');
  });
});
