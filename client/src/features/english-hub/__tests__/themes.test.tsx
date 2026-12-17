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

async function openStudy(tab?: string) {
  renderAt(`/english-hub/macbeth/themes?theme=ambition${tab ? `&tab=${tab}` : ''}`);
  await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Ambition' })).toBeVisible());
}

describe('Themes', () => {
  it('lists every theme with a link into its study and a place to start', async () => {
    renderAt('/english-hub/macbeth/themes');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: /Themes in Macbeth/ })).toBeVisible());

    expect(screen.getByText('0 / 8 themes mastered')).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: 'Fate vs Free Will' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Explore Theme: Guilt' })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/themes?theme=guilt',
    );
    expect(screen.getByRole('list', { name: 'Characters linked to Power & Kingship' })).toHaveTextContent('Duncan');

    const start = screen.getByRole('region', { name: 'Not Sure Where to Start?' });
    expect(within(start).getByRole('link', { name: /Explore Ambition/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/themes?theme=ambition',
    );
  });

  it('opens a theme study on the overview with quick links', async () => {
    await openStudy();

    expect(screen.getByText('How the desire for power leads to Macbeth’s downfall.')).toBeVisible();
    const tabs = screen.getByRole('navigation', { name: 'Ambition study' });
    expect(within(tabs).getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    expect(within(screen.getByRole('navigation', { name: 'Themes' })).getByRole('link', { name: 'All Themes' })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/themes',
    );

    expect(screen.getByRole('heading', { name: 'What Is Ambition?' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Three Big Ideas: The Journey of Ambition' })).toBeVisible();
    expect(screen.getByText('The Destruction')).toBeVisible();
    expect(screen.getByText(/Is ambition itself dangerous/)).toBeVisible();

    expect(screen.getByRole('link', { name: /Key Characters/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/characters?character=macbeth',
    );
    expect(screen.getByRole('link', { name: /Key Scenes/ })).toHaveAttribute('href', '/english-hub/macbeth/full-text?scene=1-4');
    // Context shipped with #926, so its quick link opens the page.
    expect(screen.getByRole('link', { name: /Context\s*\(Beliefs of the time\)/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/context',
    );
  });

  it('tracks the theme act by act', async () => {
    await openStudy('tracker');

    expect(within(screen.getByRole('banner')).getByText('Theme Tracker')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Ambition Across the Play' })).toBeVisible();
    expect(screen.getByRole('heading', { level: 3, name: 'Ambition Acts' })).toBeVisible();
    expect(screen.getAllByText(/^Strength \d \/ 5$/)).toHaveLength(5);
    expect(screen.getByRole('link', { name: /Read Act 3, Scene 1/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/full-text?scene=3-1',
    );
  });

  it('shows the essential quotations and connections', async () => {
    await openStudy('evidence');

    expect(within(screen.getByRole('banner')).getByText('Key Evidence & Connections')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Three Essential Quotations' })).toBeVisible();
    expect(screen.getByText('“To be thus is nothing, but to be safely thus.”')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Explore Analysis: Act 1, Scene 7' })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/full-text?scene=1-7&mode=analyse',
    );

    const connections = screen.getByRole('region', { name: 'Connections' });
    expect(within(connections).getByRole('link', { name: 'Guilt' })).toHaveAttribute('href', '/english-hub/macbeth/themes?theme=guilt');
    expect(within(connections).getByRole('link', { name: /Lady Macbeth/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/characters?character=lady-macbeth',
    );
    expect(within(connections).getByRole('link', { name: /View All Ambition Quotes/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/quotations',
    );
  });

  it('runs the exam quick check and masters the theme', async () => {
    const user = userEvent.setup();
    await openStudy('exam');

    expect(within(screen.getByRole('banner')).getByText('Exam Focus')).toBeVisible();
    expect(screen.getByText('AQA Style (30 marks)')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Read the Extract' })).toHaveAttribute('href', '/english-hub/macbeth/full-text?scene=1-7');
    expect(screen.getByRole('heading', { name: 'Make It Stronger' })).toBeVisible();
    expect(screen.getByRole('heading', { name: /Model Paragraph/ })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Key Takeaways' })).toBeVisible();

    await user.click(await screen.findByRole('button', { name: 'Start Quiz (5 Questions)' }));
    const check = await screen.findByRole('region', { name: 'Quick Check: Ambition' });
    const answers = [/witches’ prophecy/, /fear and insecurity/, /“vaulting”/, /hide his dark desires/, /main cause of Macbeth’s downfall/];
    for (const [i, answer] of answers.entries()) {
      await user.click(within(check).getByRole('button', { name: answer }));
      await user.click(within(check).getByRole('button', { name: i === answers.length - 1 ? /See Results/ : /Next Question/ }));
    }

    await waitFor(() => expect(within(check).getByText('Ambition Mastered!')).toBeVisible());
    expect(within(check).getByText('5 / 5 Correct')).toBeVisible();
    expect(within(check).getByText('Themes Progress 1 / 8')).toBeVisible();
    expect(within(check).getByRole('link', { name: /Next Theme: Guilt/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/themes?theme=guilt',
    );
    expect(
      within(screen.getByRole('navigation', { name: 'Themes' })).getByRole('link', { name: /^Ambition\s*\(mastered\)/ }),
    ).toBeVisible();
  });

  it('shows a stand-in for themes whose study is not imported yet', async () => {
    renderAt('/english-hub/macbeth/themes?theme=guilt&tab=evidence');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Guilt' })).toBeVisible());
    expect(screen.getByText('Key evidence for Guilt arrives with the AI import.')).toBeVisible();
  });

  it('shows Coming soon while an article has no themes yet', async () => {
    renderAt('/english-hub/a-christmas-carol/themes');
    await waitFor(() => expect(screen.getByRole('link', { name: 'Back to Overview' })).toBeVisible());
    expect(screen.getByRole('heading', { level: 1, name: 'Themes' })).toBeVisible();
  });
});
