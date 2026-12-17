// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertNoSeriousAxeViolations } from '../../test/axe';
import { hubCardCopy, isHubComingSoon } from './copy';
import { ResourcesHub } from './ResourcesHub';

const STAGES = [
  { id: 'eyfs', name: 'Early Years' },
  { id: 'ks1', name: 'KS1' },
  { id: 'ks2', name: 'KS2' },
  { id: 'ks3', name: 'KS3' },
  { id: 'gcse', name: 'GCSE' },
  { id: 'alevel', name: 'A Level' },
];

function renderHub(onSelectStage = vi.fn(), searchTerm = '') {
  return render(
    <ResourcesHub
      keyStages={STAGES}
      searchTerm={searchTerm}
      onSearch={vi.fn()}
      onSelectStage={onSelectStage}
    />,
  );
}

afterEach(() => cleanup());

describe('Resources hub', () => {
  it('marks only A Level as coming soon on the hub', () => {
    expect(isHubComingSoon({ name: 'Early Years' })).toBe(false);
    expect(isHubComingSoon({ name: 'A Level' })).toBe(true);
    expect(isHubComingSoon({ name: 'KS2' })).toBe(false);
    expect(hubCardCopy({ name: 'GCSE' }).title).toBe('GCSE (KS4)');
  });

  it('shows the illustrated landing and opens a live stage', async () => {
    const onSelectStage = vi.fn();
    const user = userEvent.setup();
    renderHub(onSelectStage);

    expect(screen.getByRole('heading', { level: 1, name: /Explore Learning Resources/ })).toBeVisible();
    expect(document.querySelector('img[src="/images/resources-panda.jpg"]')).not.toBeNull();
    expect(document.querySelector('img[src="/images/resources-hub/eyfs.png"]')).not.toBeNull();
    expect(document.querySelector('img[src="/images/resources-hub/ks1.png"]')).not.toBeNull();
    expect(document.querySelector('img[src="/images/resources-hub/gcse.png"]')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Where would you like to start?' })).toBeVisible();
    expect(screen.getByPlaceholderText('Search for a topic or resource...')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Popular' })).toHaveAttribute('aria-pressed', 'true');

    const earlyYears = screen.getByRole('button', { name: /Early Years/ });
    expect(earlyYears).toHaveTextContent('Explore resources');

    await user.click(earlyYears);
    expect(onSelectStage).toHaveBeenCalledWith('eyfs', STAGES[0]);

    await user.click(screen.getByRole('button', { name: /KS1/ }));
    expect(onSelectStage).toHaveBeenCalledWith('ks1', STAGES[1]);
  });

  it('still shows the six stage cards when the API list is empty', () => {
    render(
      <ResourcesHub keyStages={[]} searchTerm="" onSearch={vi.fn()} onSelectStage={vi.fn()} />,
    );
    expect(screen.getByRole('heading', { name: 'Early Years' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'A Level' })).toBeVisible();
    expect(screen.getAllByRole('button', { name: /Explore resources/ }).length).toBeGreaterThan(0);
  });

  it('has no serious or critical axe violations', async () => {
    const { container } = renderHub();
    await screen.findByRole('heading', { level: 1, name: /Explore Learning Resources/ });
    await assertNoSeriousAxeViolations(container);
  });
});
