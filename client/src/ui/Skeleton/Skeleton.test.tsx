import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Skeleton, SkeletonGroup, SkeletonList, SkeletonText } from './Skeleton';

describe('Skeleton', () => {
  it('hides placeholders from assistive tech and announces the group once', () => {
    render(
      <SkeletonGroup label="Loading worksheets">
        <SkeletonText lines={2} />
        <Skeleton variant="circle" />
      </SkeletonGroup>,
    );
    const group = screen.getByRole('status', { name: 'Loading worksheets' });
    expect(group).toHaveAttribute('aria-busy', 'true');
    expect(group.querySelectorAll('[aria-hidden="true"]')).toHaveLength(3);
  });

  it('renders the requested number of cards', () => {
    const { container } = render(<SkeletonList count={4} />);
    expect(container.querySelectorAll('[class*="card"]')).toHaveLength(4);
  });
});
