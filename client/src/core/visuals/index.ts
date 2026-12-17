/**
 * A picture that helps answer the question, worked out from the question itself.
 *
 * Not decoration. Every visual here is one a teacher would draw on a whiteboard while reading the
 * same question aloud: counters to show what "3 + 4" means, a number line to count along, a bar to
 * see what a third of twelve is. If the question is not one of those shapes, this returns `null`
 * and the card shows nothing — **a wrong or vague picture is worse than no picture**, because a
 * child will trust it and count the wrong things.
 *
 * Only offered to the younger tones. A GCSE question that needs a diagram ships one in the
 * payload; inventing counters for somebody doing quadratics would be insulting, not helpful.
 *
 * Detection is deliberately narrow. It fires on the arithmetic that primary questions are
 * actually made of — two small whole numbers, or a plain fraction of a quantity — and declines
 * everything else rather than guessing. Every rule here is one a wrong answer would expose.
 */

export type QuestionVisual =
  | { kind: 'counters'; left: number; right: number; operator: '+' | '-' }
  | { kind: 'numberLine'; from: number; to: number; start: number; step: number; operator: '+' | '-' }
  | { kind: 'fractionBar'; parts: number; shaded: number; of?: number }
  | { kind: 'objects'; object: VisualObject; count: number; columns: number }
  | { kind: 'groups'; object: VisualObject; groups: { label: string; count: number }[] }
  | { kind: 'shapes'; shapes: VisualShape[]; labels: string[] }
  | { kind: 'clock'; hour: number; minute: number }
  | { kind: 'array'; rows: number; columns: number }
  | { kind: 'placeValue'; tens: number; ones: number }
  | { kind: 'angle'; degrees: number }
  | { kind: 'fractionShape'; parts: number; shaded: number; round: boolean }
  | { kind: 'barChart'; bars: { label: string; value: number }[] };

/**
 * The shapes a card or a question can be about, 2-D and 3-D.
 *
 * Closed, like `VISUAL_OBJECTS`: the renderer has a path for each, and a name it does not know
 * would arrive as an empty box in front of the learner.
 */
export const VISUAL_SHAPES = [
  'circle',
  'square',
  'rectangle',
  'triangle',
  'pentagon',
  'hexagon',
  'octagon',
  'oval',
  'rhombus',
  'cube',
  'cuboid',
  'cone',
  'cylinder',
  'sphere',
  'pyramid',
] as const;
export type VisualShape = (typeof VISUAL_SHAPES)[number];

/** Four side by side is a comparison; more is a chart. */
export const MAX_SHAPES = 4;

/** The things the renderer can draw. Anything else is declined rather than approximated. */
export const VISUAL_OBJECTS = [
  'star',
  'circle',
  'square',
  'triangle',
  'apple',
  'counter',
  'heart',
  'flower',
] as const;
export type VisualObject = (typeof VISUAL_OBJECTS)[number];

/**
 * What the server sends: the generator's drawing instructions, flat and all optional.
 *
 * Deliberately loose. It crosses a network and comes out of a database row that may have been
 * written by an older version of the engine, so everything here is checked before it is drawn.
 */
export type VisualPayload = {
  renderType?: string;
  object?: string;
  count?: number;
  columns?: number;
  groupLabels?: string[];
  groupCounts?: number[];
  lineFrom?: number;
  lineTo?: number;
  lineStart?: number;
  lineStep?: number;
  lineOperator?: string;
  parts?: number;
  shaded?: number;
  of?: number;
  shapes?: string[];
  shapeLabels?: string[];
  hour?: number;
  minute?: number;
  rows?: number;
  tens?: number;
  ones?: number;
  degrees?: number;
};

const MAX_DRAWN = 20;

function asObject(value: unknown): VisualObject {
  return VISUAL_OBJECTS.includes(value as VisualObject) ? (value as VisualObject) : 'circle';
}

function whole(value: unknown, max = MAX_DRAWN): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}

