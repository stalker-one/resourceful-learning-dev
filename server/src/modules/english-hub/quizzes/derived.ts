/**
 * Quizzes built from a page's published content (#1134).
 *
 * Practise Quotes (Finish the Quote, What Does It Show?, Use It in an Exam) and the Context Quick
 * Check only existed for the bundled Macbeth: for every imported text nothing wrote them, so
 * learners saw "Loading the questions…" forever. These are built straight from the published
 * quotations and context, with no model, so every answer is the content's own. The same input
 * always builds the same quiz, so grading an attempt rebuilds exactly what was shown.
 */

import type { QuizQuestionAttrs } from './model.js';

type Row = Record<string, unknown>;
export type DerivedQuiz = { key: string; kind: 'check'; title: string; questions: QuizQuestionAttrs[] };

const MAX_QUESTIONS = 8;
const OPTION_IDS = ['a', 'b', 'c', 'd'];

const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const rows = (value: unknown): Row[] => (Array.isArray(value) ? value.filter((v): v is Row => !!v && typeof v === 'object') : []);

/** A stable shuffle: the same seed always gives the same order. */
function seeded<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function question(quizKey: string, n: number, tag: string, prompt: string, right: string, wrong: string[], explanation: string): QuizQuestionAttrs | null {
  const distractors = [...new Set(wrong.filter((w) => w && w !== right))].slice(0, 3);
  if (!right || distractors.length < 1) return null;
  const labels = seeded([right, ...distractors], `${quizKey}:${n}`);
  const options = labels.map((label, i) => ({ id: OPTION_IDS[i]!, label }));
  return { id: `${quizKey}-q${n}`, tag, prompt, options, answerId: options[labels.indexOf(right)]!.id, explanation };
}

function cite(q: Row): string {
  const who = str(q.speaker);
  const ref = str(q.ref);
  return [who, ref].filter(Boolean).join(', ');
}

function quotationQuiz(data: Row, quizKey: string): DerivedQuiz | null {
  const practice = rows(data.practice).find((p) => str(p.quizKey) === quizKey);
  if (!practice) return null;
  const all = rows(data.quotations).filter((q) => str(q.text));
  const quotes = [...all.filter((q) => q.essential === true), ...all.filter((q) => q.essential !== true)];
  const type = `${str(practice.icon)} ${str(practice.key)} ${str(practice.title)}`.toLowerCase();
  const questions: QuizQuestionAttrs[] = [];
  const add = (q: QuizQuestionAttrs | null) => {
    if (q && questions.length < MAX_QUESTIONS) questions.push(q);
  };

  quotes.forEach((q, i) => {
    const text = str(q.text);
    const others = quotes.filter((o) => o !== q);
    const why = str(q.why) || str(q.simple);
    if (/finish/.test(type)) {
      const words = text.split(/\s+/);
      if (words.length < 5) return;
      const cut = Math.min(4, Math.max(2, Math.floor(words.length / 3)));
      const ending = words.slice(-cut).join(' ');
      const endings = others.map((o) => str(o.text).split(/\s+/)).filter((w) => w.length >= 3).map((w) => w.slice(-cut).join(' '));
      add(question(quizKey, i + 1, 'Recall', `Finish the quote${cite(q) ? ` (${cite(q)})` : ''}: “${words.slice(0, -cut).join(' ')} …”`, ending, seeded(endings, `${quizKey}:${i}`), `“${text}”${why ? ` — ${why}` : ''}`));
    } else if (/exam|use/.test(type)) {
      const right = str((q.usefulFor as unknown[] | undefined)?.[0]);
      const wrong = others.flatMap((o) => (Array.isArray(o.usefulFor) ? o.usefulFor.map(str) : [])).filter((t) => !(Array.isArray(q.usefulFor) && q.usefulFor.includes(t)));
      add(question(quizKey, i + 1, 'Analysis', `Which argument could “${text}” best support in an exam?`, right, seeded(wrong, `${quizKey}:${i}`), why || `Use it to write about ${right}.`));
    } else {
      const right = str(q.simple);
      add(question(quizKey, i + 1, 'Understanding', `What does “${text}” show?`, right, seeded(others.map((o) => str(o.simple)), `${quizKey}:${i}`), str(q.why) || right));
    }
  });
  return questions.length ? { key: quizKey, kind: 'check', title: str(practice.title) || 'Practise Quotes', questions } : null;
}

function contextQuiz(data: Row, quizKey: string): DerivedQuiz | null {
  if (str(data.quizKey) !== quizKey) return null;
  const topics = rows(data.topics).filter((t) => str(t.title) && str(t.summary));
  const questions: QuizQuestionAttrs[] = [];
  topics.forEach((t, i) => {
    if (questions.length >= MAX_QUESTIONS) return;
    const others = topics.filter((o) => o !== t);
    const q = question(
      quizKey,
      i + 1,
      'Context',
      `Which part of the context is this? “${str(t.summary)}”`,
      str(t.title),
      seeded(others.map((o) => str(o.title)), `${quizKey}:${i}`),
      str(t.takeaway) || str(t.connection) || str(t.summary),
    );
    if (q) questions.push(q);
  });
  return questions.length ? { key: quizKey, kind: 'check', title: 'Quick Check', questions } : null;
}

/** The quiz `quizKey` built from the published quotations or context, or `null`. */
export function derivedQuiz(sections: { quotations?: Row | null; context?: Row | null }, quizKey: string): DerivedQuiz | null {
  return (sections.quotations && quotationQuiz(sections.quotations, quizKey)) || (sections.context && contextQuiz(sections.context, quizKey)) || null;
}
