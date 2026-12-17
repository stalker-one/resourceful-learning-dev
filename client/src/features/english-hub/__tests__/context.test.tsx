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

describe('Context', () => {
  it('explores each context idea with a link into the play', async () => {
    renderAt('/english-hub/macbeth/context');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Explore the Context' })).toBeVisible());

    const tabs = screen.getByRole('navigation', { name: 'Context' });
    expect(within(tabs).getByRole('link', { name: 'Explore the Context' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { level: 2, name: /The Gunpowder Plot/ })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Witchcraft & Superstition in the play' })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/context?tab=history&topic=witchcraft',
    );
  });

  it('puts history beside the play for the chosen topic', async () => {
    renderAt('/english-hub/macbeth/context?tab=history&topic=witchcraft');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'History Meets Macbeth' })).toBeVisible());

    const topics = screen.getByRole('navigation', { name: 'Context topics' });
    expect(within(topics).getByRole('link', { name: /Witchcraft & Superstition/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { name: /Fear of Witches/ })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'The Weird Sisters' })).toBeVisible();
    expect(within(screen.getByRole('region', { name: 'Key Evidence' })).getByText('“Fair is foul, and foul is fair.”')).toBeVisible();
    expect(screen.getByText(/morally lost from the start/)).toBeVisible();
  });

  it('builds an exam-ready context point from three choices', async () => {
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/context?tab=exam');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Context in Your Exam' })).toBeVisible());

    expect(screen.getByText(/violation of the Divine Right of Kings/)).toBeVisible();
    await user.selectOptions(screen.getByLabelText(/Choose a Moment from the Play/), 'witches');
    await user.selectOptions(screen.getByLabelText(/Pick the Relevant Context/), 'witchcraft');
    await user.selectOptions(screen.getByLabelText(/Make the Connection/), 'fear');
    expect(screen.getByText(/For a Jacobean audience who feared witchcraft/)).toBeVisible();

    expect(screen.getAllByText('Basic Answer')).toHaveLength(2);
    expect(screen.getByRole('link', { name: /Practice Question/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/context?tab=quiz',
    );
  });

  it('runs the context quick check', async () => {
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/context?tab=quiz');
    const check = await screen.findByRole('region', { name: 'Quick Check: Macbeth Context' });

    const answers = [/James I/, /authority came from God/, /Gunpowder Plot/];
    for (const [i, answer] of answers.entries()) {
      await user.click(within(check).getByRole('button', { name: answer }));
      await user.click(within(check).getByRole('button', { name: i === answers.length - 1 ? /See Results/ : /Next Question/ }));
    }
    await waitFor(() => expect(within(check).getByText('Context Checked!')).toBeVisible());
    expect(within(check).getByText('3 / 3 Correct')).toBeVisible();
  });

  it('shows Coming soon while an article has no context yet', async () => {
    renderAt('/english-hub/a-christmas-carol/context');
    await waitFor(() => expect(screen.getByRole('link', { name: 'Back to Overview' })).toBeVisible());
    expect(screen.getByRole('heading', { level: 1, name: 'Context' })).toBeVisible();
  });
});
