import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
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

describe('Essay Plans', () => {
  it('lists the essay questions with a guided start and filters', async () => {
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/essay-plans');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Essay Studio' })).toBeVisible());

    expect(screen.getByRole('link', { name: /Start Guided Essay/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/essay-plans?essay=ambition',
    );
    expect(screen.getAllByRole('link', { name: /^View Essay Plan/ })).toHaveLength(8);

    await user.click(screen.getByRole('button', { name: 'Writer’s Methods' }));
    expect(screen.getAllByRole('link', { name: /^View Essay Plan/ })).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Appearance vs Reality' })).toBeVisible();
  });

  it('walks the question step: break it down and pick an argument', async () => {
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/essay-plans?essay=ambition');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: /Build Your Essay/ })).toBeVisible());

    const steps = screen.getByRole('list', { name: 'Macbeth’s Ambition essay steps' });
    expect(within(steps).getByRole('link', { name: /Understand the Question/ })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('link', { name: /View Extract/ })).toHaveAttribute('href', '/english-hub/macbeth/full-text?scene=1-7');
    expect(screen.getByRole('radio', { name: /Thoughtful/, checked: true })).toBeVisible();

    await user.click(screen.getByRole('radio', { name: /Basic/ }));
    expect(screen.getByText(/Option C gives you the most to analyse/)).toBeVisible();
    expect(screen.getByRole('link', { name: /Continue/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/essay-plans?essay=ambition&step=argument',
    );
  });

  it('shows the paragraph at each level and an example on request', async () => {
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/essay-plans?essay=ambition&step=paragraph');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: /Build a Strong/ })).toBeVisible());

    expect(screen.getByRole('tab', { name: /Stronger/, selected: true })).toBeVisible();
    expect(screen.getByText('Grade 7–9 Example')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Basic' }));
    expect(screen.getByText('Grade 3–4 Example')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Show Example' }));
    expect(screen.getByRole('button', { name: 'Hide Example' })).toBeVisible();
  });

  it('lays out the complete plan with expandable paragraphs', async () => {
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/essay-plans?essay=ambition&step=plan');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: /Complete Essay/ })).toBeVisible());

    expect(screen.getByRole('button', { name: /The Temptation/, expanded: true })).toHaveTextContent(/Vaulting ambition/);
    await user.click(screen.getByRole('button', { name: /The Consequences/ }));
    expect(screen.getByRole('button', { name: /The Consequences/, expanded: true })).toHaveTextContent(/safely thus/);
    await user.click(screen.getByRole('button', { name: /Different Argument/ }));
    expect(screen.getByText(/Lady Macbeth, not Macbeth/)).toBeVisible();
  });

  it('runs the essay skills quiz on the last step', async () => {
    renderAt('/english-hub/macbeth/essay-plans?essay=ambition&step=practise');
    expect(await screen.findByRole('region', { name: 'Quick Check: Macbeth’s Ambition Essay Skills' })).toBeVisible();
    expect(screen.queryByRole('link', { name: /Continue/ })).toBeNull();
  });

  it('says so when an essay plan is not published yet', async () => {
    renderAt('/english-hub/macbeth/essay-plans?essay=guilt');
    expect(await screen.findByRole('alert')).toHaveTextContent('This essay plan is not available yet.');
  });
});
