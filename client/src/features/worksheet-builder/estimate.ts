import type { WorksheetDifficulty, WorksheetDraft } from './types';

export function resolvedMinutes(draft: Pick<WorksheetDraft, 'lengthMinutes' | 'customMinutes'>): number {
  return draft.lengthMinutes === 'custom' ? Math.max(5, draft.customMinutes || 5) : draft.lengthMinutes;
}

/** ~12 questions for a 20-minute mixed worksheet. */
export function estimateQuestions(
  minutes: number,
  difficulty: WorksheetDifficulty = 'mixed',
): number {
  const perMinute = difficulty === 'higher' ? 0.5 : difficulty === 'foundation' ? 0.7 : 0.6;
  return Math.max(4, Math.round(minutes * perMinute));
}

/**
 * A unit is enough; a topic narrows it (#1106).
 *
 * This demanded a topic, which meant a teacher who wanted a worksheet on fractions had to pick
 * one sixth of fractions and then do it again five times. The unit is a real answer to "what is
 * it about" — the same rule Flashcards has always used.
 */
/**
 * A unit is enough; a topic narrows it (#1109).
 *
 * #1106 relaxed this before the engine could serve it, and the form failed at the last step with
 * "Curriculum is incomplete"; #1108 put the topic back. The engine builds from a unit now — its
 * name is what the sheet is about and its topics' objectives are the syllabus — so the gate can
 * ask for what a teacher actually means.
 *
 * Either will do, because a draft saved in `sessionStorage` before #1106 holds a topic with no
 * unit, and coming back to a step you cannot leave is its own bug.
 */
export function canContinueFromContent(draft: WorksheetDraft): boolean {
  return draft.curriculum.unitId != null || draft.curriculum.topicId != null;
}

export function canContinueFromOptions(draft: WorksheetDraft): boolean {
  return Boolean(resolvedMinutes(draft) >= 5 && draft.difficulty && draft.questionStyle);
}
