import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProgressBar } from './ProgressBar';

describe('ProgressBar', () => {
  it('exposes the value through ARIA and clamps out-of-range numbers', () => {
    render(<ProgressBar value={140} label="Generating" showValue />);
    const bar = screen.getByRole('progressbar', { name: 'Generating' });
    expect(bar).toHaveAttribute('aria-valuenow', '100');
    expect(bar).toHaveAttribute('aria-valuetext', '100%');
  });

  it('is indeterminate without a value', () => {
    render(<ProgressBar label="Working" />);
    const bar = screen.getByRole('progressbar');
    expect(bar).not.toHaveAttribute('aria-valuenow');
    expect(bar.className).toContain('indeterminate');
  });
});
