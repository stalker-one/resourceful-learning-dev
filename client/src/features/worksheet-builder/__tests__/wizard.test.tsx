/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import CreateWorksheetPage from '../pages/CreateWorksheetPage';
import { DRAFT_KEY } from '../hooks/useWorksheetDraft';
import { EMPTY_DRAFT } from '../types';

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
}

/**
 * The wizard now reads the live curriculum (`/api/curriculum/*`), so the fake answers by route:
 * a single catch-all body would be handed to the picker as its list of key stages.
 */
const CURRICULUM: Record<string, unknown> = {
  '/api/curriculum/key-stages': [{ id: 'KS3', name: 'KS3' }, { id: 'KS4', name: 'KS4' }],
  '/api/curriculum/subjects': [{ id: 13, name: 'Biology' }],
  '/api/curriculum/units': [{ id: 225, name: 'UNIT 1: Breathing and respiration', subjectId: 13 }],
  '/api/curriculum/topics': [{ id: 1101, name: '1. The human gas exchange system', unitId: 225, skills: [] }],
};

/** `/curriculum/years` is per key stage, and step one asks for all of them at once. */
const YEARS: Record<string, unknown> = {
  KS3: [{ id: 'Year 9', name: 'Year 9' }],
  KS4: [{ id: 'GCSE', name: 'GCSE' }],
};

const QUOTA = {
  used: 2,
  limit: 10,
  remaining: 8,
  plan: 'full-access',
  resetsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
};

function mockApi() {
  global.fetch = vi.fn().mockImplementation((input: RequestInfo | URL) => {
    const url = String(typeof input === 'string' ? input : input.toString());
    const [path, search = ''] = url.split('?');
    const keyStage = new URLSearchParams(search).get('keyStage') ?? '';
    const body = path === '/api/curriculum/years'
      ? YEARS[keyStage] ?? []
      : path in CURRICULUM ? CURRICULUM[path as string] : QUOTA;
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);
  }) as typeof fetch;
}

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  vi.restoreAllMocks();
});

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  mockApi();
});

