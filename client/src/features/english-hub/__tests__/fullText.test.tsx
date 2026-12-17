import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { groupLines } from '../components/fullText/reader';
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

async function openMacbeth() {
  renderAt('/english-hub/macbeth/full-text');
  await waitFor(() => expect(screen.getByText('When shall we three meet again?')).toBeVisible());
}

describe('Read the Full Text', () => {
  it('shows the header, contents and the first scene with its notes', async () => {
    await openMacbeth();

    expect(screen.getByRole('heading', { level: 1, name: 'Macbeth' })).toBeVisible();
    expect(screen.getByText('0 / 28 scenes')).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: /Act 1, Scene 1\s*The Witches Meet/ })).toBeVisible();
    expect(screen.getByText('An open place.')).toBeVisible();

    const contents = screen.getAllByRole('navigation', { name: 'Contents' })[0];
    expect(within(contents).getByRole('button', { name: /Act 1\s*0\/7/ })).toHaveAttribute('aria-expanded', 'true');
    expect(within(contents).getByRole('link', { name: /Scene 1\s*The Witches Meet/ })).toHaveAttribute('aria-current', 'page');
    expect(within(contents).getByRole('button', { name: /Act 5\s*0\/8/ })).toHaveAttribute('aria-expanded', 'false');

    // Understand is the default; the first noted line is selected and its note fills the panel.
    expect(screen.getByRole('button', { name: 'Understand' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'When the hurlyburly’s done,' })).toHaveAttribute('aria-pressed', 'true');
    const notes = screen.getByRole('complementary', { name: 'Notes' });
    expect(within(notes).getByText('When the fighting and chaos are over.')).toBeInTheDocument();
    expect(within(notes).getByRole('link', { name: /Themes: Violence/ })).toHaveAttribute('href', '/english-hub/macbeth/themes');
    // Context shipped with #926, so its related link opens the page.
    expect(within(notes).getByRole('link', { name: /Context: War in Scotland/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/context',
    );

    expect(screen.getByRole('heading', { name: 'Scene Recap' })).toBeVisible();
    expect(screen.getByRole('link', { name: /Check My Understanding/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/act-by-act?act=act-1',
    );
    expect(screen.getByRole('button', { name: 'Previous Scene' })).toBeDisabled();
  });

  it('opens a tapped note in a sheet on narrow screens and closes it with Escape', async () => {
    const user = userEvent.setup();
    await openMacbeth();

    await user.click(screen.getByRole('button', { name: 'There to meet with Macbeth.' }));
    const sheet = await screen.findByRole('dialog', { name: 'Understand' });
    expect(within(sheet).getByText('The witches plan to meet Macbeth on the heath.')).toBeVisible();

    await user.click(within(sheet).getByRole('button', { name: 'Close notes' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Analyse' }));
    await user.click(screen.getByRole('button', { name: 'Fair is foul, and foul is fair:' }));
    const analyse = await screen.findByRole('dialog', { name: 'Analyse' });
    expect(within(analyse).getByText(/chiasmus/)).toBeVisible();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('turns notes off in Read mode', async () => {
    const user = userEvent.setup();
    await openMacbeth();

    await user.click(screen.getByRole('button', { name: 'Read' }));
    expect(screen.queryByRole('button', { name: 'When the hurlyburly’s done,' })).toBeNull();
    expect(screen.getByText('When the hurlyburly’s done,')).toBeVisible();
    expect(screen.getByText('3 lines in this scene have notes.')).toBeInTheDocument();
  });

  it('moves to the next scene and counts the one just read', async () => {
    const user = userEvent.setup();
    await openMacbeth();

    await user.click(screen.getByRole('link', { name: /Next Scene/ }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: /Act 1, Scene 2\s*A Bloody Battle/ })).toBeVisible(),
    );
    expect(screen.getByText('1 / 28 scenes')).toBeVisible();
    expect(screen.getByRole('button', { name: /Act 1\s*1\/7/ })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Previous Scene' })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/full-text?scene=1-1',
    );
  });

  it('opens a deep-linked scene and lists the article pages in the phone drawer', async () => {
    const user = userEvent.setup();
    renderAt('/english-hub/macbeth/full-text?scene=5-1');
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: /Act 5, Scene 1\s*Lady Macbeth Sleepwalks/ })).toBeVisible(),
    );

    await user.click(screen.getByRole('button', { name: 'Contents' }));
    const drawer = await screen.findByRole('dialog', { name: 'Macbeth' });
    expect(within(drawer).getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/english-hub/macbeth/overview');
    expect(within(drawer).getByRole('link', { name: 'Read the full text' })).toHaveAttribute('aria-current', 'page');
    expect(within(drawer).getByRole('link', { name: 'Act by act' })).toHaveAttribute('href', '/english-hub/macbeth/act-by-act');
    expect(within(drawer).getByRole('button', { name: /Act 5\s*0\/8/ })).toHaveAttribute('aria-expanded', 'true');
  });

  it('says the text is not published yet, not Coming soon, while there is none', async () => {
    renderAt('/english-hub/a-christmas-carol/full-text');
    await waitFor(() => expect(screen.getByRole('link', { name: 'Back to Overview' })).toBeVisible());
    expect(screen.getByRole('heading', { level: 1, name: 'Read the full text' })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent(/has not been published here yet/);
    expect(screen.queryByRole('img', { name: /coming soon/i })).toBeNull();
    expect(screen.queryByText('When shall we three meet again?')).toBeNull();
  });

  it('opens the built pages from the sidebar', async () => {
    renderAt('/english-hub/macbeth/overview');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Plot Summary' })).toBeVisible());
    const nav = screen.getByRole('navigation', { name: 'Macbeth sections' });
    expect(within(nav).getByRole('link', { name: /Read the full text/ })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/full-text',
    );
    expect(within(nav).getByRole('link', { name: /Act by act/ })).toHaveAttribute('href', '/english-hub/macbeth/act-by-act');
    expect(within(nav).getByRole('link', { name: /Characters/ })).toHaveAttribute('href', '/english-hub/macbeth/characters');
    expect(within(nav).getByRole('link', { name: /Context/ })).toHaveAttribute('href', '/english-hub/macbeth/context');
    expect(within(nav).getByRole('link', { name: /Essay plans/ })).toHaveAttribute('href', '/english-hub/macbeth/essay-plans');
  });
});

describe('groupLines', () => {
  it('starts a speech at each speaker and keeps directions on their own', () => {
    const blocks = groupLines([
      { id: '1', kind: 'direction', text: 'Enter three Witches.' },
      { id: '2', kind: 'speech', speaker: 'First Witch', text: 'When shall we three meet again?' },
      { id: '3', kind: 'speech', text: 'In thunder, lightning, or in rain?' },
      { id: '4', kind: 'speech', speaker: 'Second Witch', text: 'When the hurlyburly’s done,' },
      { id: '5', kind: 'direction', text: 'Exeunt.' },
    ]);
    expect(blocks.map((b) => (b.kind === 'speech' ? `${b.speaker}:${b.lines.length}` : b.kind))).toEqual([
      'direction',
      'First Witch:2',
      'Second Witch:1',
      'direction',
    ]);
  });
});
