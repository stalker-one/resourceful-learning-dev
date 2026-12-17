import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DurationPicker from './DurationPicker.jsx';

describe('DurationPicker', () => {
  it('lists exam-length options and marks 60 minutes as suggested', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DurationPicker value={60} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: /60 min/i }));
    expect(screen.getByRole('option', { name: /60 min/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByText(/Suggested/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('option', { name: /90 min/i })).toBeVisible();
    expect(screen.getByRole('option', { name: /120 min/i })).toBeVisible();
    expect(screen.getByRole('option', { name: /Custom/i })).toBeVisible();

    await user.click(screen.getByRole('option', { name: /90 min/i }));
    expect(onChange).toHaveBeenCalledWith(90);
  });
});
