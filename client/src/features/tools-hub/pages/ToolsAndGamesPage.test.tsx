// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { assertNoSeriousAxeViolations } from '../../../test/axe';
import { ToolsAndGamesView } from './ToolsAndGamesPage';

const FLAGS = {
  'worksheet-builder': { enabled: true },
  'revision-roulette': { enabled: true },
};

function renderHub() {
  return render(
    <MemoryRouter>
      <ToolsAndGamesView flags={FLAGS} />
    </MemoryRouter>,
  );
}

afterEach(() => cleanup());

describe('Tools & Games hub', () => {
  it('opens an enabled tool from its card and locks the rest', async () => {
    renderHub();

    const open = screen.getByRole('link', { name: 'Open Worksheet Builder' });
    expect(open).toHaveAttribute('href', '/worksheets');
    expect(screen.queryByRole('link', { name: /Open MegaMind/ })).toBeNull();

    const megamind = screen.getByRole('heading', { name: 'MegaMind' }).closest('article');
    expect(megamind).not.toBeNull();
    expect(within(megamind as HTMLElement).getByText('Coming soon')).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Daily Quiz' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'What Should I Revise?' })).toBeNull();
  });

  it('filters by kind and searches by name, subject or what the tool does', async () => {
    const user = userEvent.setup();
    renderHub();

    await user.click(screen.getByRole('button', { name: 'Games' }));
    expect(screen.getByRole('heading', { name: 'MegaMind' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'BuzzOff' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Worksheet Builder' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'All' }));
    await user.type(screen.getByLabelText('Search tools'), 'tutor');
    expect(screen.getByRole('heading', { name: 'AI Tutor' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'MegaMind' })).toBeNull();

    await user.clear(screen.getByLabelText('Search tools'));
    await user.type(screen.getByLabelText('Search tools'), 'zzzz');
    expect(screen.getByRole('status')).toHaveTextContent('No tools match');
  });

  it('has no serious or critical axe violations', async () => {
    const { container } = renderHub();
    await screen.findByRole('heading', { level: 1, name: /Tools & Games/ });
    expect(document.querySelector('img[src="/images/tools/main-tool-banner.png"]')).not.toBeNull();
    await assertNoSeriousAxeViolations(container);
  });
});
