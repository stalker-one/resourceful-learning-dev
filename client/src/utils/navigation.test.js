// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest';
import { getReturnPath } from './navigation.js';
import { saveProfile } from './profile.js';
import { SKILL_QUEST_BOARD_HASH } from './skillQuestReturnPath';

describe('getReturnPath', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('prefers returnTo with grade on the Skill Quest hub', () => {
    const path = getReturnPath({
      state: { returnTo: `/packs?view=skillquest&grade=y1#${SKILL_QUEST_BOARD_HASH}` },
    });
    expect(path).toBe(`/packs?view=skillquest&grade=y1#${SKILL_QUEST_BOARD_HASH}`);
  });

  it('keeps a topic path so Back returns one page, not the hub', () => {
    saveProfile({
      lastActivity: {
        gradeId: 'year4-id',
        keyStageId: 'gcse-id',
        subjectId: 'maths-id',
        unitId: 'unit-1',
      },
    });
    const path = getReturnPath({
      state: { from: '/skill-quest/topic/abc123' },
    });
    expect(path).toBe('/skill-quest/topic/abc123');
  });
});
