import { describe, expect, it } from 'vitest';
import {
  findSubjectInList,
  isEnglishComingSoon,
  partitionUnitTopics,
  pickSubjectToRestore,
  pickUnitToRestore,
  topicListState,
} from './utils';

describe('partitionUnitTopics', () => {
  const nine = Array.from({ length: 9 }, (_, i) => ({ id: `t${i + 1}`, name: `Topic ${i + 1}` }));

  it('keeps every skill as a learning topic when a unit quiz exists', () => {
    const { learningTopics, finalTestTopic } = partitionUnitTopics(nine, true);
    expect(learningTopics).toHaveLength(9);
    expect(finalTestTopic).toBeNull();
  });

  it('peels the last skill as the final test when there is no unit quiz', () => {
    const { learningTopics, finalTestTopic } = partitionUnitTopics(nine, false);
    expect(learningTopics).toHaveLength(8);
    expect(finalTestTopic?.id).toBe('t9');
  });
});

describe('topicListState', () => {
  it('returns loading', () => {
    expect(topicListState({ loading: true, skills: [] })).toBe('loading');
  });

  it('keeps ready while refreshing so the panel does not flicker (#914)', () => {
    expect(topicListState({ loading: true, skills: [{ id: '1' }] })).toBe('ready');
  });

  it('returns empty when there are no skills', () => {
    expect(topicListState({ loading: false, skills: [] })).toBe('empty');
  });

  it('returns error before empty', () => {
    expect(topicListState({ loading: false, error: 'Unable to load', skills: [] })).toBe('error');
  });

  it('returns ready when skills exist', () => {
    expect(topicListState({ loading: false, skills: [{ id: '1' }] })).toBe('ready');
  });
});

describe('isEnglishComingSoon', () => {
  const english = { id: 'e', key: 'english', name: 'English' };
  const maths = { id: 'm', key: 'maths', name: 'Maths' };

  it('never gates English — every year and key stage is open (#912)', () => {
    for (const [stage, year] of [
      ['KS1', 'Year 2'],
      ['KS2', 'Year 4'],
      ['KS2', 'Year 5'],
      ['GCSE', 'Year 10'],
      ['GCSE', 'Year 11'],
      ['GCSE', 'Year 12'],
      ['GCSE', 'Year 13'],
      ['EYFS', 'Reception'],
      ['KS1', 'Year 1'],
      ['KS2', 'Year 3'],
      ['KS3', 'Year 7'],
      ['KS3', 'Year 8'],
      ['KS3', 'Year 9'],
    ] as const) {
      expect(isEnglishComingSoon(english, stage, year)).toBe(false);
    }
  });

  it('never gates Maths or Science', () => {
    expect(isEnglishComingSoon(maths, 'KS2', 'Year 5')).toBe(false);
    expect(isEnglishComingSoon({ key: 'science', name: 'Science' }, 'KS2', 'Year 5')).toBe(false);
  });
});

describe('pickSubjectToRestore', () => {
  const maths = { id: 'm1', key: 'maths', name: 'Maths', unitObjs: [{ id: 'u-math' }] };
  const english = { id: 'e1', key: 'english', name: 'English', unitObjs: [{ id: 'u-eng' }] };
  const list = [maths, english];
  const open = () => true;

  it('keeps the URL English subject on Back instead of falling through to Maths', () => {
    expect(pickSubjectToRestore(list, { urlSubjectId: 'e1' }, open)?.id).toBe('e1');
  });

  it('prefers last subject key over a stale Maths unit hint', () => {
    expect(pickSubjectToRestore(list, {
      lastSubjectKey: 'english',
      lastUnitId: 'u-math',
    }, open)?.id).toBe('e1');
  });

  it('skips a closed subject and uses the next open one', () => {
    expect(pickSubjectToRestore(list, { urlSubjectId: 'e1' }, (s) => s.key !== 'english')?.id).toBe('m1');
  });
});

describe('findSubjectInList', () => {
  const list = [
    { id: 's1', key: 'maths', name: 'Maths', unitObjs: [{ id: 'u1', name: 'Unit 1' }] },
    { id: 's2', key: 'english', name: 'English', unitObjs: [{ id: 'u2', name: 'Unit 2' }] },
  ];

  it('matches subject id', () => {
    expect(findSubjectInList(list, { subjectId: 's2' })?.key).toBe('english');
  });

  it('matches unit id when subject id is missing', () => {
    expect(findSubjectInList(list, { unitId: 'u1' })?.id).toBe('s1');
  });
});

describe('pickUnitToRestore', () => {
  const units = [
    { id: 'u1', name: 'Unit 1' },
    { id: 'u4', name: 'Unit 4' },
    { id: 'u5', name: 'Unit 5' },
  ];

  it('prefers the URL unit over the first unit (#800)', () => {
    expect(pickUnitToRestore(units, { urlUnitId: 'u5' })?.id).toBe('u5');
  });

  it('falls back to last activity then the first unit', () => {
    expect(pickUnitToRestore(units, { lastUnitId: 'u4' })?.id).toBe('u4');
    expect(pickUnitToRestore(units, {})?.id).toBe('u1');
  });
});
