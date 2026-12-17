import { learnerYearLabel, yearNumberFromLabel } from '../../utils/learnerCurriculum';

/**
 * How the Skill Quest quiz runner should look for this learner’s year.
 * Question content still comes from the quiz payload — only the chrome changes.
 */
export type QuizTone = 'y12' | 'y34' | 'y56' | 'y79' | 'gcse';

export type QuizToneInput = {
  subject?: string;
  unit?: string;
  title?: string;
  gradeName?: string;
  keyStage?: string;
  /** Saved learner year when the topic grade is missing. */
  learnerYear?: string;
};

function yearFromBlob(blob: string): number | null {
  return yearNumberFromLabel(blob);
}

function stageHint(blob: string): QuizTone | null {
  const text = blob.toLowerCase();
  if (/gcse|\bks\s*4\b|key stage 4/.test(text)) return 'gcse';
  if (/\balevel\b|\ba level\b|\bks\s*5\b/.test(text)) return 'gcse';
  if (/\bks\s*3\b|key stage 3/.test(text)) return 'y79';
  if (/\bks\s*2\b|key stage 2/.test(text)) return 'y56';
  if (/\bks\s*1\b|key stage 1|eyfs|early years/.test(text)) return 'y12';
  return null;
}

function toneFromYear(year: number): QuizTone {
  if (year <= 2) return 'y12';
  if (year <= 4) return 'y34';
  if (year <= 6) return 'y56';
  if (year <= 9) return 'y79';
  return 'gcse';
}

/** Pick the runner look from the topic year, then key stage, then the learner profile. */
export function quizTone(input: QuizToneInput): QuizTone {
  const grade = String(input.gradeName || '').trim();
  const learner = String(input.learnerYear || learnerYearLabel() || '').trim();
  const stage = String(input.keyStage || '').trim();
  const extras = [input.title, input.unit, input.subject].filter(Boolean).join(' ');

  const fromGrade = yearFromBlob(grade);
  if (fromGrade != null) return toneFromYear(fromGrade);

  const fromLearner = yearFromBlob(learner);
  if (fromLearner != null) return toneFromYear(fromLearner);

  const fromStage = stageHint([grade, learner, stage, extras].join(' '));
  if (fromStage) return fromStage;

  return 'y79';
}

export function quizToneLabel(tone: QuizTone): string {
  switch (tone) {
    case 'y12':
      return 'Years 1–2';
    case 'y34':
      return 'Years 3–4';
    case 'y56':
      return 'Years 5–6';
    case 'y79':
      return 'Years 7–9';
    case 'gcse':
      return 'GCSE';
    default:
      return 'Quiz';
  }
}

/** Short stage chip shown on the intro (KS1 + 2 vs KS3 + GCSE). */
export function quizStageChip(tone: QuizTone): string {
  if (tone === 'y12' || tone === 'y34' || tone === 'y56') return 'KS1 + 2';
  if (tone === 'gcse') return 'GCSE';
  return 'KS3';
}

export function isPlayfulTone(tone: QuizTone): boolean {
  return tone === 'y12' || tone === 'y34';
}

export function isExamTone(tone: QuizTone): boolean {
  return tone === 'gcse';
}

/** Copy for the ready-to-start screen before the runner (#760). */
export function quizIntroCopy(tone: QuizTone, questionCount: number): {
  headline: string;
  lead: string;
  facts: string[];
  tip?: string;
  startLabel: string;
  mascotSrc: string;
} {
  const n = Math.max(1, questionCount || 10);
  const minutes = n <= 12 ? 5 : Math.max(8, Math.round(n * 0.75));
  if (isPlayfulTone(tone) || tone === 'y56') {
    return {
      headline: 'Ready to test your knowledge?',
      lead: "You've completed the lesson resources. Time for a quick quiz!",
      facts: [
        `${n} questions`,
        `Around ${minutes} minutes`,
        'A mix of question types',
        `Get all ${n} correct to master this topic!`,
      ],
      startLabel: 'Start Quiz',
      mascotSrc: '/art/mascot/thumbs-up.svg',
    };
  }
  return {
    headline: 'Ready to test your understanding?',
    lead: "You've completed the lesson resources. Time to check what you've learned.",
    facts: [
      `${n} questions`,
      `Around ${minutes} minutes`,
      'A mix of recall, application and reasoning',
      `Get all ${n} correct to master this topic`,
    ],
    tip: 'Think carefully and read each question. The last few questions are more challenging!',
    startLabel: isExamTone(tone) ? 'Start paper' : 'Start Quiz',
    mascotSrc: '/art/mascot/encouraging.png',
  };
}

export function formatElapsed(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Display XP for a finished attempt. Prefer the API value; otherwise 10 per correct. */
export function quizXpAward(result: { xp?: number; xpAwarded?: number; correct?: number } | null | undefined): number {
  const fromApi = Number(result?.xp ?? result?.xpAwarded);
  if (Number.isFinite(fromApi) && fromApi > 0) return Math.round(fromApi);
  return Math.max(0, Number(result?.correct) || 0) * 10;
}

export function resultHeadline(passed: boolean, tone: QuizTone = 'y79'): string {
  if (tone === 'gcse') return passed ? 'Strong paper' : 'Keep practising';
  if (tone === 'y12' || tone === 'y34') return passed ? 'Well done!' : 'Try again';
  return passed ? 'Well done!' : 'Keep going';
}

export function resultNudge(passed: boolean, tone: QuizTone = 'y79'): string {
  if (tone === 'gcse') {
    return passed
      ? 'Solid exam technique — review any misses and sit another paper when you can.'
      : 'Mark the gaps, revisit the topic, then try another set.';
  }
  if (tone === 'y12' || tone === 'y34') {
    return passed
      ? 'Great work — keep practising and you will get even better!'
      : 'Every try helps. Have another go when you are ready.';
  }
  return passed
    ? 'Keep practising to master this topic.'
    : 'Every try makes you stronger.';
}

export function scoreBarTone(scorePct: number): 'success' | 'warn' | 'danger' {
  if (scorePct >= 70) return 'success';
  if (scorePct >= 40) return 'warn';
  return 'danger';
}

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
