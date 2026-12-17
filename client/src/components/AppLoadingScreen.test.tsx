import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppLoadingScreen, LOADING_MESSAGES } from './AppLoadingScreen';

describe('AppLoadingScreen', () => {
  it('shows the loading bar without the year banner', () => {
    render(<AppLoadingScreen />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(screen.getByText(LOADING_MESSAGES[0])).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });

  it('fits inside a page as the section variant', () => {
    const { container } = render(<AppLoadingScreen variant="section" />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(container.firstElementChild?.className).toMatch(/section/);
  });
});