/**
 * The picture the question was *written with*, rather than one guessed from its words.
 *
 * This is the one that matters. "How many stars can you see?" has no numbers in it to work
 * anything out from — only the generator knows there are eight, so only the generator can say,
 * and it says it here. Returns null for anything it cannot draw exactly, which leaves the card
 * blank; `QuestionCard` is what decides that a blank card means the question should not be shown.
 */
export function visualFromPayload(payload: VisualPayload | null | undefined): QuestionVisual | null {
  if (!payload || typeof payload !== 'object') return null;

  if (payload.renderType === 'counting_objects') {
    const count = whole(payload.count);
    if (count === null) return null;
    const columns = whole(payload.columns, 10) ?? 5;
    return { kind: 'objects', object: asObject(payload.object), count, columns };
  }

  if (payload.renderType === 'compare_groups') {
    const labels = Array.isArray(payload.groupLabels) ? payload.groupLabels : [];
    const counts = Array.isArray(payload.groupCounts) ? payload.groupCounts : [];
    if (labels.length < 2 || labels.length !== counts.length || labels.length > 4) return null;
    const groups = labels.map((label, i) => ({ label: String(label), count: whole(counts[i]) }));
    if (groups.some((group) => group.count === null)) return null;
    return {
      kind: 'groups',
      object: asObject(payload.object),
      groups: groups as { label: string; count: number }[],
    };
  }

  if (payload.renderType === 'clock') {
    const hour = Number(payload.hour);
    const minute = Number(payload.minute);
    if (!Number.isInteger(hour) || hour < 0 || hour > 12) return null;
    if (!Number.isInteger(minute) || minute < 0 || minute > 59) return null;
    return { kind: 'clock', hour, minute };
  }

  if (payload.renderType === 'array') {
    const rows = whole(payload.rows, 10);
    const columns = whole(payload.columns, 10);
    if (rows === null || columns === null) return null;
    return { kind: 'array', rows, columns };
  }

  if (payload.renderType === 'place_value') {
    const tens = Number(payload.tens);
    const ones = Number(payload.ones);
    const sane = (n: number) => Number.isInteger(n) && n >= 0 && n <= 9;
    if (!sane(tens) || !sane(ones) || tens + ones === 0) return null;
    return { kind: 'placeValue', tens, ones };
  }

  if (payload.renderType === 'angle') {
    const degrees = whole(payload.degrees, 359);
    if (degrees === null) return null;
    return { kind: 'angle', degrees };
  }

  if (payload.renderType === 'fraction_shape') {
    const parts = whole(payload.parts, 12);
    if (parts === null || parts < 2) return null;
    const shaded = Number(payload.shaded);
    if (!Number.isInteger(shaded) || shaded < 0 || shaded > parts) return null;
    // A bar unless the generator asked for a circle by naming one.
    const round = !(Array.isArray(payload.shapes) && payload.shapes[0] === 'rectangle');
    return { kind: 'fractionShape', parts, shaded, round };
  }

  if (payload.renderType === 'bar_chart') {
    const labels = Array.isArray(payload.groupLabels) ? payload.groupLabels : [];
    const values = Array.isArray(payload.groupCounts) ? payload.groupCounts : [];
    if (labels.length < 2 || labels.length !== values.length || labels.length > 8) return null;
    const bars = labels.map((label, i) => ({ label: String(label), value: Number(values[i]) }));
    if (bars.some((bar) => !Number.isFinite(bar.value) || bar.value < 0)) return null;
    return { kind: 'barChart', bars };
  }

  if (payload.renderType === 'shapes') {
    const shapes = (Array.isArray(payload.shapes) ? payload.shapes : []).filter((shape) =>
      VISUAL_SHAPES.includes(shape as VisualShape),
    ) as VisualShape[];
    if (shapes.length === 0 || shapes.length > MAX_SHAPES) return null;
    const labels = Array.isArray(payload.shapeLabels) ? payload.shapeLabels.map(String) : [];
    // Labels are all or nothing: half a row named reads as a mistake rather than a choice.
    return { kind: 'shapes', shapes, labels: labels.length === shapes.length ? labels : [] };
  }

  if (payload.renderType === 'fraction_bar') {
    const parts = whole(payload.parts, 12);
    const shaded = whole(payload.shaded, 12);
    if (parts === null || shaded === null || parts < 2 || shaded > parts) return null;
    const of = whole(payload.of, 999);
    return { kind: 'fractionBar', parts, shaded, ...(of ? { of } : {}) };
  }

  if (payload.renderType === 'number_line') {
    const from = Number(payload.lineFrom ?? 0);
    const to = Number(payload.lineTo ?? 0);
    const start = Number(payload.lineStart ?? 0);
    const step = Number(payload.lineStep ?? 0);
    if (!Number.isInteger(from) || !Number.isInteger(to) || to <= from || to - from > 100) {
      return null;
    }
    if (!Number.isInteger(start) || !Number.isInteger(step) || start < from || start > to) {
      return null;
    }
    return {
      kind: 'numberLine',
      from,
      to,
      start,
      step,
      operator: payload.lineOperator === '-' ? '-' : '+',
    };
  }

  return null;
}

