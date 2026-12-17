import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { GcseHubBanners } from './GcseHubBanners';

describe('GcseHubBanners', () => {
  it('shows both GCSE strips and a Start now link into the English hub', () => {
    render(
      <MemoryRouter>
        <GcseHubBanners />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: /Your GCSE Success/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /English, Made Clear/ })).toBeVisible();
    const main = document.querySelector('img[src="/images/gcse-left-text-bnr.png"]');
    const english = document.querySelector('img[src="/images/gcse-english-banner.png"]');
    expect(main).not.toBeNull();
    expect(english).not.toBeNull();
    expect(main?.parentElement?.className).toMatch(/media/);
    expect(english?.parentElement?.className).toMatch(/media/);
    expect(screen.getByRole('link', { name: 'Start now' })).toHaveAttribute('href', '/english-hub');
  });
});
