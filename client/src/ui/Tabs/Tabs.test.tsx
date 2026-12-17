import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Tabs } from './Tabs';

const tabs = [
  { value: 'flip', label: 'Flip cards', content: <p>Flip content</p> },
  { value: 'know', label: 'Know it', content: <p>Know content</p> },
  { value: 'test', label: 'Quick test', content: <p>Test content</p>, disabled: true },
];

describe('Tabs', () => {
  it('shows the first enabled panel and switches on click', async () => {
    render(<Tabs tabs={tabs} aria-label="Flashcard modes" />);
    expect(screen.getByRole('tab', { name: 'Flip cards' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Flip content')).toBeVisible();
    await userEvent.click(screen.getByRole('tab', { name: 'Know it' }));
    expect(screen.getByText('Know content')).toBeVisible();
    expect(screen.queryByText('Flip content')).not.toBeInTheDocument();
  });

  it('moves with arrow keys and skips disabled tabs', async () => {
    render(<Tabs tabs={tabs} aria-label="Flashcard modes" />);
    screen.getByRole('tab', { name: 'Flip cards' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Know it' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Flip cards' })).toHaveAttribute('aria-selected', 'true');
  });
});
