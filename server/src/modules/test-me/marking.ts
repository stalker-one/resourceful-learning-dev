/**
 * Deterministic marking for Test Me answers.
 *
 * The engine is only asked when text genuinely needs judgement: multiple choice is an index,
 * a number is a number (with a tolerance and the usual 1,000 separators), true/false is a word,
 * and short text is compared once it has been normalised. That keeps marking instant and free
 * for almost every answer, and keeps the model's opinion out of arithmetic.
 */

export type Verdict = {
  correct: boolean;
  /** Set when only a model can decide; the caller then asks the engine. */
  needsJudgement?: boolean;
};

const TRUE_WORDS = new Set(['true', 't', 'yes', 'y', '1']);
const FALSE_WORDS = new Set(['false', 'f', 'no', 'n', '0']);
const FILLER = /\b(the|a|an|is|are|was|were|it|to|of|and|because)\b/g;

export function normalise(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[£$€]/g, '')
    .replace(/[^\w\s./-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The number in an answer like "40,000", "£12.50", "7 cm" or "3/4" — null when there isn't one. */
export function toNumber(value: string): number | null {
  const text = String(value ?? '').replace(/[,\s£$€]/g, '');
  const fraction = /^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(text);
  if (fraction) {
    const bottom = Number(fraction[2]);
    return bottom === 0 ? null : Number(fraction[1]) / bottom;
  }
  const match = /-?\d+(?:\.\d+)?/.exec(text);
  if (!match) return null;
  // Reject "3 apples and 4 pears" style answers: a number answer is one number.
  const numbers = text.match(/-?\d+(?:\.\d+)?/g) ?? [];
  if (numbers.length > 1) return null;
  return Number(match[0]);
}

function numbersAgree(given: number, expected: number): boolean {
  const tolerance = Math.max(Math.abs(expected) * 1e-6, 1e-9);
  if (Math.abs(given - expected) <= tolerance) return true;
  // The learner rounded: accept their answer at their own precision (7.33 for 22/3).
  const decimals = (String(given).split('.')[1] ?? '').length;
  if (decimals === 0) return Math.round(expected) === given;
  const factor = 10 ** decimals;
  return Math.round(expected * factor) / factor === given;
}

export type MarkInput = {
  type: string;
  given: string;
  expected: string;
  options?: string[] | null;
  correctIndex?: number | null;
};

export function mark({ type, given, expected, options, correctIndex }: MarkInput): Verdict {
  const answer = String(given ?? '').trim();
  if (!answer) return { correct: false };

  // Multiple choice: the client sends the option's index, or its text.
  if (options && options.length > 0) {
    const index = Number.isInteger(Number(answer)) ? Number(answer) : options.findIndex((option) => normalise(option) === normalise(answer));
    if (correctIndex == null) return { correct: false };
    return { correct: index === correctIndex };
  }

  if (type === 'true_false') {
    const chosen = normalise(answer);
    const truth = normalise(expected);
    const givenBool = TRUE_WORDS.has(chosen) ? true : FALSE_WORDS.has(chosen) ? false : null;
    const expectedBool = TRUE_WORDS.has(truth) ? true : FALSE_WORDS.has(truth) ? false : null;
    if (givenBool == null || expectedBool == null) return { correct: normalise(answer) === truth };
    return { correct: givenBool === expectedBool };
  }

  const expectedNumber = toNumber(expected);
  if (expectedNumber != null) {
    const givenNumber = toNumber(answer);
    if (givenNumber == null) return { correct: false };
    return { correct: numbersAgree(givenNumber, expectedNumber) };
  }

  const left = normalise(answer);
  const right = normalise(expected);
  if (left === right) return { correct: true };
  // Same words, different filler or order ("the mode is 7" vs "7 is the mode").
  const words = (value: string) => value.replace(FILLER, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
  if (words(left) === words(right)) return { correct: true };
  // One word either way is a spelling call, not a judgement call.
  if (right.split(' ').length === 1 && left.split(' ').length === 1) {
    return { correct: false, needsJudgement: closeEnough(left, right) };
  }
  return { correct: false, needsJudgement: true };
}

/** Within one edit of each other — worth asking the engine rather than failing a typo. */
function closeEnough(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 2) return false;
  const rows = Array.from({ length: left.length + 1 }, (_, i) => [i, ...Array<number>(right.length).fill(0)]);
  for (let column = 0; column <= right.length; column += 1) rows[0][column] = column;
  for (let i = 1; i <= left.length; i += 1) {
    for (let j = 1; j <= right.length; j += 1) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
    }
  }
  return rows[left.length][right.length] <= 2;
}
