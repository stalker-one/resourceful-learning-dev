/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toCreatePayload } from '../api';
import { GenerationProgress } from '../components/GenerationProgress';
import { EMPTY_DRAFT } from '../types';
import MyWorksheetsPage from '../pages/MyWorksheetsPage';
import WorksheetPreviewPage from '../pages/WorksheetPreviewPage';

// Create a fresh QueryClient for each test
function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('worksheet pages', () => {
  it('builds the create payload from a draft with complete curriculum', () => {
    const payload = toCreatePayload({
      ...EMPTY_DRAFT,
      curriculum: {
        keyStage: 'KS4',
        yearGroup: 'Year 10',
        subjectId: 12,
        topicId: 431,
        weakAreas: true,
      },
      lengthMinutes: 20,
      notes: 'factorising',
    });
    expect(payload.lengthMinutes).toBe(20);
    expect(payload.weakAreas).toBe(true);
    expect(payload.notes).toBe('factorising');
  });

  it('throws when curriculum is incomplete', () => {
    expect(() =>
      toCreatePayload({
        ...EMPTY_DRAFT,
        curriculum: { topicId: 431, weakAreas: true },
        lengthMinutes: 20,
        notes: 'factorising',
      }),
    ).toThrow('Curriculum is incomplete');
  });

  /*
   * A whole unit is a complete request (#1124).
   *
   * #1109 made unit-level worksheets work all the way down — the engine builds its context from
   * the unit, the server stores a row with no topic, and the form stopped asking for one. This
   * function was missed, and it is the last gate before the request goes out: a unit-only draft
   * filled in the whole form and then failed here with "Curriculum is incomplete", which is the
   * error that work existed to remove. Caught by generating a Year 4 perimeter sheet, not by a
   * test — the only test here asserted the throw.
   */
  it('builds a payload for a unit with no topic', () => {
    const payload = toCreatePayload({
      ...EMPTY_DRAFT,
      curriculum: { keyStage: 'KS2', yearGroup: 'Year 4', subjectId: 13, unitId: 94 },
      lengthMinutes: 20,
    });

    expect(payload.curriculum.unitId).toBe(94);
    expect(payload.curriculum.topicId).toBeUndefined();
  });

  it('shows generation stages and cancel', async () => {
    const onCancel = () => undefined;
    // `validate` is what the engine emits here; the old label this asserted, `checking`, was a
    // name no event ever carried, so the screen sat on "Working…" instead (#190).
    render(
      <GenerationProgress
        stage="validate"
        percent={65}
        draft={{ ...EMPTY_DRAFT, labels: { yearGroup: 'Year 7', subject: 'Maths', topic: 'Averages' } }}
        onCancel={onCancel}
      />,
    );
    // The name appears twice on purpose: on the rail, and again under the bar with its sentence.
    expect(screen.getAllByText('Checking answers')).toHaveLength(2);
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Checking answers');
    // Every named step is on the rail, not just the one in progress.
    expect(screen.getByText('Understanding curriculum')).toBeInTheDocument();
    expect(screen.getByText('Final quality check')).toBeInTheDocument();
    // What is being built, so the teacher can see they asked for the right thing.
    expect(screen.getByText('Year 7')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  /*
   * The review step is gone with the wizard (#1114). Its chips repeated, three clicks later,
   * what the rail's "Your selection" card already shows beside the form — and on one page there
   * is nothing to review on the way to, because the answers are still on screen.
   */

  it('renders MyWorksheetsPage with loading state', async () => {
    // Mock the fetch to return worksheets
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          items: [
            {
              id: 'ws_quad_20',
              status: 'ready',
              title: 'Quadratic Equations',
              subtitle: 'GCSE Mathematics',
              meta: { topic: 'Algebra', skill: 'Quadratics', timeMinutes: 20, totalMarks: 24 },
              curriculum: { keyStage: 'KS4', yearGroup: 'Year 10', subjectId: 12, topicId: 431 },
              purpose: 'practice',
              lengthMinutes: 20,
              difficulty: 'mixed',
              style: 'colourful',
              jobId: null,
              error: null,
              assignments: [],
              readyAt: '2026-09-13T12:00:00.000Z',
              createdAt: '2026-09-13T12:00:00.000Z',
              updatedAt: '2026-09-13T12:00:00.000Z',
            },
          ],
          page: 1,
          limit: 10,
          total: 1,
        }),
    });

    const queryClient = createTestQueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <MyWorksheetsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Wait for the data to load
    await waitFor(() => {
      expect(screen.getByText('Quadratic Equations')).toBeInTheDocument();
    });
  });

  it('renders WorksheetPreviewPage with loading state', async () => {
    // Mock the fetch to return a worksheet
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 'ws_quad_20',
          status: 'ready',
          title: 'Quadratic Equations',
          subtitle: 'GCSE Mathematics',
          meta: { topic: 'Algebra', skill: 'Quadratics', timeMinutes: 20, totalMarks: 24 },
          curriculum: { keyStage: 'KS4', yearGroup: 'Year 10', subjectId: 12, topicId: 431 },
          purpose: 'practice',
          lengthMinutes: 20,
          difficulty: 'mixed',
          style: 'colourful',
          jobId: null,
          error: null,
          assignments: [],
          readyAt: '2026-09-13T12:00:00.000Z',
          createdAt: '2026-09-13T12:00:00.000Z',
          updatedAt: '2026-09-13T12:00:00.000Z',
          document: {
            id: 'ws_quad_20',
            title: 'Quadratic Equations',
            subtitle: 'GCSE Mathematics',
            meta: { topic: 'Algebra', skill: 'Quadratics', timeMinutes: 20, totalMarks: 24 },
            objectives: ['Solve quadratic equations'],
            sections: [],
          },
        }),
    });

    const queryClient = createTestQueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/worksheets/ws_quad_20']}>
          <Routes>
            <Route path="/worksheets/:id" element={<WorksheetPreviewPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Should show loading initially
    // The kit's skeletons stand in for the old text while the record loads.
    expect(screen.getByRole('heading', { name: 'Worksheet' })).toBeInTheDocument();

    // Wait for the data to load
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Quadratic Equations' })).toBeInTheDocument();
    });
  });

  it('shows the page count the renderer sent with the sheet', async () => {
    // The preview frames HTML, which a browser lays out as one strip whatever it prints as, so
    // the number has to come from the renderer that paginated it — `X-Page-Count` (#298).
    const record = {
      id: 'ws_quad_20',
      status: 'ready',
      title: 'Quadratic Equations',
      curriculum: { keyStage: 'KS4' },
      jobId: null,
      error: null,
      assignments: [],
      document: { id: 'ws_quad_20', title: 'Quadratic Equations', meta: {}, sections: [] },
    };
    global.fetch = vi.fn().mockImplementation((path: string) =>
      String(path).includes('/html')
        ? Promise.resolve({
            ok: true,
            headers: new Headers({ 'X-Page-Count': '2' }),
            text: () => Promise.resolve('<html><body><h1>Quadratic Equations</h1></body></html>'),
          })
        : Promise.resolve({ ok: true, json: () => Promise.resolve(record) }),
    );

    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <MemoryRouter initialEntries={['/worksheets/ws_quad_20']}>
          <Routes>
            <Route path="/worksheets/:id" element={<WorksheetPreviewPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Prints as 2 pages')).toBeInTheDocument();
    });
  });

  it('shows no page count when the renderer did not send one', async () => {
    const record = {
      id: 'ws_quad_20',
      status: 'ready',
      title: 'Quadratic Equations',
      curriculum: { keyStage: 'KS4' },
      jobId: null,
      error: null,
      assignments: [],
      document: { id: 'ws_quad_20', title: 'Quadratic Equations', meta: {}, sections: [] },
    };
    global.fetch = vi.fn().mockImplementation((path: string) =>
      String(path).includes('/html')
        ? Promise.resolve({
            ok: true,
            headers: new Headers(),
            text: () => Promise.resolve('<html><body><h1>Quadratic Equations</h1></body></html>'),
          })
        : Promise.resolve({ ok: true, json: () => Promise.resolve(record) }),
    );

    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <MemoryRouter initialEntries={['/worksheets/ws_quad_20']}>
          <Routes>
            <Route path="/worksheets/:id" element={<WorksheetPreviewPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTitle('Quadratic Equations preview')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Prints as/)).not.toBeInTheDocument();
  });
});
