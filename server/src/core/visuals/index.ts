/**
 * The picture a question or a card is about, on its way to the browser (#911).
 *
 * The engine already refuses to write one that tells a learner to look at something and then
 * draws nothing — `engine/app/core/schemas/visual.py` has the real checks, with the arithmetic to
 * back them. This file is the second line, and it exists for one reason: what the engine wrote
 * outlives the prompt that wrote it. Questions and cards sit in Mongo for weeks, shared by every
 * learner on a topic, and three of the ones already in there ask a five-year-old to count stars
 * that were never on the screen.
 *
 * So the same test runs here, on the way in and on the way out. Anything that promises a picture
 * and has none never reaches a learner, whoever wrote it and whenever they wrote it.
 *
 * In `core` rather than in either tool: the Skill Quest quiz and Smart Flashcards both draw from
 * this contract, and features do not import across feature folders (`CLAUDE.md`).
 */
/**
 * Does this stem promise the learner something to look at?
 *
 * Kept deliberately close to the Python it mirrors: the two are read together, and a rule that
 * holds on one side of the wire and not the other is worse than no rule.
 */
const DEMANDS_VISUAL: RegExp[] = [
  /how\s+many\s+.{0,40}?\b(?:can\s+you\s+see|do\s+you\s+see|are\s+shown)/i,
  // "How many apples are there?" needs a picture; "How many days are there in a week?" does not.
  /how\s+many\s+.{0,40}?\bare\s+there\b(?!\s+(?:in|on|at|per|during|between|from)\b)/i,
  /which\s+(?:picture|image|diagram|group|set|box|row|shape)\b/i,
  /(?:in|from)\s+the\s+(?:picture|image|diagram|box|grid)\b/i,
  /(?:look\s+at|count)\s+the\b/i,
  /shown\s+(?:below|above|here)/i,
  /(?:picture|diagram|image)\s+(?:below|above)/i,
  /\bpictured\b/i,
];

/**
 * A thing pointed at — "**this** shape", "**these** shapes" — with nothing to point at.
 *
 * The quiet way a question goes unanswerable, and the one that got a whole deck of shape cards
 * past the first version of this check: nothing in "Name this 3D shape." says look or see.
 */
const DEICTIC =
  /\b(?:this|these)\s+(?:\d\s*-?\s*d\s+)?(?:shapes?|solids?|figures?|diagrams?|graphs?|charts?|clocks?|angles?|pictures?|images?|objects?|patterns?|arrays?|models?|number\s+lines?|bars?|fractions?)\b/i;

/**
 * What makes a deictic reference a demand rather than a description.
 *
 * "Name this 3D shape." and "How many faces does this shape have?" point at something that has
 * to be on the screen. "This shape has two circular faces and one curved surface." points at
 * nothing — it *is* the description. The difference is whether the sentence asks or tells.
 */
const ASKS = /^\s*(?:name|identify|draw|label|count|measure|read|describe|write)\b/i;

export function demandsVisual(stem: string): boolean {
  const text = String(stem ?? '');
  if (DEMANDS_VISUAL.some((pattern) => pattern.test(text))) return true;
  return DEICTIC.test(text) && (text.includes('?') || ASKS.test(text));
}

