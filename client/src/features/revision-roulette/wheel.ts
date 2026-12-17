export const SPIN_TURNS = 5;

export function sliceDegrees(count: number): number {
  return 360 / Math.max(count, 1);
}

function clipLine(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(1, max - 1))}…`;
}

/**
 * Fit a topic name into a wheel wedge: fewer / shorter lines as the slice count grows, so labels
 * stay readable instead of stacking into each other.
 */
export function fitWheelLabel(
  name: string,
  count: number,
): { lines: string[]; fontSize: number; lineHeight: number } {
  const segments = Math.max(count, 1);
  // Horizontal upright labels (product mock): roomier type on 3–5 wedges, tighter on 6–8.
  const fontSize = segments <= 3 ? 11 : segments <= 5 ? 9 : segments <= 6 ? 7.5 : 6.5;
  const lineHeight = fontSize + 1.4;
  const maxPerLine = segments <= 3 ? 16 : segments <= 5 ? 14 : segments <= 6 ? 11 : 8;
  const maxLines = 2;

  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { lines: ['Topic'], fontSize, lineHeight };

  const lines: string[] = [];
  let current = '';
  let truncated = false;

  for (const word of words) {
    if (lines.length === maxLines) {
      truncated = true;
      break;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxPerLine) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      current = word.length <= maxPerLine ? word : clipLine(word, maxPerLine);
      if (word.length > maxPerLine) truncated = true;
      continue;
    }
    lines.push(clipLine(word, maxPerLine));
    current = '';
    truncated = true;
  }

  if (current && lines.length < maxLines) lines.push(current);
  else if (current) truncated = true;

  if (truncated && lines.length > 0) {
    const last = lines[lines.length - 1].replace(/…$/, '');
    lines[lines.length - 1] = clipLine(last, maxPerLine);
  }

  return { lines: lines.length ? lines : [clipLine(name, maxPerLine)], fontSize, lineHeight };
}

/**
 * Degrees to rotate the wheel so segment `index` sits under the top pointer.
 *
 * `spin` counts how many times the wheel has been spun in this sitting: each one adds a further
 * five turns, so pressing "Spin again" always rotates forwards instead of snapping backwards.
 */
export function landingRotation(index: number, count: number, spin = 1): number {
  const slice = sliceDegrees(count);
  return SPIN_TURNS * 360 * Math.max(spin, 1) - (index * slice + slice / 2);
}

export function segmentIndexForSubject(subjectIds: number[], subjectId: number): number {
  const index = subjectIds.indexOf(subjectId);
  return index >= 0 ? index : 0;
}

/**
 * Which slice the result belongs to: the segment whose unit the topic came from, falling back
 * to its subject when the wheel was built for the learner rather than by them.
 */
export function segmentIndexFor(
  segments: { unitId: number; subjectId: number }[],
  result: { unitId: number; subjectId: number },
): number {
  const byUnit = segments.findIndex((segment) => segment.unitId === result.unitId);
  if (byUnit >= 0) return byUnit;
  const bySubject = segments.findIndex((segment) => segment.subjectId === result.subjectId);
  return bySubject >= 0 ? bySubject : 0;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
