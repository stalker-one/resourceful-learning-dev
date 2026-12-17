/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MyWorksheetsPage from '../pages/MyWorksheetsPage';

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
}

const READY = {
  id: 'ws_frac',
  status: 'ready',
  title: 'Ordering Fractions',
  subtitle: null,
  meta: { topic: '4. Ordering fractions' },
  curriculum: { keyStage: 'KS2', yearGroup: 'Year 4', subjectId: 9, unitId: 300, topicId: 1001 },
  purpose: 'practice',
  lengthMinutes: 20,
  difficulty: 'mixed',
  style: 'colourful',
  jobId: null,
  error: null,
  assignments: [],
  readyAt: '2026-09-23T10:00:00.000Z',
  createdAt: '2026-09-23T10:00:00.000Z',
  updatedAt: '2026-09-23T10:00:00.000Z',
};

const FAILED = {
  ...READY,
  id: 'ws_untitled',
  title: null,
  status: 'failed',
  meta: null,
  error: { code: 'WORKSHEET_INVALID_CURRICULUM', message: 'The requested curriculum position is not in the mirror.' },
};

/** Every call the page makes, answered by route — the list, and the curriculum the filters offer. */
const requested: string[] = [];

/** The query the page last asked the list endpoint for. */
function lastListQuery(): URLSearchParams | null {
  const url = [...requested].reverse().find((item) => item.startsWith('/api/worksheets?'));
  return url ? new URLSearchParams(url.split('?')[1]) : null;
}

function mockApi(items: unknown[] = [READY, FAILED]) {
  global.fetch = vi.fn().mockImplementation((input: RequestInfo | URL) => {
    const url = String(typeof input === 'string' ? input : input.toString());
    requested.push(url);
    const [path] = url.split('?');
    let body: unknown = { items, page: 1, limit: 10, total: items.length };
    if (path === '/api/curriculum/key-stages') body = [{ id: 'KS2', name: 'KS2' }];
    else if (path === '/api/curriculum/years') body = [{ id: 'Year 4', name: 'Year 4' }];
    else if (path === '/api/curriculum/subjects') body = [{ id: 9, name: 'Maths' }];
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);
  }) as typeof fetch;
}

function renderList(entry = '/worksheets') {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/worksheets" element={<MyWorksheetsPage />} />
          <Route path="/worksheets/new" element={<div>builder</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

beforeEach(() => {
  requested.length = 0;
  mockApi();
});

describe('My Worksheets (#191)', () => {
  const rowFor = (title: string) => screen.getByText(title).closest('li') as HTMLElement;

  it('opens with the banner every tool opens with', async () => {
    // #320 / #479: the way back, clear left copy on the new artwork, and the create CTA below.
    renderList();
    expect(await screen.findByRole('link', { name: /Back to Tools & Games/ }))
      .toHaveAttribute('href', '/tools');
    expect(screen.getByRole('heading', { level: 1, name: /My Worksheets/ })).toBeVisible();
    expect(screen.getByText('Everything you have generated, ready to print or share.')).toBeVisible();
    expect(document.querySelector('img[src="/images/tools/new-worksheet-builder-banner.png"]')).not.toBeNull();
    expect(screen.getByText('Curriculum-aligned practice')).toBeVisible();
    expect(screen.getByText('Matches the year and subject')).toBeVisible();
    const create = screen.getByRole('link', { name: /Create worksheet/ });
    expect(create).toHaveAttribute('href', '/worksheets/new');
    expect(document.querySelector('header')).not.toContainElement(create);
    expect(screen.getByRole('heading', { level: 2, name: 'Your worksheets' })).toBeVisible();
  });

  it('asks the server for five at a time, not ten', async () => {
    // A long scroll of sheets buries the pagination and the filters above it (#320).
    renderList();
    await screen.findByRole('heading', { level: 1, name: /My Worksheets/ });
    expect(lastListQuery()?.get('limit')).toBe('5');
  });

  it('shows the topic, the date and the status on each row', async () => {
    renderList();
    await screen.findByText('Ordering Fractions');
    const row = within(rowFor('Ordering Fractions'));
    expect(row.getByText('4. Ordering fractions')).toBeInTheDocument();
    expect(row.getByText('KS2 · Year 4')).toBeInTheDocument();
    expect(row.getByText('23 Sept 2026')).toBeInTheDocument();
    expect(row.getByText('Ready')).toBeInTheDocument();
  });

  it('shows the reason on a failed row, with Edit and Try again', async () => {
    renderList();
    await screen.findByText(/not in the mirror/i);
    const row = within(rowFor('Untitled worksheet'));
    expect(row.getByText(/not in the mirror/i)).toBeInTheDocument();
    expect(row.getByRole('button', { name: /Edit/ })).toBeInTheDocument();
    expect(row.getByRole('button', { name: /Try again/ })).toBeInTheDocument();
    // A failed sheet has nothing to open or download; the ready one beside it still does.
    expect(row.queryByRole('link', { name: /Open/ })).not.toBeInTheDocument();
    expect(within(rowFor('Ordering Fractions')).getByRole('link', { name: /Open/ })).toBeInTheDocument();
  });

  it('asks the server to narrow the list, and keeps the filter in the URL', async () => {
    renderList();
    await screen.findByText('Ordering Fractions');
    requested.length = 0;

    await userEvent.selectOptions(screen.getByLabelText('Year group'), 'Year 4');

    await waitFor(() => {
      expect(requested.some((url) => url.includes('/api/worksheets?') && url.includes('yearGroup=Year+4'))).toBe(true);
    });
  });

  it('reads its filters back out of the URL, so a reload lands on the same list', async () => {
    renderList('/worksheets?status=failed&q=fractions&subjectId=9&yearGroup=Year+4');
    await waitFor(() => {
      const listCall = requested.find((url) => url.includes('/api/worksheets?'));
      expect(listCall).toContain('status=failed');
      expect(listCall).toContain('q=fractions');
      expect(listCall).toContain('subjectId=9');
      expect(listCall).toContain('yearGroup=Year+4');
    });
  });

  it('offers rename, duplicate and delete behind the row menu', async () => {
    renderList();
    await screen.findByText('Ordering Fractions');
    await userEvent.click(screen.getByRole('button', { name: 'More actions for Ordering Fractions' }));

    expect(screen.getByRole('menuitem', { name: /Rename/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Duplicate/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Delete/ })).toBeInTheDocument();
  });

  it('offers a way out when filters match nothing', async () => {
    mockApi([]);
    renderList('/worksheets?q=nothing-matches-this');
    expect(await screen.findByText('Nothing matches those filters')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });
});