/** Above this, counters stop being countable and become a wall of dots. */
const MAX_COUNTERS = 10;
/** A number line past this is unreadable at the width a question card gives it. */
const MAX_LINE = 20;

const WORD_FRACTIONS: Record<string, [number, number]> = {
  half: [1, 2],
  halves: [1, 2],
  third: [1, 3],
  thirds: [1, 3],
  quarter: [1, 4],
  quarters: [1, 4],
  fifth: [1, 5],
  fifths: [1, 5],
  sixth: [1, 6],
  sixths: [1, 6],
  eighth: [1, 8],
  eighths: [1, 8],
  tenth: [1, 10],
  tenths: [1, 10],
};

/**
 * Work out the picture, or decline.
 *
 * Order matters: fractions are checked first because "a half of 8" also contains two numbers and
 * would otherwise be drawn as counters, which answers a different question entirely.
 */
export function questionVisual(text: string): QuestionVisual | null {
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();

  const fraction = fractionVisual(lower);
  if (fraction) return fraction;

  const sum = sumVisual(lower);
  if (!sum) return null;

  // Counters for the smallest numbers, a number line once counting dots would be tedious. Both
  // say the same thing; the line is what a Year 3 is being taught to use next.
  if (sum.left <= MAX_COUNTERS && sum.right <= MAX_COUNTERS && sum.operator === '+') {
    return { kind: 'counters', left: sum.left, right: sum.right, operator: '+' };
  }
  const end = sum.operator === '+' ? sum.left + sum.right : sum.left;
  if (end <= MAX_LINE) {
    return {
      kind: 'numberLine',
      from: 0,
      to: Math.max(MAX_LINE, end),
      start: sum.left,
      step: sum.right,
      operator: sum.operator,
    };
  }
  return null;
}

function sumVisual(lower: string): { left: number; right: number; operator: '+' | '-' } | null {
  // `3 + 4`, `12 - 5`, and the words children's questions actually use.
  const symbol = lower.match(/(\d{1,2})\s*([+\-−]|plus|add|minus|take away|subtract)\s*(\d{1,2})/);
  if (!symbol) return null;
  const left = Number.parseInt(symbol[1], 10);
  const right = Number.parseInt(symbol[3], 10);
  if (!Number.isFinite(left) || !Number.isFinite(right)) return null;

  const word = symbol[2];
  const operator: '+' | '-' = word === '+' || word === 'plus' || word === 'add' ? '+' : '-';
  // A subtraction that goes below zero is not a primary question; something was misread.
  if (operator === '-' && right > left) return null;
  return { left, right, operator };
}

