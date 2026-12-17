/**
 * Marks needed for each grade, from a year's grade boundaries and the marks a learner already has.
 *
 * How the boards grade: the grade comes from the **total** across the papers, against the subject
 * boundaries. A paper's own ("notional") boundaries only show what a learner at that grade typically
 * scored on it, so they are used to share out the marks still needed, never as a rule per paper.
 *
 *   needed       = subject boundary for the grade − marks already scored (weighted, when a paper is)
 *   per paper    = needed, shared over the papers not yet sat in proportion to their notional
 *                  boundaries (or their maximum, where a board publishes none), never above a
 *                  paper's maximum
 *   secured      = the marks scored already reach the boundary
 *   out of reach = the papers left cannot make up the difference, even with full marks
 */

import type { Paper, Resolved } from './boundaries.js';

export type GradeStatus = 'needed' | 'secured' | 'out-of-reach';

export interface PaperTarget {
  code: string;
  /** Raw marks on this paper; null when the learner has entered its mark. */
  need: number | null;
  /** The paper's notional boundary for this grade, when the board published one. */
  notional: number | null;
}

export interface GradeRow {
  grade: string;
  /** Subject marks for the grade, out of `max`. */
  total: number;
  percent: number;
  status: GradeStatus;
  /** Subject marks still to find on the papers not yet sat (0 once secured). */
  remaining: number;
  papers: PaperTarget[];
}

export interface Calculation {
  max: number;
  estimate: boolean;
  grades: GradeRow[];
  entered: {
    papers: number;
    /** Subject marks scored so far (weighted). */
    total: number;
    /** All papers entered: the grade those marks earn, or "U". */
    grade: string | null;
    /** Some papers entered: the grade the same rate across every paper would earn. */
    pace: string | null;
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Subject marks a raw mark on each paper is worth. A paper weighted up or down (AQA's scaled
 * marks) counts by its weighted maximum; when the published papers do not add up to the subject
 * total (a board weighting it does not publish) every paper is scaled to fit, and the result is an
 * estimate.
 */
export function weights(papers: Paper[], max: number): Map<string, number> {
  const effective = (p: Paper) => p.scaledMax ?? p.max;
  const sum = papers.reduce((n, p) => n + effective(p), 0);
  const fit = sum > 0 && Math.abs(sum - max) > 0.5 ? max / sum : 1;
  return new Map(papers.map((p) => [p.code, (effective(p) / p.max) * fit]));
}

function gradeFor(total: number, boundaries: Record<string, number>, order: string[]): string {
  return order.find((g) => g in boundaries && total >= boundaries[g]) ?? 'U';
}

/**
 * Share `needed` subject marks over `papers`, in proportion to `basis`, without asking more of a
 * paper than its maximum: a paper that would go over is capped and the rest shared again.
 */
function share(needed: number, papers: Paper[], basis: Map<string, number>, weight: Map<string, number>) {
  const out = new Map<string, number>();
  let open = [...papers];
  let left = needed;
  while (open.length && left > 1e-9) {
    const total = open.reduce((n, p) => n + (basis.get(p.code) ?? 0), 0);
    const over = open.filter((p) => (left * (basis.get(p.code) ?? 0)) / total > p.max * (weight.get(p.code) ?? 1) + 1e-9);
    if (!over.length) {
      for (const p of open) out.set(p.code, (left * (basis.get(p.code) ?? 0)) / total);
      return out;
    }
    for (const p of over) {
      const full = p.max * (weight.get(p.code) ?? 1);
      out.set(p.code, full);
      left -= full;
    }
    open = open.filter((p) => !over.includes(p));
  }
  for (const p of open) out.set(p.code, 0);
  return out;
}

export function calculate(resolved: Resolved, order: string[], marks: Record<string, number>): Calculation {
  const { papers, max, boundaries } = resolved;
  const weight = weights(papers, max);
  const sat = papers.filter((p) => marks[p.code] !== undefined);
  const open = papers.filter((p) => marks[p.code] === undefined);
  const scored = sat.reduce((n, p) => n + Math.min(marks[p.code], p.max) * (weight.get(p.code) ?? 1), 0);
  const capacity = open.reduce((n, p) => n + p.max * (weight.get(p.code) ?? 1), 0);

  const grades: GradeRow[] = order
    .filter((grade) => grade in boundaries)
    .map((grade) => {
      const total = boundaries[grade];
      const remaining = Math.max(0, total - scored);
      const status: GradeStatus = remaining <= 1e-9 ? 'secured' : remaining > capacity + 1e-9 ? 'out-of-reach' : 'needed';
      // Notional boundaries say how a learner at this grade usually splits their marks. Use them
      // only when every open paper has one; otherwise share by the papers' weight in the total.
      const notional = open.every((p) => typeof p.boundaries[grade] === 'number' && p.boundaries[grade] > 0);
      const basis = new Map(
        open.map((p) => [p.code, (notional ? p.boundaries[grade] : p.max) * (weight.get(p.code) ?? 1)]),
      );
      const split = status === 'needed' ? share(remaining, open, basis, weight) : new Map<string, number>();
      return {
        grade,
        total,
        percent: max > 0 ? Math.round((total / max) * 1000) / 10 : 0,
        status,
        remaining: round1(remaining),
        papers: papers.map((p) => {
          const entered = marks[p.code] !== undefined;
          let need: number | null = null;
          if (!entered) {
            if (status === 'needed') need = Math.min(p.max, Math.ceil((split.get(p.code) ?? 0) / (weight.get(p.code) ?? 1) - 1e-6));
            else need = status === 'secured' ? 0 : p.max;
          }
          return { code: p.code, need, notional: typeof p.boundaries[grade] === 'number' ? p.boundaries[grade] : null };
        }),
      };
    });

  const satCapacity = sat.reduce((n, p) => n + p.max * (weight.get(p.code) ?? 1), 0);
  return {
    max,
    estimate: resolved.estimate,
    grades,
    entered: {
      papers: sat.length,
      total: round1(scored),
      grade: sat.length && !open.length ? gradeFor(scored + 1e-9, boundaries, order) : null,
      pace: sat.length && open.length && satCapacity > 0 ? gradeFor((scored / satCapacity) * max + 1e-9, boundaries, order) : null,
    },
  };
}