/** What the browser is given to draw. Numbers, never artwork — see the engine module. */
export type QuestionVisual = {
  renderType:
    | 'counting_objects'
    | 'compare_groups'
    | 'number_line'
    | 'fraction_bar'
    | 'shapes'
    | 'clock'
    | 'array'
    | 'bar_chart'
    | 'place_value'
    | 'angle'
    | 'fraction_shape';
  object?: string;
  count?: number;
  columns?: number;
  groupLabels?: string[];
  groupCounts?: number[];
  lineFrom?: number;
  lineTo?: number;
  lineStart?: number;
  lineStep?: number;
  lineOperator?: '+' | '-';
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

/**
 * Every kind the browser can draw.
 *
 * This list and `client/src/core/visuals` have to agree: a kind the engine writes and this set
 * does not know is stripped on the way into the database, so the card keeps its question and
 * loses its picture — which is exactly how a deck of "Name this 3D shape" ended up with nothing
 * drawn on it (#954).
 */
const RENDER_TYPES = new Set([
  'counting_objects',
  'compare_groups',
  'number_line',
  'fraction_bar',
  'shapes',
  'clock',
  'array',
  'bar_chart',
  'place_value',
  'angle',
  'fraction_shape',
]);

/** The shapes the browser has a path for. A name it does not know draws an empty box. */
const SHAPES = new Set([
  'circle', 'square', 'rectangle', 'triangle', 'pentagon', 'hexagon', 'octagon', 'oval',
  'rhombus', 'cube', 'cuboid', 'cone', 'cylinder', 'sphere', 'pyramid',
]);

/**
 * Keep a visual only if it is one we can actually draw.
 *
 * An unknown `renderType` renders as nothing, which puts us back where we started: a question
 * about a picture, with no picture. Better to drop the question than to ship the empty frame.
 */
export function usableVisual(value: unknown): QuestionVisual | null {
  if (!value || typeof value !== 'object') return null;
  const visual = value as QuestionVisual;
  if (!RENDER_TYPES.has(String(visual.renderType))) return null;

  if (visual.renderType === 'counting_objects') {
    return Number(visual.count) >= 1 ? visual : null;
  }
  if (visual.renderType === 'compare_groups') {
    const labels = visual.groupLabels ?? [];
    const counts = visual.groupCounts ?? [];
    if (labels.length < 2 || labels.length !== counts.length) return null;
    return counts.every((count) => Number(count) >= 1) ? visual : null;
  }
  if (visual.renderType === 'fraction_bar') {
    return Number(visual.parts) >= 2 && Number(visual.shaded) >= 1 ? visual : null;
  }
  if (visual.renderType === 'shapes') {
    const shapes = (visual.shapes ?? []).filter((shape) => SHAPES.has(String(shape)));
    return shapes.length >= 1 && shapes.length <= 4 ? visual : null;
  }
  if (visual.renderType === 'clock') {
    const whole = (n: unknown) => Number.isInteger(Number(n));
    return whole(visual.hour) && whole(visual.minute) &&
      Number(visual.hour) >= 0 && Number(visual.hour) <= 12 &&
      Number(visual.minute) >= 0 && Number(visual.minute) <= 59
      ? visual
      : null;
  }
  if (visual.renderType === 'array') {
    return Number(visual.rows) >= 1 && Number(visual.columns) >= 1 ? visual : null;
  }
  if (visual.renderType === 'place_value') {
    const tens = Number(visual.tens);
    const ones = Number(visual.ones);
    return tens + ones > 0 && tens <= 9 && ones <= 9 && tens >= 0 && ones >= 0 ? visual : null;
  }
  if (visual.renderType === 'angle') {
    return Number(visual.degrees) >= 1 && Number(visual.degrees) <= 359 ? visual : null;
  }
  if (visual.renderType === 'fraction_shape') {
    const parts = Number(visual.parts);
    const shaded = Number(visual.shaded);
    return parts >= 2 && shaded >= 0 && shaded <= parts ? visual : null;
  }
  if (visual.renderType === 'bar_chart') {
    const labels = visual.groupLabels ?? [];
    const counts = visual.groupCounts ?? [];
    return labels.length >= 2 && labels.length === counts.length ? visual : null;
  }
  return Number(visual.lineTo) > Number(visual.lineFrom) ? visual : null;
}

/** One picture per option — `optionCounts[i]` objects for `choices[i]`, or nothing at all. */
export function usableOptionCounts(value: unknown, choices: number): number[] {
  if (!Array.isArray(value) || value.length !== choices) return [];
  const counts = value.map((count) => Number(count));
  if (counts.some((count) => !Number.isInteger(count) || count < 1 || count > 20)) return [];
  // Two identical pictures make two identical answers.
  return new Set(counts).size === counts.length ? counts : [];
}

/**
 * Can a learner answer this question from what is on the screen?
 *
 * The only question we refuse is the impossible one: it asks them to look, and there is nothing
 * to look at. A question with a picture it did not need is merely over-illustrated.
 */
export function isAnswerable(question: {
  text: string;
  visual?: unknown;
  optionCounts?: number[];
}): boolean {
  if (!demandsVisual(question.text)) return true;
  if (question.optionCounts && question.optionCounts.length > 0) return true;
  return usableVisual(question.visual) !== null;
}
