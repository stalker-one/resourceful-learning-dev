import { afterEach, describe, expect, it } from 'vitest';
import { readRecent, recentStorageKey, rememberRecent } from './recent';

/** The shortcut row back to what you were just doing (#272). */

const LEARNER = 'learner-a';

afterEach(() => localStorage.removeItem(recentStorageKey(LEARNER)));

function remember(topicId: number, topic: string, learnerId = LEARNER) {
  return rememberRecent(
    { keyStage: 'KS2', subjectId: 1, topicId },
    { subject: 'Maths', topic },
    learnerId,
  );
}

describe('recently used topics', () => {
  it('keeps the two most recent, newest first', () => {
    remember(1, 'Recognising 2D shapes');
    remember(2, 'Simplifying fractions');
    remember(3, 'Column addition');

    const kept = readRecent(LEARNER);
    expect(kept.map((item) => item.topic)).toEqual(['Column addition', 'Simplifying fractions']);
  });

  it('moves a topic you pick again back to the front rather than repeating it', () => {
    remember(1, 'Recognising 2D shapes');
    remember(2, 'Simplifying fractions');
    remember(1, 'Recognising 2D shapes');

    const kept = readRecent(LEARNER);
    expect(kept.map((item) => item.topicId)).toEqual([1, 2]);
  });

  it('caps a longer list that was stored before the limit came down', () => {
    const five = Array.from({ length: 5 }, (_, i) => ({ topicId: i, label: `Topic ${i}` }));
    localStorage.setItem(recentStorageKey(LEARNER), JSON.stringify(five));
    expect(readRecent(LEARNER)).toHaveLength(2);
  });

  it('has nothing to show before anything is picked', () => {
    expect(readRecent(LEARNER)).toEqual([]);
  });

  it('does not remember a part-made choice', () => {
    rememberRecent({ keyStage: 'KS2', subjectId: 1 }, { subject: 'Maths' }, LEARNER);
    expect(readRecent(LEARNER)).toEqual([]);
  });

  it('keeps each learner recent list separate', () => {
    remember(1, 'Adding', 'parent-user');
    remember(2, 'Fractions', 'child-user');
    expect(readRecent('parent-user').map((item) => item.topic)).toEqual(['Adding']);
    expect(readRecent('child-user').map((item) => item.topic)).toEqual(['Fractions']);
    localStorage.removeItem(recentStorageKey('parent-user'));
    localStorage.removeItem(recentStorageKey('child-user'));
  });
});
