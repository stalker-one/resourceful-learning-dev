import { describe, expect, it } from 'vitest';
import {
  isTopicEngagementComplete,
  requiredTopicParts,
  topicCountsTowardUnitProgress,
  topicPartMinTimeLabel,
  unsatisfiedTopicParts,
  TOPIC_PART_MIN_SECONDS,
  type TopicEngagementRecord,
} from './topicEngagement';

describe('topicEngagement', () => {
  it('formats the minimum time for learners', () => {
    expect(TOPIC_PART_MIN_SECONDS).toBe(90);
    expect(topicPartMinTimeLabel()).toBe('1 min 30 sec');
  });

  it('requires every listed lesson part before the topic quiz', () => {
    const flags = { hasVideos: true, hasSlides: true, hasWorksheets: true };
    expect(requiredTopicParts(flags)).toEqual(['video', 'slides', 'worksheet']);
    expect(isTopicEngagementComplete({}, flags)).toBe(false);
    expect(isTopicEngagementComplete({
      requiredParts: ['video', 'slides', 'worksheet'],
      video: { seconds: TOPIC_PART_MIN_SECONDS, completed: false },
      slides: { seconds: 0, completed: true },
      worksheet: { seconds: 10, completed: false },
    }, flags)).toBe(false);
    expect(isTopicEngagementComplete({
      requiredParts: ['video', 'slides', 'worksheet'],
      video: { seconds: TOPIC_PART_MIN_SECONDS, completed: false },
      slides: { seconds: TOPIC_PART_MIN_SECONDS, completed: true },
      worksheet: { seconds: TOPIC_PART_MIN_SECONDS, completed: true },
    }, flags)).toBe(true);
  });

  it('treats Mark complete as enough even without the timer', () => {
    const flags = { hasVideos: true, hasSlides: true, hasWorksheets: false };
    const record: TopicEngagementRecord = {
      requiredParts: ['video', 'slides'],
      video: { seconds: 0, completed: true },
      slides: { seconds: 12, completed: false },
    };
    expect(isTopicEngagementComplete(record, flags)).toBe(false);
    expect(unsatisfiedTopicParts(record, flags)).toEqual(['slides']);
    expect(isTopicEngagementComplete({
      ...record,
      slides: { seconds: 12, completed: true },
    }, flags)).toBe(true);
  });

  it('counts a topic toward unit progress from quiz mastery alone', () => {
    const flags = { hasVideos: true, hasSlides: false, hasWorksheets: false };
    const engaged = { video: { seconds: TOPIC_PART_MIN_SECONDS, completed: false } };
    expect(topicCountsTowardUnitProgress('learning', engaged, flags)).toBe(false);
    expect(topicCountsTowardUnitProgress('stronger', {}, flags)).toBe(true);
    expect(topicCountsTowardUnitProgress('stronger', engaged, flags)).toBe(true);
    expect(topicCountsTowardUnitProgress('champion', engaged, flags)).toBe(true);
  });
});
