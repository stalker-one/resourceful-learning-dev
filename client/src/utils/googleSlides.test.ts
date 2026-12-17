import { describe, expect, it } from 'vitest';
import { buildGoogleSlidesEmbedUrl, extractGooglePresentationRef } from './googleSlides.js';

describe('extractGooglePresentationRef', () => {
  it('reads edit, published and Drive links', () => {
    expect(extractGooglePresentationRef('https://docs.google.com/presentation/d/abc123/edit#slide=id.p')).toEqual({
      mode: 'file',
      id: 'abc123',
    });
    expect(extractGooglePresentationRef('https://docs.google.com/presentation/d/e/2PACX-xyz/pub')).toEqual({
      mode: 'publish',
      id: '2PACX-xyz',
    });
    expect(extractGooglePresentationRef('drive.google.com/file/d/drive99/view')).toEqual({ mode: 'file', id: 'drive99' });
    expect(extractGooglePresentationRef('https://example.com/deck.pptx')).toBeNull();
  });
});

describe('buildGoogleSlidesEmbedUrl', () => {
  it('uses /preview for link-shared decks', () => {
    expect(buildGoogleSlidesEmbedUrl('https://docs.google.com/presentation/d/abc123/edit')).toBe(
      'https://docs.google.com/presentation/d/abc123/preview',
    );
  });

  it('keeps the navigation bar on published decks (no rm=minimal) so phones can change slide', () => {
    const src = buildGoogleSlidesEmbedUrl('https://docs.google.com/presentation/d/e/2PACX-xyz/pub?start=false');
    expect(src.startsWith('https://docs.google.com/presentation/d/e/2PACX-xyz/embed?')).toBe(true);
    expect(src).not.toContain('rm=minimal');
    expect(src).toContain('start=false');
  });

  it('returns an empty string for anything that is not a Google deck', () => {
    expect(buildGoogleSlidesEmbedUrl('')).toBe('');
    expect(buildGoogleSlidesEmbedUrl('https://example.com/deck.pptx')).toBe('');
  });
});
