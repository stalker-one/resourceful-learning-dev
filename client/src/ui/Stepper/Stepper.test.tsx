import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Stepper } from './Stepper';

const steps = [
  { key: 'content', label: 'Content' },
  { key: 'worksheet', label: 'Worksheet' },
  { key: 'generate', label: 'Generate' },
];

describe('Stepper', () => {
  it('marks the current step and makes only completed steps clickable', async () => {
    const onSelect = vi.fn();
    render(<Stepper steps={steps} current={1} onSelect={onSelect} />);
    const items = screen.getAllByRole('listitem');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    await userEvent.click(screen.getByRole('button', { name: /Step 1: Content/ }));
    expect(onSelect).toHaveBeenCalledWith(0);
    expect(screen.queryByRole('button', { name: /Step 3/ })).not.toBeInTheDocument();
  });

  it('is read-only without onSelect', () => {
    render(<Stepper steps={steps} current={2} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByLabelText('Step 3: Generate (current)')).toBeInTheDocument();
  });
});
