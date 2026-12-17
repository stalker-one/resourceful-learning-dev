/**
 * The colour a subject wears, anywhere in the product (#320).
 *
 * Every tool had its own copy of this map — the worksheet builder, Test Me and the Roulette each
 * matched "biolog" to green in their own file — and every selected card glowed the same blue
 * whatever it was about. One list, one answer, so Biology is the same green in all three tools
 * and a chosen card takes its subject's colour rather than the one house blue.
 *
 * Matched on what a name contains, because the hub names its subjects freely.
 */
export type Tone = 'blue' | 'green' | 'amber' | 'violet' | 'rose' | 'teal';

export const TONES: readonly Tone[] = ['blue', 'green', 'amber', 'violet', 'rose', 'teal'];

const SUBJECTS: Array<[RegExp, Tone]> = [
  [/math/i, 'blue'],
  [/biolog/i, 'green'],
  [/chem/i, 'rose'],
  [/physic/i, 'violet'],
  [/science/i, 'green'],
  [/geograph/i, 'teal'],
  [/histor/i, 'amber'],
  [/english|language|literac|writing|reading/i, 'violet'],
  [/comput|technolog|coding/i, 'teal'],
  [/art|music|drama/i, 'rose'],
];

/** The tone for a subject's name, or `null` when nothing matches. */
export function subjectTone(name: string | undefined | null): Tone | null {
  if (!name) return null;
  return SUBJECTS.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}

/**
 * A stable colour for anything that has no subject — a key stage, a unit, a question style.
 *
 * Stable, not random: the same label is the same colour on every render and on every machine, so
 * a card does not change colour when the list reorders or the page reloads. The team asked for
 * variety rather than a page of identical blue, and variety is what a spread of six gives;
 * randomness would only give flicker.
 */
export function stableTone(key: string): Tone {
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }
  return TONES[hash % TONES.length]!;
}

/** The subject's colour where there is one, else a stable colour for this label. */
export function toneFor(name: string | undefined | null, fallbackKey?: string): Tone {
  return subjectTone(name) ?? stableTone(fallbackKey ?? name ?? '');
}
