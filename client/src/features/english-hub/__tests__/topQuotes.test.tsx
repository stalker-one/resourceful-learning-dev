import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { englishHubHandlers } from '../mock/handlers';
import { resolveOverviewContent } from '../overviewContent';
import AdminEnglishHubPage from '../pages/AdminEnglishHubPage';
import { emptyOverviewGlance, emptyTopQuote, type EnglishHubArticle } from '../types';

const server = setupServer(...englishHubHandlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('the Overview top quotes (#1132)', () => {
  it('shows what the admin saved, and the built-in quotes until then', () => {
    const builtIn = resolveOverviewContent('macbeth', null)!;
    expect(builtIn.topQuotes[0]!.image).toMatch(/^\/images\//);

    const article = {
      slug: 'macbeth',
      title: 'Macbeth',
      overviewGlance: {
        ...emptyOverviewGlance(),
        topQuotes: [{ ...emptyTopQuote(), theme: 'Fate', text: 'Stars, hide your fires', who: 'Macbeth', imageUrl: '/api/uploads/english-hub/stars.png' }],
      },
    } as unknown as EnglishHubArticle;
    const saved = resolveOverviewContent('macbeth', article)!;
    expect(saved.topQuotes).toEqual([
      expect.objectContaining({ theme: 'Fate', text: 'Stars, hide your fires', image: '/api/uploads/english-hub/stars.png' }),
    ]);
  });

  it('lets an admin change a quote and its picture, and saves them', { timeout: 20_000 }, async () => {
    const user = userEvent.setup();
    const sent: Array<Record<string, unknown>> = [];
    const listen = ({ request }: { request: Request }) => {
      if (request.method === 'PATCH' && /\/api\/english-hub\/articles\/[^/]+$/.test(new URL(request.url).pathname)) {
        void request.clone().json().then((body) => sent.push(body as Record<string, unknown>));
      }
    };
    server.events.on('request:start', listen);
    render(
      <MemoryRouter>
        <AdminEnglishHubPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: /Macbeth/i })).toBeVisible());
    await user.click(screen.getByRole('button', { name: /Macbeth/i }));
    await user.click(await screen.findByRole('button', { name: /Top quotes/i }));

    // It starts from what learners see today.
    expect((screen.getByLabelText('Quote 01') as HTMLTextAreaElement).value).toMatch(/Vaulting ambition/);
    expect(screen.getByLabelText('Theme for quote 01')).toHaveValue('Ambition and downfall');

    await user.clear(screen.getByLabelText('Theme for quote 01'));
    await user.type(screen.getByLabelText('Theme for quote 01'), 'Ambition');
    await user.upload(screen.getByLabelText('Picture for quote 01'), new File(['x'], 'new quill.png', { type: 'image/png' }));
    expect(screen.getByText('Picture chosen — save to keep it')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save top quotes' }));

    await waitFor(() => expect(sent.length).toBeGreaterThan(0));
    const quotes = (sent.at(-1)!.overviewGlance as { topQuotes: Array<Record<string, string>> }).topQuotes;
    expect(quotes.length).toBeGreaterThanOrEqual(5);
    expect(quotes[0]).toMatchObject({ theme: 'Ambition' });
    expect(quotes[0]!.imageUrl).toMatch(/^\/api\/uploads\/english-hub\//);
    expect(quotes[0]!.imagePath).toMatch(/^english-hub\//);
    // The others keep the pictures they had.
    expect(quotes[1]!.imageUrl).toMatch(/^\/images\//);
    server.events.removeListener('request:start', listen);
  });
});
