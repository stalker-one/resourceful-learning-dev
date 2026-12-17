import type { StageSlug } from '../../core/keyStage/stage';

/**
 * The painted background for a key stage and a subject (#1021, #1029).
 *
 * Drawn by the team and committed as static files — never generated at runtime, because a
 * background belongs to a key stage and a subject rather than to a learner or a deck.
 *
 * **Every key stage has every subject.** Where nobody drew a stage's own version — there is no
 * KS1 chemistry background — the shared secondary set's picture of *that subject* is used
 * instead. Subject fidelity beats stage fidelity: a chemistry deck should look like chemistry at
 * every age, and the alternative is what put a lab-coat-and-ladybird KS1 science scene behind a
 * KS3 chemistry card.
 */

export type SceneSubject =
  | 'maths'
  | 'english'
  | 'science'
  | 'biology'
  | 'chemistry'
  | 'physics'
  | 'general';

/** Every subject, for every stage. `public/images/scenes` holds all 28. */
export const SCENE_SUBJECTS: SceneSubject[] = [
  'maths',
  'english',
  'science',
  'biology',
  'chemistry',
  'physics',
  'general',
];

export const SCENE_STAGES: StageSlug[] = ['ks1', 'ks2', 'ks3', 'gcse'];

/*
 * Most specific first. "Combined Science" must not match before "Biology" does, and the separate
 * sciences must be tried before the word "science" catches them all.
 */
const SUBJECTS: [RegExp, SceneSubject][] = [
  [/biolog/i, 'biology'],
  [/chemist/i, 'chemistry'],
  [/physic/i, 'physics'],
  [/science|nature/i, 'science'],
  [/math|number|algebra|geometry|arithmetic|statistic/i, 'maths'],
  [/english|literacy|phonics|reading|writing|spelling|vocabular|language|literature/i, 'english'],
];

/** What this subject is, as the scene set names it. */
export function sceneSubject(subject: string | undefined | null): SceneSubject {
  const name = subject ?? '';
  return SUBJECTS.find(([pattern]) => pattern.test(name))?.[1] ?? 'general';
}

/**
 * The file to load.
 *
 * Always a path that exists, and always the right *subject* — only a name the matcher has never
 * met falls back, and it falls back to `general` rather than to somebody else's subject.
 */
export function sceneImage(stage: StageSlug, subject: string | undefined | null): string {
  const known = SCENE_STAGES.includes(stage) ? stage : 'ks2';
  return `/images/scenes/${known}-${sceneSubject(subject)}.jpg`;
}
