/**
 * How each exam subject looks in the planner: its colour and its picture, from the client's
 * design. Tones are class names in `Planner.module.css`.
 */
export type ExamTone = 'indigo' | 'mint' | 'pink' | 'orange' | 'yellow' | 'sky' | 'violet' | 'lime';

const TONES: ExamTone[] = ['indigo', 'mint', 'pink', 'orange', 'yellow', 'sky', 'violet', 'lime'];

const LOOKS: Array<[RegExp, ExamTone, string]> = [
  [/math|statistic/i, 'indigo', '➗'],
  [/biolog/i, 'mint', '🧬'],
  [/chem/i, 'orange', '🧪'],
  [/physics/i, 'sky', '🔭'],
  [/english|literature/i, 'pink', '📖'],
  [/histor/i, 'yellow', '🏛️'],
  [/geograph/i, 'lime', '🌍'],
  [/comput/i, 'violet', '💻'],
  [/science/i, 'mint', '🔬'],
  [/french|spanish|german|language|latin|arabic|urdu|italian|mandarin/i, 'violet', '💬'],
  [/business|econom/i, 'orange', '📈'],
  [/relig|philosoph/i, 'yellow', '🕊️'],
  [/psycholog|sociolog/i, 'pink', '🧠'],
  [/music/i, 'violet', '🎵'],
  [/drama|theatre/i, 'pink', '🎭'],
  [/\bart\b|design/i, 'orange', '🎨'],
  [/physical|sport|\bpe\b/i, 'lime', '🏃'],
];

/** Same subject, same look, on every render: an unknown one takes a colour from its name. */
export function subjectLook(subject: string): { tone: ExamTone; emoji: string } {
  const known = LOOKS.find(([pattern]) => pattern.test(subject));
  if (known) return { tone: known[1], emoji: known[2] };
  let hash = 0;
  for (const char of subject) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return { tone: TONES[hash % TONES.length]!, emoji: '📝' };
}