function fractionVisual(lower: string): QuestionVisual | null {
  // "a quarter of 8", "two thirds of 9", "1/4 of 12", and the same without the quantity.
  const digits = lower.match(/(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*of\s*(\d{1,3}))?/);
  if (digits) {
    const shaded = Number.parseInt(digits[1], 10);
    const parts = Number.parseInt(digits[2], 10);
    if (parts < 2 || parts > 12 || shaded < 1 || shaded > parts) return null;
    const of = digits[3] ? Number.parseInt(digits[3], 10) : undefined;
    return { kind: 'fractionBar', parts, shaded, ...(of ? { of } : {}) };
  }

  const words = lower.match(
    /\b(a|one|two|three|four|five)?\s*(half|halves|thirds?|quarters?|fifths?|sixths?|eighths?|tenths?)\b(?:\s*of\s*(\d{1,3}))?/,
  );
  if (!words) return null;
  const base = WORD_FRACTIONS[words[2]];
  if (!base) return null;
  const counts: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5 };
  const shaded = counts[words[1] ?? 'a'] ?? 1;
  const parts = base[1];
  if (shaded > parts) return null;
  const of = words[3] ? Number.parseInt(words[3], 10) : undefined;
  return { kind: 'fractionBar', parts, shaded, ...(of ? { of } : {}) };
}

/** How many objects sit in a row when a group is drawn. Shared so the label matches the picture. */
export const GROUP_COLUMNS = 4;

/**
 * "2 rows of 4 and 1 more" — the arrangement, not the total.
 *
 * A counting question asks the learner to count. Putting the total in the alt text would answer
 * it for anyone using a screen reader, and leaving the picture undescribed would make it
 * unanswerable for them. Describing the rows gives exactly what the picture gives a learner who
 * can see it: something to count, laid out the way it is on the screen.
 */
export function arrangement(count: number, columns: number): string {
  const perRow = Math.max(1, Math.min(columns, count));
  if (count <= perRow) return `${count === 1 ? 'one' : `a row of ${count}`}`;
  const rows = Math.floor(count / perRow);
  const spare = count % perRow;
  const base = `${rows} ${rows === 1 ? 'row' : 'rows'} of ${perRow}`;
  return spare ? `${base} and ${spare} more` : base;
}

/**
 * What a screen reader should hear instead of the picture.
 *
 * The visual repeats the question rather than adding to it, so the description says what it
 * *shows*, not what it means — a learner who cannot see it has already read the question and does
 * not need it recited back.
 */
export function visualLabel(visual: QuestionVisual): string {
  switch (visual.kind) {
    case 'objects':
      return `${visual.object}s, ${arrangement(visual.count, visual.columns)}`;
    case 'clock':
      // The time is the answer to "what time is this?", so the description says what is on the
      // face — the hands and where they point — rather than reading the clock for them.
      return 'An analogue clock face with both hands to read';
    case 'array':
      return `${visual.rows} rows of ${visual.columns}`;
    case 'placeValue':
      return `${visual.tens} tens rods and ${visual.ones} ones cubes`;
    case 'angle':
      return 'An angle between two arms, to judge by eye';
    case 'fractionShape':
      return `A ${visual.round ? 'circle' : 'bar'} in ${visual.parts} equal parts, ${visual.shaded} shaded`;
    case 'barChart':
      return `A bar chart: ${visual.bars.map((bar) => `${bar.label} ${bar.value}`).join(', ')}`;
    case 'shapes':
      // Named when the card names them; otherwise just the shapes, because reading out "cone"
      // to somebody being asked to name the cone answers the card for them.
      return visual.labels.length
        ? visual.shapes.map((shape, i) => `${visual.labels[i]}: a ${shape}`).join(', ')
        : visual.shapes.length === 1
          ? 'A shape to look at'
          : `${visual.shapes.length} shapes to look at`;
    case 'groups':
      return visual.groups
        .map((group) => `${group.label}: ${visual.object}s, ${arrangement(group.count, GROUP_COLUMNS)}`)
        .join('. ');
    case 'counters':
      return `${visual.left} counters and ${visual.right} more counters`;
    case 'numberLine':
      return `A number line from ${visual.from} to ${visual.to}, starting at ${visual.start} and ${
        visual.operator === '+' ? 'counting on' : 'counting back'
      } ${visual.step}`;
    case 'fractionBar':
      return visual.of
        ? `A bar split into ${visual.parts} equal parts with ${visual.shaded} shaded, of ${visual.of}`
        : `A bar split into ${visual.parts} equal parts with ${visual.shaded} shaded`;
  }
}
