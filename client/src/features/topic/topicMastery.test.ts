import { describe, expect, it } from 'vitest';
import { TOPIC_PART_MIN_SECONDS } from '../../core/skill-quest/topicEngagement';
import { topicMasteryView } from './topicMastery';

const flags = { hasVideos: true, hasSlides: true, hasWorksheets: true };
const done = { seconds: TOPIC_PART_MIN_SECONDS, completed: false };

describe('topicMasteryView', () => {
  it('adds 25% per completed lesson section', () => {
    expect(topicMasteryView(
      { attempt: null, status: 'not_started' },
      { slides: done },
      flags,
    )).toEqual({ progress: 25, label: '25% toward mastery' });

    expect(topicMasteryView(
      { attempt: null, status: 'not_started' },
      {
        requiredParts: ['video', 'slides', 'worksheet'],
        video: done,
        slides: done,
      },
      flags,
    )).toEqual({ progress: 50, label: '50% toward mastery' });
  });

  it('reaches 100% when the quiz is scored 100%', () => {
    expect(topicMasteryView({ attempt: { scorePct: 100 }, status: 'champion' }, {}, flags)).toEqual({
      progress: 100,
      label: 'Sub unit complete',
    });
  });

  it('prompts for a perfect quiz when lessons are done', () => {
    expect(topicMasteryView(
      { attempt: null, status: 'not_started' },
      {
        requiredParts: ['video', 'slides', 'worksheet'],
        video: done,
        slides: done,
        worksheet: done,
      },
      flags,
    )).toEqual({ progress: 75, label: 'Finish the quiz for 100%' });
  });

  it('counts a section marked complete with no timer', () => {
    expect(topicMasteryView(
      { attempt: null, status: 'not_started' },
      { slides: { seconds: 0, completed: true } },
      flags,
    )).toEqual({ progress: 25, label: '25% toward mastery' });
  });

  it('starts at not yet tested with no progress', () => {
    expect(topicMasteryView({ attempt: null, status: 'not_started' }, {}, flags)).toEqual({
      progress: 0,
      label: 'Not yet tested',
    });
  });
});
