import type { RouletteResult } from '../../features/revision-roulette/types';

/** Keyed by the mock curriculum's subject ids, so a mocked spin matches the mocked picker. */
const RESULTS: Record<number, Omit<RouletteResult, 'task' | 'id' | 'status' | 'minutes'> & {
  kinds: RouletteResult['task']['kind'][];
}> = {
  12: {
    subjectId: 12,
    subjectName: 'Mathematics',
    unitId: 164,
    unitName: 'UNIT 4: Fractions',
    topicId: 792,
    topic: '2. Adding and subtracting fractions',
    didYouKnow: 'Fractions turn up in every recipe you have ever followed.',
    reason: 'You have not practised this one yet.',
    kinds: ['5 questions', 'solve a problem'],
  },
  5: {
    subjectId: 5,
    subjectName: 'Biology',
    unitId: 173,
    unitName: 'UNIT 1: Cells',
    topicId: 828,
    topic: '2. Observing cells with a light microscope',
    didYouKnow: 'Robert Hooke named cells after the rooms monks lived in.',
    reason: 'You have been getting this one wrong — worth another look.',
    kinds: ['5 questions', 'explain a concept'],
  },
};

const FALLBACK = RESULTS[12];

export function resultFor(subjectIds: number[], minutes: number, id = 'spin_1'): RouletteResult {
  const subjectId = subjectIds[0] ?? 12;
  const base = RESULTS[subjectId] ?? FALLBACK;
  const kind = minutes >= 20 ? base.kinds[1] ?? base.kinds[0] : base.kinds[0];
  const query = `keyStage=KS3&yearGroup=Year 7&subjectId=${base.subjectId}&unitId=${base.unitId}&topicId=${base.topicId}`;
  return {
    id,
    status: 'spun',
    minutes,
    subjectId: base.subjectId,
    subjectName: base.subjectName,
    unitId: base.unitId,
    unitName: base.unitName,
    topicId: base.topicId,
    topic: base.topic,
    didYouKnow: base.didYouKnow,
    reason: base.reason,
    task: {
      kind,
      minutes,
      activity: {
        type: minutes >= 20 ? 'worksheet' : 'test-me',
        ref: String(base.topicId),
        url: minutes >= 20 ? `/worksheets/new?${query}&minutes=20` : `/test-me?${query}`,
      },
      blurb: `${minutes} minutes on ${base.topic} — ${kind}.`,
    },
  };
}

