/**
 * The symbols a learner needs to type an answer, chosen from where they are in the curriculum.
 *
 * The hub gives every question a key stage and a subject, so the strip that appears under an
 * answer box is the one that subject actually uses: a Year 2 arithmetic answer never offers ⇌ or
 * Ω, and a GCSE chemistry answer does. `insert` is what lands in the box; `label` is what the key
 * shows, which is not always the same (x² inserts just the ²).
 */

export type MathKey = {
  /** What the key shows. */
  label: string;
  /** What is typed into the answer when it is pressed. */
  insert: string;
  /** Read out to screen readers — the label alone is often a lone symbol. */
  name: string;
};

export type KeypadGroup = {
  id: string;
  label: string;
  keys: MathKey[];
};

const key = (label: string, name: string, insert = label): MathKey => ({ label, insert, name });

/** Arithmetic every key stage needs. */
const NUMBER: MathKey[] = [
  key('+', 'plus'),
  key('−', 'minus', '-'),
  key('×', 'multiply'),
  key('÷', 'divide'),
  key('=', 'equals'),
  key('.', 'decimal point'),
  key('/', 'fraction bar'),
  key('%', 'per cent'),
];

/** Comparison, from KS2 upwards. */
const COMPARE: MathKey[] = [
  key('<', 'less than'),
  key('>', 'greater than'),
  key('≤', 'less than or equal to'),
  key('≥', 'greater than or equal to'),
  key('≠', 'not equal to'),
  key('≈', 'approximately equal to'),
];

/** Powers, roots and the constants that come with them. */
const POWERS: MathKey[] = [
  key('x²', 'squared', '²'),
  key('x³', 'cubed', '³'),
  key('xⁿ', 'to the power of', '^'),
  key('√', 'square root'),
  key('∛', 'cube root'),
  key('π', 'pi'),
];

/** Shape and measure. */
const GEOMETRY: MathKey[] = [
  key('°', 'degrees'),
  key('∠', 'angle'),
  key('△', 'triangle'),
  key('∥', 'parallel to'),
  key('⊥', 'perpendicular to'),
  key(':', 'ratio'),
];

/** Algebra and the wider number system. */
const ALGEBRA: MathKey[] = [
  key('x', 'x'),
  key('y', 'y'),
  key('(', 'open bracket'),
  key(')', 'close bracket'),
  key('±', 'plus or minus'),
  key('∞', 'infinity'),
];

/** Formulae and equations: subscripts, arrows and the states of matter. */
const CHEMISTRY: MathKey[] = [
  key('₁', 'subscript one'),
  key('₂', 'subscript two'),
  key('₃', 'subscript three'),
  key('₄', 'subscript four'),
  key('→', 'reacts to give'),
  key('⇌', 'reversible reaction'),
  key('⁺', 'positive charge'),
  key('⁻', 'negative charge'),
];

/** Quantities and units. */
const PHYSICS: MathKey[] = [
  key('Δ', 'change in'),
  key('λ', 'lambda'),
  key('Ω', 'ohms'),
  key('µ', 'micro'),
  key('°C', 'degrees Celsius'),
  key('×10ⁿ', 'times ten to the power of', '×10^'),
];

const MONEY: MathKey[] = [key('£', 'pounds'), key('p', 'pence')];

const EARLY_STAGES = new Set(['EYFS', 'KS1', 'KS2']);

function subjectKind(subject: string): 'maths' | 'chemistry' | 'physics' | 'science' | 'other' {
  const name = subject.toLowerCase();
  if (name.includes('math')) return 'maths';
  if (name.includes('chem')) return 'chemistry';
  if (name.includes('physic')) return 'physics';
  if (name.includes('scien') || name.includes('biolog')) return 'science';
  return 'other';
}

/**
 * The groups to show for one curriculum position. Primary learners get numbers, money and the
 * simplest comparisons; secondary maths adds powers, shape and algebra; the sciences get their
 * own notation on top of the arithmetic they still need.
 */
export function keysFor(subject = '', keyStage = ''): KeypadGroup[] {
  const kind = subjectKind(subject);
  const early = EARLY_STAGES.has(keyStage.toUpperCase());
  const groups: KeypadGroup[] = [{ id: 'number', label: 'Number', keys: NUMBER }];

  if (early) {
    groups.push({ id: 'compare', label: 'Compare', keys: COMPARE.slice(0, 3) });
    groups.push({ id: 'money', label: 'Money', keys: MONEY });
    if (kind === 'maths') groups.push({ id: 'geometry', label: 'Shape', keys: GEOMETRY.slice(0, 2) });
    return groups;
  }

  groups.push({ id: 'compare', label: 'Compare', keys: COMPARE });

  if (kind === 'maths' || kind === 'other') {
    groups.push({ id: 'powers', label: 'Powers', keys: POWERS });
    groups.push({ id: 'geometry', label: 'Shape', keys: GEOMETRY });
    groups.push({ id: 'algebra', label: 'Algebra', keys: ALGEBRA });
    groups.push({ id: 'money', label: 'Money', keys: MONEY });
  }
  if (kind === 'chemistry' || kind === 'science') {
    groups.push({ id: 'chemistry', label: 'Formulae', keys: CHEMISTRY });
  }
  if (kind === 'physics' || kind === 'science') {
    groups.push({ id: 'powers', label: 'Powers', keys: POWERS });
    groups.push({ id: 'physics', label: 'Units', keys: PHYSICS });
  }

  // Two groups cannot share an id: science asks for Powers once, maths never twice.
  return groups.filter((group, index) => groups.findIndex((item) => item.id === group.id) === index);
}
