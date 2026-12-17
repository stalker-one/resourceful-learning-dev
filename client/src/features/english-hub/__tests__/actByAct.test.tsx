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

async function openAct1() {
  renderAt('/english-hub/macbeth/act-by-act');
  await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'The Temptation' })).toBeVisible());
}

describe('Act by Act', () => {
  it('shows the act tabs, progress and the act introduction', async () => {
    await openAct1();

    expect(screen.getByRole('heading', { level: 1, name: 'Macbeth: The Story Unfolds' })).toBeVisible();
    const tabs = screen.getByRole('navigation', { name: 'Acts' });
    expect(within(tabs).getByRole('link', { name: /Act 1\s*Temptation/ })).toHaveAttribute('aria-current', 'page');
    expect(within(tabs).getByRole('link', { name: /Act 2\s*Murder\s*\(completed\)/ })).toBeVisible();
    expect(screen.getByText('1 / 5 Acts Completed')).toBeVisible();

    expect(screen.getByText('Act 1 of 5')).toBeVisible();
    expect(screen.getByText('The moment Macbeth’s ambition begins to take control.')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'What Happens in Act 1?' })).toBeVisible();
    expect(screen.getByRole('heading', { name: '3 Things to Remember' })).toBeVisible();
    expect(screen.getByText('Lady Macbeth pressures Macbeth, and he agrees to kill Duncan.')).toBeVisible();
  });

  it('opens a scene from The Story Unfolds with links into the full text', async () => {
    const user = userEvent.setup();
    await openAct1();

    const story = screen.getByRole('region', { name: 'The Story Unfolds' });
    expect(within(story).getByText('Act 1: 7 Scenes')).toBeVisible();
    await user.click(within(story).getByRole('button', { name: /Scene 3\s*The Prophecy/ }));

    expect(within(story).getByRole('heading', { level: 3, name: 'The Prophecy' })).toBeVisible();
    expect(within(story).getByText('“All hail, Macbeth, that shalt be king hereafter!”')).toBeVisible();
    expect(within(story).getByText('Supernatural')).toBeVisible();
    expect(within(story).getByRole('link', { name: 'Read Original Scene' })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/full-text?scene=1-3',
    );
    expect(within(story).getByRole('link', { name: /Explore Full Analysis/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/full-text?scene=1-3&mode=analyse',
    );

    await user.click(within(story).getByRole('button', { name: 'Next scene' }));
    expect(within(story).getByRole('heading', { level: 3, name: 'Malcolm Named Heir' })).toBeVisible();
  });

  it('lists the act quotes with where they come from', async () => {
    await openAct1();
    const quotes = screen.getByRole('region', { name: '3 Quotes to Remember' });
    expect(within(quotes).getByText('“Fair is foul, and foul is fair.”')).toBeVisible();
    expect(within(quotes).getByText('Lady Macbeth')).toBeVisible();
    expect(within(quotes).getAllByRole('link', { name: /Explore Analysis/ })[2]).toHaveAttribute(
      'href',
      '/english-hub/macbeth/full-text?scene=1-5&mode=analyse',
    );
    expect(within(quotes).getByText(/multiple exam questions/)).toBeVisible();
  });

  it('runs the quick check, explains each answer and completes the act', async () => {
    const user = userEvent.setup();
    await openAct1();

    const check = await screen.findByRole('region', { name: 'Quick Check: Act 1' });
    expect(within(check).getByText('Question 1 of 5')).toBeVisible();
    expect(within(check).getByRole('button', { name: /Next Question/ })).toBeDisabled();

    await user.click(within(check).getByRole('button', { name: /The witches predict his future kingship/ }));
    expect(within(check).getByText('Correct!')).toBeVisible();
    expect(within(check).getByText('The prophecy is the trigger for Macbeth’s dangerous ambition.')).toBeVisible();

    await user.click(within(check).getByRole('button', { name: /Next Question/ }));
    await user.click(within(check).getByRole('button', { name: /Prince of Cumberland/ }));
    expect(within(check).getByText('Not quite')).toBeVisible();

    for (const answer of [/stands between Macbeth and the throne/, /seem welcoming/, /questions his courage/]) {
      await user.click(within(check).getByRole('button', { name: /Next Question/ }));
      await user.click(within(check).getByRole('button', { name: answer }));
    }
    await user.click(within(check).getByRole('button', { name: /See Results/ }));

    await waitFor(() => expect(within(check).getByText('Act 1 Complete!')).toBeVisible());
    expect(within(check).getByText('4 / 5 Correct')).toBeVisible();
    expect(within(check).getByText('+20 XP')).toBeVisible();
    expect(within(check).getByRole('link', { name: /Continue to Act 2/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/act-by-act?act=act-2',
    );
    expect(screen.getByText('2 / 5 Acts Completed')).toBeVisible();
  });

  it('switches act from the tabs', async () => {
    const user = userEvent.setup();
    await openAct1();
    await user.click(within(screen.getByRole('navigation', { name: 'Acts' })).getByRole('link', { name: /Act 4/ }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'The Tyranny' })).toBeVisible());
    expect(screen.queryByRole('region', { name: /Quick Check/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'The Story Unfolds' })).toBeNull();
  });

  it('says the acts are not published yet while there is no text', async () => {
    renderAt('/english-hub/a-christmas-carol/act-by-act');
    await waitFor(() => expect(screen.getByRole('link', { name: 'Back to Overview' })).toBeVisible());
    expect(screen.getByRole('heading', { level: 1, name: 'Act by act' })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent(/has not been published here yet/);
  });
});
