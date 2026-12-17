import type { EssayPlan, Quiz, QuizQuestion } from '../../types';

/**
 * The Essay Skills Quiz (#1031), written from the essay plans themselves — no model, nothing to
 * upload: the plans already hold the right answers (each question's thesis, the quotation behind
 * each point, the strongest version of a paragraph, the argument the plan recommends) and every
 * other plan supplies believable wrong ones.
 *
 * Deterministic: the same plans give the same quiz, so a learner who tries again sees the same
 * questions in the same order (only their answers change).
 */

export type EssayForQuiz = Partial<Pick<EssayPlan, 'key' | 'title' | 'question' | 'thesis' | 'paragraphs' | 'paragraph' | 'understand'>>;

/** Questions in one sitting: enough to practise, short enough to finish. */
export const ESSAY_QUIZ_LENGTH = 10;

const LETTERS = ['a', 'b', 'c', 'd'];

function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A stable shuffle keyed on `seed`. */
function shuffled<T>(items: T[], seed: string): T[] {
  return items
    .map((item, i) => ({ item, rank: hash(`${seed}:${i}`) }))
    .sort((a, b) => a.rank - b.rank)
    .map((row) => row.item);
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Up to three wrong answers from `pool`, never the right one or a repeat. */
function distractors(right: string, pool: string[], seed: string): string[] {
  const seen = new Set([right.toLowerCase()]);
  const out: string[] = [];
  for (const candidate of shuffled(pool, seed)) {
    const key = candidate.toLowerCase();
    if (!candidate || seen.has(key)) continue;
    seen.add(key);
    out.push(candidate);
    if (out.length === 3) break;
  }
  return out;
}

function question(
  id: string,
  tag: string,
  prompt: string,
  right: string,
  wrong: string[],
  explanation: string,
  takeaway?: string,
): QuizQuestion | null {
  if (!right || wrong.length === 0) return null;
  const labels = shuffled([right, ...wrong], id);
  const options = labels.map((label, i) => ({ id: LETTERS[i]!, label }));
  return {
    id,
    tag,
    prompt,
    options,
    answerId: options[labels.indexOf(right)]!.id,
    explanation,
    ...(takeaway ? { takeaway } : {}),
  };
}

export function buildEssayQuiz(essays: EssayForQuiz[], subject: string): Quiz | null {
  const plans = essays.filter((e) => clean(e.key));
  const theses = plans.map((e) => clean(e.thesis)).filter(Boolean);
  const evidence = plans.flatMap((e) => (e.paragraphs ?? []).map((p) => clean(p.evidence))).filter(Boolean);

  // One list per kind of question, then taken in turn so a short quiz still has every kind.
  const kinds: QuizQuestion[][] = [[], [], [], []];

  for (const e of plans) {
    const key = clean(e.key);
    const thesis = clean(e.thesis);
    const asked = clean(e.question) || clean(e.title);
    if (thesis && asked) {
      const q = question(
        `thesis-${key}`,
        'Thesis',
        `Which thesis best answers this question? “${asked}”`,
        thesis,
        distractors(thesis, theses, key),
        'A strong thesis answers the exact question asked: it names the focus and takes a clear line you can argue through every paragraph.',
      );
      if (q) kinds[0]!.push(q);
    }

    const point = (e.paragraphs ?? []).find((p) => clean(p.point) && clean(p.evidence));
    if (point) {
      const right = clean(point.evidence);
      const q = question(
        `evidence-${key}`,
        'Evidence',
        `Which quotation best supports this point? “${clean(point.point)}”`,
        right,
        distractors(right, evidence, `${key}-evidence`),
        clean(point.analysis) || 'Choose the quotation that proves the point directly, then analyse its language.',
        clean(point.evidenceRef) ? `Where it comes from: ${clean(point.evidenceRef)}` : undefined,
      );
      if (q) kinds[1]!.push(q);
    }

    const versions = (e.paragraph?.versions ?? []).filter((v) => clean(v.text));
    if (versions.length >= 2) {
      const best = versions[versions.length - 1]!;
      const q = question(
        `version-${key}`,
        'Exam skills',
        `${clean(e.title) || 'This essay'}: which paragraph would reach the top grade?`,
        clean(best.text),
        versions.slice(0, -1).map((v) => clean(v.text)),
        (best.why ?? []).map(clean).filter(Boolean).join(' ') ||
          'The strongest paragraph makes a precise point, embeds evidence and explains the writer’s method and its effect.',
        clean(best.grade) ? `That paragraph is ${clean(best.grade)}.` : undefined,
      );
      if (q) kinds[2]!.push(q);
    }

    const args = (e.understand?.arguments ?? []).filter((a) => clean(a.text));
    const recommended = args.find((a) => a.recommended);
    if (recommended && args.length >= 2) {
      const q = question(
        `argument-${key}`,
        'Argument',
        `${clean(e.title) || 'This essay'}: which line of argument is the strongest?`,
        clean(recommended.text),
        args.filter((a) => a !== recommended).map((a) => clean(a.text)),
        'The strongest argument goes beyond describing what happens: it explores how and why the writer presents it.',
      );
      if (q) kinds[3]!.push(q);
    }
  }

  const questions: QuizQuestion[] = [];
  for (let round = 0; questions.length < ESSAY_QUIZ_LENGTH; round += 1) {
    const added = kinds.map((list) => list[round]).filter((q): q is QuizQuestion => Boolean(q));
    if (added.length === 0) break;
    questions.push(...added);
  }
  const picked = questions.slice(0, ESSAY_QUIZ_LENGTH);
  if (picked.length < 3) return null;
  return { key: 'essay-skills', kind: 'check', title: `Essay Skills Quiz: ${subject}`, questions: picked };
}

/** Marked here: practice, so nothing is saved and no XP is given. */
export function markEssayQuiz(quiz: Quiz, answers: { questionId: string; optionId: string }[]) {
  const chosen = new Map(answers.map((a) => [a.questionId, a.optionId]));
  const correct = quiz.questions.filter((q) => chosen.get(q.id) === q.answerId).length;
  return { correct, total: quiz.questions.length, xpAwarded: 0, completedKeys: [] as string[] };
}
