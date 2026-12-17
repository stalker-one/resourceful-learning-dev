import { describe, expect, it } from 'vitest';
import { buildSkillQuestReturnPath, SKILL_QUEST_BOARD_HASH } from './skillQuestReturnPath';

describe('buildSkillQuestReturnPath', () => {
  it('sets view=skillquest on packs and preserves grade/subject/unit', () => {
    expect(buildSkillQuestReturnPath({
      returnTo: '/packs?foo=1',
      gradeId: 'g1',
      keyStageId: 'ks3',
      subjectId: 's1',
      unitId: 'u1',
    })).toBe(`/packs?foo=1&view=skillquest&grade=g1&keyStage=ks3&subject=s1&unit=u1#${SKILL_QUEST_BOARD_HASH}`);
  });

  it('defaults to /packs when returnTo is empty', () => {
    expect(buildSkillQuestReturnPath({})).toBe(`/packs?view=skillquest#${SKILL_QUEST_BOARD_HASH}`);
  });

  it('does not force view=skillquest off packs', () => {
    expect(buildSkillQuestReturnPath({
      returnTo: '/skill-quest',
      gradeId: 'g1',
    })).toBe(`/skill-quest?grade=g1#${SKILL_QUEST_BOARD_HASH}`);
  });

  it('drops a stale key stage when only the grade is known', () => {
    expect(buildSkillQuestReturnPath({
      returnTo: '/skill-quest?keyStage=gcse-id',
      gradeId: 'year4',
    })).toBe(`/skill-quest?grade=year4#${SKILL_QUEST_BOARD_HASH}`);
  });

  it('drops a stale year query so Back keeps the browsed grade (#769)', () => {
    expect(buildSkillQuestReturnPath({
      returnTo: '/packs?view=skillquest&year=Year+5&keyStage=ks2',
      gradeId: 'year4',
      keyStageId: 'ks2',
      yearName: 'Year 4',
    })).toBe(`/packs?view=skillquest&year=Year+4&keyStage=ks2&grade=year4#${SKILL_QUEST_BOARD_HASH}`);

    expect(buildSkillQuestReturnPath({
      returnTo: '/skill-quest?year=Year+5&grade=old',
      gradeId: 'year4',
    })).toBe(`/skill-quest?grade=year4#${SKILL_QUEST_BOARD_HASH}`);
  });

  it('always anchors on the Skill Quest board so Back skips hub banners', () => {
    expect(buildSkillQuestReturnPath({
      returnTo: '/skill-quest?grade=g1#elsewhere',
      subjectId: 's1',
      unitId: 'u1',
    })).toBe(`/skill-quest?grade=g1&subject=s1&unit=u1#${SKILL_QUEST_BOARD_HASH}`);
  });
});
