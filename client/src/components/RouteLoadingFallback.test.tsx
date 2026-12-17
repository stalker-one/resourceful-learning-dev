/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LOADING_MESSAGES } from './AppLoadingScreen';
import { RouteLoadingFallback } from './RouteLoadingFallback';

describe('RouteLoadingFallback', () => {
  it('uses the branded section loader', () => {
    render(<RouteLoadingFallback />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(screen.getByText(LOADING_MESSAGES[0])).toBeInTheDocument();
  });
});
