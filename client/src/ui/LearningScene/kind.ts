/**
 * Which world a deck is studied in (#972).
 *
 * The subject decides the props on the screen — number blocks for maths, glassware for chemistry,
 * a globe for geography — and `ui/subjectTone` decides the colour, so a Biology deck is the same
 * green here as its tag on the deck list and its card in every other tool.
 *
 * Matched on what the name *contains*, because the Resource Hub names its subjects freely:
 * "Combined Science", "Maths (Higher)", "English Literature". The order matters — Biology,
 * Chemistry and Physics are tested before the catch-all `science`, or all three would be flasks.
 */

export type SceneKind =
  | 'maths'
  | 'biology'
  | 'chemistry'
  | 'physics'
  | 'science'
  | 'english'
  | 'languages'
  | 'geography'
  | 'history'
  | 'computing'
  | 'arts'
  | 'general';

const KINDS: Array<[RegExp, SceneKind]> = [
  [/math|numera|arithmetic/i, 'maths'],
  [/biolog|living|habitat|plant|animal/i, 'biology'],
  [/chem/i, 'chemistry'],
  [/physic|forces|electric/i, 'physics'],
  [/science/i, 'science'],
  [/french|spanish|german|mfl|\bmandarin\b|\blatin\b/i, 'languages'],
  [/english|literac|reading|phonic|spelling|grammar|writing|literature/i, 'english'],
  [/geograph|\bmaps?\b/i, 'geography'],
  [/histor/i, 'history'],
  [/comput|technolog|coding|\bict\b/i, 'computing'],
  [/\bart\b|design|drama|music/i, 'arts'],
];

export function sceneKind(subject: string | undefined | null): SceneKind {
  const name = subject || '';
  return KINDS.find(([pattern]) => pattern.test(name))?.[1] ?? 'general';
}

/** A short word for the signpost, when the subject's own name is too long to paint on a board. */
export function signLabel(subject: string | undefined | null): string {
  const name = (subject || '').trim();
  if (!name) return 'Revision';
  const first = name.split(/[\s(–—-]+/)[0] ?? name;
  return first.length > 11 ? first.slice(0, 10) : first;
}
