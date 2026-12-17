import { describe, expect, it } from 'vitest';
import { TOPIC_JOURNEY, XP_AWARDS, topicJourneyTotal } from './catalogue';

describe('XP award catalogue', () => {
  it('matches the official amounts', () => {
    const byKey = Object.fromEntries(XP_AWARDS.map((item) => [item.key, item]));
    expect(byKey['daily-streak'].xp).toBe(10);
    expect(byKey['sq-video'].xp).toBe(10);
    expect(byKey['sq-slides'].xp).toBe(10);
    expect(byKey['sq-worksheet'].xp).toBe(20);
    expect(byKey['sq-quiz'].xp).toBe(20);
    expect(byKey['sq-quiz'].bonusXp).toBe(10);
    expect(byKey['topic-complete'].xp).toBe(25);
    expect(byKey['unit-test'].xp).toBe(100);
    expect(byKey['test-me'].xp).toBe(15);
    expect(byKey.roulette.xp).toBe(20);
    expect(byKey.planner.xp).toBe(15);
  });

  it('totals a Skill Quest topic at 85 XP without the quiz bonus', () => {
    expect(TOPIC_JOURNEY).toHaveLength(5);
    expect(topicJourneyTotal()).toBe(85);
  });
});
