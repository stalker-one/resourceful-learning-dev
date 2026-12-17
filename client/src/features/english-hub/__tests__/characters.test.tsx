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

async function open(path = '/english-hub/macbeth/characters') {
  renderAt(path);
  await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Macbeth' })).toBeVisible());
}

describe('Characters', () => {
  it('opens on the first character with the overview tab', async () => {
    await open();

    expect(screen.getAllByText('The Tragic Hero').length).toBeGreaterThan(0);
    expect(screen.getByText('From respected warrior to ruthless tyrant.')).toBeVisible();
    const people = screen.getByRole('navigation', { name: 'Characters' });
    expect(within(people).getByRole('link', { name: /^Macbeth\s*The Tragic Hero/ })).toHaveAttribute('aria-current', 'page');
    expect(within(people).getByRole('link', { name: /Lady Macbeth/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/characters?character=lady-macbeth',
    );

    const tabs = screen.getByRole('navigation', { name: 'Macbeth study' });
    expect(within(tabs).getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { name: 'Who Is Macbeth?' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Macbeth in 5 Words' })).toBeVisible();
    expect(screen.getByText('Paranoid')).toBeVisible();
    expect(screen.getByRole('heading', { name: '3 Things to Remember' })).toBeVisible();
  });

  it('walks the journey stage by stage', async () => {
    const user = userEvent.setup();
    await open('/english-hub/macbeth/characters?character=macbeth&tab=journey');

    expect(screen.getByRole('heading', { name: 'How Macbeth Changes' })).toBeVisible();
    expect(screen.getByRole('button', { name: /Act 3\s*The Paranoid King/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('“To be thus is nothing, but to be safely thus.”')).toBeVisible();

    await user.click(screen.getByRole('button', { name: /Act 5\s*The Fallen King/ }));
    expect(screen.getByText('Act 5 – The Fallen King')).toBeVisible();
    expect(screen.getByText('Act 5, Scene 5')).toBeVisible();
    expect(screen.getByText('Downfall')).toBeVisible();
  });

  it('lists key quotations that open the full text in Analyse mode', async () => {
    await open('/english-hub/macbeth/characters?character=macbeth&tab=quotes');

    expect(screen.getByRole('heading', { name: /5 Key Quotations/ })).toBeVisible();
    expect(screen.getByText('“Will all great Neptune’s ocean wash this blood Clean from my hand?”')).toBeVisible();
    expect(screen.getAllByRole('link', { name: /Explore Analysis/ })[2]).toHaveAttribute(
      'href',
      '/english-hub/macbeth/full-text?scene=2-2&mode=analyse',
    );
    expect(await screen.findByRole('link', { name: /Go to Exam Practice/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/characters?character=macbeth&tab=exam',
    );
  });

  it('switches relationship and lists the linked themes', async () => {
    const user = userEvent.setup();
    await open('/english-hub/macbeth/characters?character=macbeth&tab=relationships');

    expect(screen.getByRole('heading', { level: 3, name: 'Macbeth & Lady Macbeth' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Macbeth & Banquo/ }));
    expect(screen.getByRole('heading', { level: 3, name: 'Macbeth & Banquo' })).toBeVisible();
    expect(screen.getByText(/Macbeth has his friend murdered/)).toBeVisible();
    expect(screen.getByText('Fate vs Free Will')).toBeVisible();
  });

  it('retitles the hero for Analysis and shows the stronger-analysis builder', async () => {
    await open('/english-hub/macbeth/characters?character=macbeth&tab=analysis');

    expect(screen.getByText('Deeper Analysis')).toBeVisible();
    expect(screen.getByRole('heading', { name: /Macbeth Knows Right From Wrong/ })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Build a Stronger Analysis' })).toBeVisible();
    expect(screen.getByText('“Macbeth is ambitious and becomes evil.”')).toBeVisible();
  });

  it('starts the exam quick check and completes the character study', async () => {
    const user = userEvent.setup();
    await open('/english-hub/macbeth/characters?character=macbeth&tab=exam');

    expect(screen.getByText('Exam Focus & Practice')).toBeVisible();
    expect(screen.getByText('(30 marks)')).toBeVisible();
    expect(screen.getByText('Grade 8–9 Example')).toBeVisible();

    await user.click(await screen.findByRole('button', { name: 'Start Quiz (5 Questions)' }));
    const check = await screen.findByRole('region', { name: 'Quick Check: Macbeth' });
    const answers = [
      /brave and respected warrior/,
      /prophecy awakens his ambition/,
      /Neptune’s ocean/,
      /does not act on it/,
      /respected warrior to paranoid/,
    ];
    for (const [i, answer] of answers.entries()) {
      await user.click(within(check).getByRole('button', { name: answer }));
      await user.click(within(check).getByRole('button', { name: i === answers.length - 1 ? /See Results/ : /Next Question/ }));
    }

    await waitFor(() => expect(within(check).getByText('Character Study Complete!')).toBeVisible());
    expect(within(check).getByText('5 / 5 Correct')).toBeVisible();
    expect(within(check).getByRole('link', { name: /Next: Lady Macbeth/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/characters?character=lady-macbeth',
    );
    expect(
      within(screen.getByRole('navigation', { name: 'Characters' })).getByRole('link', {
        name: /^Macbeth\s*The Tragic Hero\s*\(completed\)/,
      }),
    ).toBeVisible();
  });

  it('shows a stand-in for characters whose study is not imported yet', async () => {
    renderAt('/english-hub/macbeth/characters?character=banquo');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Banquo' })).toBeVisible());
    expect(screen.getByText('The study for this character arrives with the AI import.')).toBeVisible();
  });

  it('shows Coming soon while an article has no characters yet', async () => {
    renderAt('/english-hub/a-christmas-carol/characters');
    await waitFor(() => expect(screen.getByRole('link', { name: 'Back to Overview' })).toBeVisible());
    expect(screen.getByRole('heading', { level: 1, name: 'Characters' })).toBeVisible();
  });
});

describe('the line under a character’s name (#1017)', () => {
  it('falls back to the tagline, then to the first sentence of Who is…', async () => {
    const { shortLine } = await import('../components/characters/shortLine');
    expect(shortLine({ role: 'The Tragic Hero', tagline: 'Falls.' })).toBe('The Tragic Hero');
    expect(shortLine({ role: '', tagline: 'Macbeth’s wife and a powerful early influence.' })).toBe(
      'Macbeth’s wife and a powerful early influence.',
    );
    expect(shortLine({ role: '', tagline: '', overview: { whoIs: 'Macbeth’s wife. She urges the murder.' } })).toBe(
      'Macbeth’s wife.',
    );
    expect(shortLine({ role: '', tagline: '', overview: { whoIs: '' } })).toBe('');
  });
});
