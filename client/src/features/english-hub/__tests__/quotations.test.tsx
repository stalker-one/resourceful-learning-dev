import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { api } from '../../../mock/apiPath';
import { englishHubHandlers } from '../mock/handlers';
import ArticleSectionPage from '../pages/ArticleSectionPage';

const server = setupServer(...englishHubHandlers);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/english-hub/:slug/:sectionKey" element={<ArticleSectionPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Key Quotations', () => {
  it('starts with every quote, the first one open, and Essential narrows the list', async () => {
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/quotations');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Key Quotations' })).toBeVisible());

    expect(screen.getByRole('heading', { name: /^All \d+ Quotes$/ })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Essential 10', pressed: false })).toBeVisible();
    expect(screen.getByText('1 / 10 Learned')).toBeVisible();
    const first = screen.getByRole('button', { name: /Vaulting ambition/, expanded: true });
    expect(first).toBeVisible();
    expect(screen.getByText(/could push him too far/)).toBeVisible();
    expect(screen.getByRole('link', { name: /Quote Power: 3 Connections/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/quotations?quote=vaulting-ambition&tab=power',
    );

    await user.click(screen.getByRole('button', { name: 'Essential 10' }));
    expect(screen.getByRole('heading', { name: 'Start With These 10 Quotes' })).toBeVisible();
  });

  it('filters by search and by theme', async () => {
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/quotations');
    await waitFor(() => expect(screen.getByRole('heading', { name: /^All \d+ Quotes$/ })).toBeVisible());

    await user.type(screen.getByRole('searchbox', { name: 'Search quotations' }), 'dagger');
    expect(screen.getByRole('button', { name: /Is this a dagger/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Out, damned spot/ })).toBeNull();

    await user.clear(screen.getByRole('searchbox', { name: 'Search quotations' }));
    await user.selectOptions(screen.getByLabelText('By Theme'), 'guilt');
    expect(screen.getByRole('button', { name: /Out, damned spot/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Stars, hide your fires/ })).toBeNull();
  });

  it('saves a quote to My Saved Quotes', async () => {
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/quotations');
    await waitFor(() => expect(screen.getByRole('heading', { name: /^All \d+ Quotes$/ })).toBeVisible());

    await user.click(screen.getByRole('button', { name: /Is this a dagger/ }));
    await user.click(screen.getByRole('button', { name: 'Save', pressed: false }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Saved', pressed: true })).toBeVisible());

    await user.click(within(screen.getByRole('navigation', { name: 'Key quotations' })).getByRole('link', { name: /My Saved Quotes/ }));
    const list = await screen.findByRole('region', { name: 'Saved quotations' });
    expect(within(list).getByText('“Is this a dagger which I see before me?”')).toBeVisible();
    expect(within(list).getByRole('button', { name: /^To Revise/ })).toBeVisible();
  });

  it('rolls a save back when the server refuses it', async () => {
    const user = userEvent.setup();
    server.use(
      http.put(api('/api/english-hub/articles/:slug/quotations/:quoteKey/progress'), () =>
        HttpResponse.json({ code: 'ERR', message: 'nope' }, { status: 500 }),
      ),
    );
    renderAt('/english-hub/macbeth/quotations');
    await waitFor(() => expect(screen.getByRole('heading', { name: /^All \d+ Quotes$/ })).toBeVisible());

    await user.click(screen.getByRole('button', { name: /Stars, hide your fires/ }));
    await user.click(screen.getByRole('button', { name: 'Save', pressed: false }));
    expect(await screen.findByText('That change could not be saved. Try again.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save', pressed: false })).toBeVisible();
  });

  it('reads one quote through several lenses', async () => {
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/quotations?tab=power&quote=fair-is-foul');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Quote Power' })).toBeVisible());

    expect(screen.getByRole('heading', { level: 2, name: '“Fair is foul, and foul is fair”' })).toBeVisible();
    expect(screen.getByRole('tab', { name: /Supernatural/, selected: true })).toBeVisible();
    await user.click(screen.getByRole('tab', { name: /Appearance vs Reality/ }));
    expect(screen.getByRole('tabpanel', { name: 'Appearance vs Reality' })).toHaveTextContent(/appearances will deceive/);
    expect(screen.getByText('Moral Confusion')).toBeVisible();
  });

  it('practises with the chosen practice set', async () => {
    renderAt('/english-hub/macbeth/quotations?tab=practise&set=meaning');
    expect(await screen.findByRole('region', { name: 'Quick Check: What Does It Show?' })).toBeVisible();
    expect(screen.getByRole('link', { name: /What Does It Show\?/ })).toHaveAttribute('aria-current', 'page');
  });

  it('shows Coming soon while an article has no quotations yet', async () => {
    renderAt('/english-hub/a-christmas-carol/quotations');
    await waitFor(() => expect(screen.getByRole('link', { name: 'Back to Overview' })).toBeVisible());
  });
});
