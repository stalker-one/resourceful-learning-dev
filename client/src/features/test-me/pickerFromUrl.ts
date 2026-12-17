import { EMPTY_PICKER, type PickerState } from './types';

/** A number from the URL, or nothing — a `topicId=abc` is not a topic. */
function number(params: URLSearchParams, name: string): number | undefined {
  const raw = params.get(name);
  if (!raw) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** What the learner's own profile says, for the parts a handoff URL may not carry. */
export type LearnerDefaults = { keyStage?: string; yearGroup?: string };

/**
 * The picker a URL asks for (#269).
 *
 * Revision Roulette spins, lands on a topic and sends the learner here with the curriculum
 * position in the query — `/test-me?keyStage=KS3&yearGroup=Year 7&subjectId=9&unitId=164&topicId=792`.
 * This read only `mode` and started from `EMPTY_PICKER`, so the spin chose a topic and then the
 * picker asked the learner to choose one, which is the one thing the spin was for.
 *
 * The roulette drops any part it has nothing for, and it does not need a year group to spin — so
 * a learner without one on their profile arrived here a field short, and a test cannot be made
 * without it. The profile fills the gaps (#282).
 */
export function pickerFromUrl(
  params: URLSearchParams,
  learner: LearnerDefaults = {},
): PickerState {
  if (params.get('mode') === 'weaknesses') return { ...EMPTY_PICKER, mode: 'weaknesses' };

  /*
   * A topic, or a whole unit (#1109).
   *
   * This returned `EMPTY_PICKER` for anything without a topic, so a link carrying only a unit —
   * which is now a complete request — threw away the key stage and subject with it and opened on
   * a blank picker.
   */
  const topicId = number(params, 'topicId');
  const unitId = number(params, 'unitId');
  if (!topicId && !unitId) return EMPTY_PICKER;

  const count = number(params, 'count');
  return {
    ...EMPTY_PICKER,
    // Everything above the topic too, or the cascade opens with a topic its own selects disown.
    curriculum: {
      keyStage: params.get('keyStage') || learner.keyStage || undefined,
      yearGroup: params.get('yearGroup') || learner.yearGroup || undefined,
      subjectId: number(params, 'subjectId'),
      unitId,
      topicId,
    },
    count: count === 10 ? 10 : EMPTY_PICKER.count,
  };
}

/** What a test needs before it can be asked for — the engine's `CurriculumRef`, in short. */
export function missingForATest(picker: PickerState): string[] {
  // Not the year group: the engine resolves that from the topic's place in the curriculum, so a
  // handoff that leaves it out still starts a test (#282). For a whole-unit test it asks the
  // same question of the unit, where the availability rows hang anyway (#1109).
  const { keyStage, subjectId, unitId, topicId } = picker.curriculum;
  return [
    ['a key stage', keyStage],
    ['a subject', subjectId],
    /*
     * A topic **or** a unit (#1109). Being tested on fractions should not mean picking one sixth
     * of fractions, and revising a whole unit is the normal case at the end of a half term.
     */
    ['a topic or a unit', topicId || unitId],
  ]
    .filter(([, value]) => !value)
    .map(([label]) => String(label));
}
