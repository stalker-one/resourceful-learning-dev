/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildLessonOverviewCandidates, LessonOverviewPreview } from './LessonOverviewPreview';

vi.mock('../../../utils/api.js', () => ({
  resolveAssetUrl: (url: string) => (url ? `resolved:${url}` : ''),
}));

vi.mock('../../../utils/googleSlides.js', () => ({
  getGoogleSlidesThumbnailUrls: (url: string) =>
    (url ? [`https://docs.google.com/thumbnail?id=slide-from-${url}`] : []),
}));

describe('buildLessonOverviewCandidates', () => {
  it('puts the PowerPoint / Slides first-frame ahead of a manual overview image', () => {
    expect(
      buildLessonOverviewCandidates(
        '/images/brand-overview.png',
        'https://docs.google.com/presentation/d/abc123/edit',
      ),
    ).toEqual([
      'https://docs.google.com/thumbnail?id=slide-from-https://docs.google.com/presentation/d/abc123/edit',
      'resolved:/images/brand-overview.png',
    ]);
  });

  it('falls back to the manual overview when there are no slides', () => {
    expect(buildLessonOverviewCandidates('/images/brand-overview.png', '')).toEqual([
      'resolved:/images/brand-overview.png',
    ]);
  });
});

describe('LessonOverviewPreview', () => {
  it('renders the slide thumbnail first so brand overview art does not win', () => {
    render(
      <LessonOverviewPreview
        manualUrl="/images/brand-overview.png"
        slideUrl="https://docs.google.com/presentation/d/abc123/edit"
        topicName="Listening for environmental sounds"
      />,
    );
    const img = screen.getByRole('img', { name: /Listening for environmental sounds lesson preview/i });
    expect(img).toHaveAttribute(
      'src',
      'https://docs.google.com/thumbnail?id=slide-from-https://docs.google.com/presentation/d/abc123/edit',
    );
  });
});
