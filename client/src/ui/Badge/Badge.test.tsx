import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge, StatusBadge } from './Badge';

describe('Badge', () => {
  it('renders text with a tone class', () => {
    render(<Badge tone="success" dot>Keep it fresh</Badge>);
    expect(screen.getByText('Keep it fresh').className).toContain('success');
  });

  it('maps learning statuses to labels', () => {
    render(<StatusBadge status="needs_attention" />);
    expect(screen.getByText('Needs attention').className).toContain('danger');
  });
});
