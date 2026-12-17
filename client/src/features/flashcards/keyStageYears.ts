/**
 * The years a key stage covers, for the badge the mock-ups draw (#986).
 *
 * "KS1" alone means nothing to a six-year-old or to the parent beside them; "Years 1 – 2" does.
 * The badge shows both, which is what the design asks for and what makes the label checkable by
 * somebody who knows their child is in Year 2 and not which key stage that is.
 *
 * Matched loosely, because the Resource Hub spells these several ways — "KS 1", "KS1",
 * "Key Stage 1", "GCSE", "A Levels".
 */

const YEARS: Array<[RegExp, string]> = [
  [/eyfs|early\s*years|reception|nursery/i, 'Reception'],
  [/\bks\s*1\b|key\s*stage\s*1/i, 'Years 1 – 2'],
  [/\bks\s*2\b|key\s*stage\s*2/i, 'Years 3 – 6'],
  [/\bks\s*3\b|key\s*stage\s*3/i, 'Years 7 – 9'],
  [/\bks\s*4\b|key\s*stage\s*4|gcse/i, 'Years 10 – 11'],
  [/\bks\s*5\b|key\s*stage\s*5|a\s*levels?|sixth\s*form/i, 'Years 12 – 13'],
];

/** "Years 1 – 2" for a key stage, or an empty string where the name says nothing. */
export function yearsForKeyStage(keyStage: string | undefined | null): string {
  const name = keyStage || '';
  return YEARS.find(([pattern]) => pattern.test(name))?.[1] ?? '';
}

/**
 * The short name to print on the badge: "KS1", "GCSE", "A Level".
 *
 * The hub writes "KS 1" with a space often enough that the badge looked wrong half the time.
 */
export function shortKeyStage(keyStage: string | undefined | null): string {
  const name = (keyStage || '').trim();
  if (!name) return '';
  const numbered = name.match(/\bks\s*([1-5])\b|key\s*stage\s*([1-5])/i);
  if (numbered) return `KS${numbered[1] ?? numbered[2]}`;
  if (/gcse/i.test(name)) return 'GCSE';
  if (/a\s*levels?|sixth\s*form/i.test(name)) return 'A Level';
  if (/eyfs|early\s*years|reception/i.test(name)) return 'EYFS';
  return name;
}
