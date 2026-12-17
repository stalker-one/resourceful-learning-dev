import { describe, expect, it } from 'vitest';
import { inferTopicResourceKind } from './utils';

describe('inferTopicResourceKind', () => {
  it('treats PowerPoint uploads and links as slides', () => {
    expect(inferTopicResourceKind({ type: 'powerpoint', url: 'https://cdn.example/unit1.pptx' })).toBe('slides');
    expect(inferTopicResourceKind({ url: 'https://cdn.example/deck.ppt' })).toBe('slides');
    expect(
      inferTopicResourceKind({ url: 'https://docs.google.com/presentation/d/abc/edit' }),
    ).toBe('slides');
  });

  it('still classifies videos and worksheets', () => {
    expect(inferTopicResourceKind({ type: 'video', url: 'https://youtu.be/abc' })).toBe('video');
    expect(inferTopicResourceKind({ type: 'worksheet', url: 'https://cdn.example/sheet.pdf' })).toBe(
      'worksheet',
    );
  });
});
