import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LowerYearsBanner } from './LowerYearsBanner';

describe('LowerYearsBanner', () => {
  it('opens Year 3 on the KS2 adventure strip with a readable copy wash', () => {
    const { container } = render(<LowerYearsBanner gradeName="Year 3" keyStage="KS2" />);

    expect(screen.getByRole('heading', { level: 1, name: /Learn,\s*Practise and Achieve/ })).toBeVisible();
    expect(screen.getByText('KEY STAGE 2 LEARNING HUB')).toBeVisible();
    expect(screen.getByText(/Years 3, 4, 5 and 6/)).toBeVisible();
    expect(screen.getByText('Discover new topics')).toBeVisible();
    expect(document.querySelector('img[src="/images/ks2-banner.png"]')).not.toBeNull();
    expect(container.querySelector('header')?.className).toMatch(/ks2/);
  });

  it('opens Year 7 on the KS3 classroom portal banner', () => {
    render(<LowerYearsBanner gradeName="Year 7" keyStage="KS3" />);

    expect(screen.getByRole('heading', { level: 1, name: /Learn,\s*Practise and Achieve/ })).toBeVisible();
    expect(screen.getByText('KEY STAGE 3 LEARNING HUB')).toBeVisible();
    expect(screen.getByText(/Years 7, 8 and 9/)).toBeVisible();
    expect(document.querySelector('img[src="/images/ks3-banner.jpeg"]')).not.toBeNull();
    expect(document.querySelector('img[src="/images/ks2-banner.png"]')).toBeNull();
  });
});