function renderWizard(step?: string) {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[step ? `/worksheets/new?step=${step}` : '/worksheets/new']}>
        <CreateWorksheetPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CreateWorksheetPage', () => {
  /*
   * Step one is the shared `TopicPicker` now (#1106).
   *
   * It was 387 lines of this feature's own: year pills, a grid of subject cards, a grid of unit
   * cards, a grid of topic cards and a search box over the lot — the same question Flashcards
   * and Test Me in 5 ask, asked in a fourth different shape. The three tools share one picker.
   */
  it('offers the live curriculum and refuses to generate until a unit is chosen', async () => {
    renderWizard();
    await waitFor(() => {
      expect(screen.getByText(/worksheets? left this month/i)).toBeInTheDocument();
    });

    const stage = await screen.findByLabelText('Key stage');
    expect(within(stage).getByRole('option', { name: 'KS3' })).toBeInTheDocument();
    // KS4 is shown as GCSE, the name learners know it by (#939).
    expect(within(stage).getByRole('option', { name: 'GCSE' })).toBeInTheDocument();
    // Each level waits for the one above it, so they are answered in order.
    expect(screen.getByLabelText('Year')).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: /Generate worksheet/i }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a unit');
  });

  it('walks key stage, subject, unit and topic, and shows the choice in the rail', async () => {
    renderWizard();
    await userEvent.selectOptions(await screen.findByLabelText('Key stage'), 'KS3');
    // KS3 is chosen without a year (#1196): the rail names the key stage until a unit says which.
    expect(screen.queryByLabelText('Year')).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: /Biology/ }));
    expect(screen.getByText('KS3 · Biology')).toBeInTheDocument();
    await userEvent.selectOptions(await screen.findByLabelText('Unit'), '225');
    await userEvent.selectOptions(await screen.findByLabelText('Topic optional'), '1101');

    expect(screen.getByText('Year 9 · Biology')).toBeInTheDocument();

    /*
     * The selection is accepted: no refusal about the form. Generate really does generate now
     * that there is no step between (#1114), so what happens next — quota, plan, the engine — is
     * a different test's business; this one only cares that the page stopped asking.
     */
    await userEvent.click(screen.getByRole('button', { name: /Generate worksheet/i }));
    expect(screen.queryByText(/Choose a unit to carry on/)).toBeNull();
    expect(screen.queryByText(/still needs an answer/)).toBeNull();
  });

  /*
   * The topic is optional, and the engine can honour it (#1109).
   *
   * After #1106 the field said "optional" and leaving it blank failed three steps later with
   * "Curriculum is incomplete"; #1108 took the word away. The whole-unit option is back now that
   * there is something behind it.
   */
  it('offers the whole unit as a complete answer', async () => {
    renderWizard();
    await userEvent.selectOptions(await screen.findByLabelText('Key stage'), 'KS3');
    await userEvent.click(await screen.findByRole('button', { name: /Biology/ }));
    await userEvent.selectOptions(await screen.findByLabelText('Unit'), '225');

    const topic = await screen.findByLabelText('Topic optional');
    expect(within(topic).getByRole('option', { name: /the whole unit/i })).toBeInTheDocument();

    // And it generates without one.
    await userEvent.click(screen.getByRole('button', { name: /Generate worksheet/i }));
    expect(screen.queryByText(/Choose a unit to carry on/)).toBeNull();
  });

  /*
   * Everything on one page (#1114).
   *
   * It was three steps with a stepper, a Back and a Next between them. Every answer fits on one
   * screen beside the rail, so the steps were three clicks of ceremony around four questions.
   * `?step=` survives on "Use again" links saved before this and is simply ignored.
   */
  it('puts the curriculum and the options on the same page', async () => {
    renderWizard();

    expect(await screen.findByLabelText('Key stage')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Length' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Difficulty' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Question style' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Include additional elements' })).toBeInTheDocument();

    // One action, and no steps to walk.
    expect(screen.queryByRole('button', { name: 'Next step' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(screen.getByRole('button', { name: /Generate worksheet/i })).toBeInTheDocument();
  });

  it('ignores a ?step= left over from an older link', async () => {
    renderWizard('2');
    // The same page either way, with the curriculum at the top of it.
    expect(await screen.findByLabelText('Key stage')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Length' })).toBeInTheDocument();
  });

  it('asks free accounts to subscribe instead of calling the generator (#887)', async () => {
    global.fetch = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(typeof input === 'string' ? input : input.toString());
      const [path, search = ''] = url.split('?');
      const keyStage = new URLSearchParams(search).get('keyStage') ?? '';
      const body = path === '/api/worksheets/quota'
        ? { used: 0, limit: 0, remaining: 0, plan: 'free', resetsAt: new Date().toISOString() }
        : path === '/api/curriculum/years'
          ? YEARS[keyStage] ?? []
          : path in CURRICULUM ? CURRICULUM[path as string] : QUOTA;
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);
    }) as typeof fetch;

    sessionStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        ...EMPTY_DRAFT,
        step: 3,
        curriculum: { keyStage: 'KS3', yearGroup: 'Year 9', subjectId: 13, unitId: 225, topicId: 1101 },
        purpose: 'practice',
        lengthMinutes: 20,
        difficulty: 'mixed',
      }),
    );
    renderWizard('3');
    expect(await screen.findByText(/Subscribe to generate worksheets/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Generate worksheet/i }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Please subscribe to a package to generate the worksheet/i);
    expect(alert).toHaveTextContent(/Subscription required/i);
    expect(screen.getByRole('link', { name: /See plans/i })).toHaveAttribute('href', '/pricing');
  });

  it('keeps the draft in session storage as it is filled in', async () => {
    sessionStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ ...EMPTY_DRAFT, curriculum: { keyStage: 'KS4', yearGroup: 'Year 9', subjectId: 13, topicId: 1101 } }),
    );
    renderWizard();
    const styles = await screen.findByRole('radiogroup', { name: 'Question style' });
    await userEvent.click(within(styles).getByRole('radio', { name: /Exam-style/ }));

    expect(within(styles).getByRole('radio', { name: /Exam-style/ })).toHaveAttribute('aria-checked', 'true');
    expect(sessionStorage.getItem(DRAFT_KEY)).toContain('exam');
  });
});
