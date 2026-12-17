import type { ImportableSection } from '../../content/templates';

/** Where each study page shows on the learner site (the final quiz has its own page, #997). */
export const LEARNER_PATH: Record<ImportableSection, string> = {
  'act-by-act': 'act-by-act',
  characters: 'characters',
  themes: 'themes',
  context: 'context',
  quotations: 'quotations',
  'essay-plans': 'essay-plans',
  'final-quiz': 'final-quiz',
};

/** How much a section holds, in the words an admin checks it by: "8 themes · 3 practice". */
export function summary(data: Record<string, unknown> | null): string {
  if (!data) return '';
  const counts = Object.entries(data)
    .filter(([, v]) => Array.isArray(v) && v.length > 0)
    .map(([k, v]) => `${(v as unknown[]).length} ${k}`);
  const quiz = data.quiz as { questions?: unknown[] } | undefined;
  if (quiz && Array.isArray(quiz.questions)) counts.push(`${quiz.questions.length} questions`);
  return counts.join(' · ');
}
