import type { Paper, Route, Slot, Tier, TierCode } from './types';

export function tierName(tier: TierCode): string {
  if (tier === 'F') return 'Foundation';
  if (tier === 'H') return 'Higher';
  return 'One tier';
}

/** What a tier can award, as the boards set it: Foundation tops out at 5; Higher allows a 3. */
export function tierHint(grades: string[]): string {
  if (!grades.length) return '';
  return grades.length === 1 ? `Grade ${grades[0]} only` : `Grades ${grades[0]} to ${grades[grades.length - 1]}`;
}

/** The grades a tier awards, highest first, in the course's scale. */
export function gradesOf(order: string[], boundaries: Record<string, number>): string[] {
  return order.filter((grade) => grade in boundaries);
}

/** A sensible first target: a strong pass, or the top of a Foundation paper. */
export function defaultTarget(grades: string[]): string {
  return ['7', '7-7', 'A', 'B', '5', '5-5'].find((g) => grades.includes(g)) ?? grades[0] ?? '';
}

export const gradeName = (grade: string) => (/^\d/.test(grade) ? `Grade ${grade}` : grade);

/** Slots the learner has to choose in: more papers offered than they sit. */
export const choiceSlots = (tier: Tier): Slot[] => (tier.slots ?? []).filter((slot) => slot.from.length > slot.choose);

/** The first way of sitting the course: the first papers of each slot, or the first route. */
export function defaultPapers(tier: Tier): string[] {
  if (tier.slots?.length) return tier.slots.flatMap((slot) => slot.from.slice(0, slot.choose));
  if (tier.routes.length) return tier.routes[0].components;
  return tier.components.map((p) => p.code);
}

/** "8300/1H" -> "1H": the paper's code within its course. */
export const paperCode = (code: string) => code.split('/').slice(1).join('/') || code;

export function paperLabel(paper: Paper): string {
  const code = paperCode(paper.code);
  return paper.name && paper.name !== code ? `${paper.name} (${code})` : `Paper ${code}`;
}

export function routeLabel(route: Route, papers: Paper[]): string {
  const byCode = new Map(papers.map((p) => [p.code, p]));
  return route.components.map((code) => (byCode.get(code)?.name || paperCode(code))).join(' + ');
}

/** Swap the papers of one slot for a new pick, keeping the other slots' picks. */
export function pickInSlot(current: string[], slot: Slot, picked: string[]): string[] {
  const kept = current.filter((code) => !slot.from.includes(code));
  return [...kept, ...picked];
}

export function sourceName(url: string): string {
  if (url.includes('aqa.org.uk')) return 'AQA';
  if (url.includes('ocr.org.uk')) return 'OCR';
  if (url.includes('pearson.com')) return url.includes('notional-component') ? 'Pearson (papers)' : 'Pearson';
  return 'Source';
}

/** A paper's display name: its own title, or "Paper 1H". */
export const paperTitle = (paper: Paper) => paper.name || `Paper ${paperCode(paper.code)}`;

/** Marks as people write them: whole numbers bare, weighted marks to one decimal place. */
export const marksText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
