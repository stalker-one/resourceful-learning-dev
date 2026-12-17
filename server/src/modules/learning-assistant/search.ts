/**
 * The Learning Assistant's search (#1254): forgiving matching over everything on the site.
 *
 * Pure and synchronous, so it is tested on its own. It tolerates spelling mistakes (edit distance),
 * part-words ("photo" → "photosynthesis"), common other names ("maths" / "math", "bio") and the
 * small words people type around a topic ("im in year 8 learning about…"). Meaning that needs
 * understanding ("how plants make food") is left to the engine, which suggests better words for
 * a second search.
 */

export type EntryKind = 'topic' | 'pack' | 'past-paper' | 'english' | 'tool' | 'help';
export type Category = 'all' | 'topics' | 'resources' | 'tools' | 'help';

export type EntryLink = { label: 'Video' | 'Slides' | 'Practice' | 'Quiz'; href: string };

export type Entry = {
  /** `topic:<id>`, `pack:<id>`, `papers:<…>`, `english:<slug>`, `tool:<key>`, `help:<key>`. */
  id: string;
  kind: EntryKind;
  title: string;
  /** One short line under the title: "Biology · Year 7 (KS3)". */
  subtitle: string;
  subject: string;
  yearGroup: string;
  keyStage: string;
  href: string;
  imageUrl: string;
  links: EntryLink[];
  /** Router state for a Skill Quest topic, so its page knows where it sits. */
  state?: Record<string, string>;
  /** Other words it is found by: unit, subject, author, tags. */
  keywords: string;
};

export const KIND_CATEGORY: Record<EntryKind, Exclude<Category, 'all'>> = {
  topic: 'topics',
  pack: 'resources',
  'past-paper': 'resources',
  english: 'resources',
  tool: 'tools',
  help: 'help',
};

/** Words that say nothing about what is wanted. */
const STOP = new Set(
  (
    'a an the i im i\'m me my we our you your is are am was be been to of in on at for and or with about ' +
    'into from by it its this that these those what which who how do does did can could would should ' +
    'please pls plz want wanna need find show give get looking look learning learn learnt studying ' +
    'study revise revising some any help hi hello hey there thanks thank just like stuff thing things ' +
    'topic topics year yr y currently doing at school tomorrow today tonight something anything ' +
    'everything bit lot lots good best'
  ).split(' '),
);

/** Other names for the same thing: each word also searches as the others. */
const SYNONYMS: string[][] = [
  ['maths', 'math', 'mathematics'],
  ['biology', 'bio'],
  ['chemistry', 'chem'],
  ['physics', 'phys'],
  ['english', 'literature', 'lit'],
  ['multiplication', 'times', 'timestables', 'multiply', 'multiplying'],
  ['division', 'divide', 'dividing'],
  ['fractions', 'fraction'],
  ['algebra', 'equations', 'equation'],
  ['photosynthesis', 'photosynthesise'],
  ['pastpaper', 'pastpapers', 'paper', 'papers', 'exams'],
  ['flashcards', 'flashcard', 'cards'],
  ['game', 'games', 'play'],
  ['quiz', 'quizzes', 'test'],
  ['worksheet', 'worksheets', 'practice'],
  ['planner', 'plan', 'timetable', 'schedule'],
  ['shakespeare', 'macbeth', 'romeo', 'juliet'],
];

const SYNONYM_OF = new Map<string, string[]>();
for (const group of SYNONYMS) for (const word of group) SYNONYM_OF.set(word, group);

export function normalise(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function words(text: string): string[] {
  return normalise(text).split(' ').filter(Boolean);
}

/** "Year 8", "y8", "yr 8", "ks3" in a message: a hint for wording, never a filter. */
export function yearIn(message: string): string | null {
  const m = /\b(?:year|yr|y)\s*(\d{1,2})\b/i.exec(message);
  return m ? `Year ${Number(m[1])}` : null;
}

/** The words worth searching for. */
export function queryWords(message: string): string[] {
  const cleaned = normalise(message).replace(/\b(?:year|yr|y)\s*\d{1,2}\b/g, ' ');
  return [...new Set(cleaned.split(' ').filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w)))];
}

/** Damerau-Levenshtein distance, stopping early past `max`. */
export function distance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j += 1) rows[0]![j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    let best = Infinity;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(rows[i - 1]![j]! + 1, rows[i]![j - 1]! + 1, rows[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, rows[i - 2]![j - 2]! + 1);
      rows[i]![j] = v;
      best = Math.min(best, v);
    }
    if (best > max) return max + 1;
  }
  return rows[a.length]![b.length]!;
}

/** How well one typed word matches one word of an entry: 1 exact … 0 none. */
function wordScore(typed: string, word: string): number {
  if (typed === word) return 1;
  if (typed.length >= 3 && word.startsWith(typed)) return 0.85;
  if (word.length >= 4 && typed.startsWith(word)) return 0.8;
  if (typed.length >= 4) {
    const allowed = typed.length >= 8 ? 2 : 1;
    // A misspelt start of a long word: "fotosynth" for "photosynthesis".
    const head = word.slice(0, typed.length);
    const d = Math.min(distance(typed, word, allowed), word.length > typed.length + 2 ? distance(typed, head, allowed) : allowed + 1);
    if (d <= allowed) return d === 1 ? 0.7 : 0.55;
  }
  return 0;
}

function bestScore(typed: string, pool: string[]): number {
  const variants = SYNONYM_OF.get(typed) ?? [typed];
  let best = 0;
  for (const variant of variants) {
    const factor = variant === typed ? 1 : 0.9;
    for (const word of pool) {
      const s = wordScore(variant, word) * factor;
      if (s > best) best = s;
      if (best === 1) return 1;
    }
  }
  return best;
}

export type Indexed = Entry & { titleWords: string[]; otherWords: string[]; titleText: string };

export function indexEntries(entries: Entry[]): Indexed[] {
  return entries.map((e) => ({
    ...e,
    titleWords: words(e.title),
    otherWords: words(`${e.subtitle} ${e.subject} ${e.keywords}`),
    titleText: normalise(e.title),
  }));
}

export type SearchOptions = {
  category?: Category;
  /** The learner's year: their own year's copy of a topic comes first. */
  yearGroup?: string | null;
  limit?: number;
};

export type Hit = { entry: Entry; score: number };

/**
 * The best matches for a message, best first. Nothing below the bar is returned.
 *
 * A word that matches nothing anywhere on the site ("revise something for my biology *test*")
 * says nothing about which entry is wanted, so it does not count against the words that do,
 * as long as at least half of the message is words the site knows.
 */
export function search(index: Indexed[], message: string, options: SearchOptions = {}): Hit[] {
  const typed = queryWords(message);
  const phrase = typed.join(' ');
  if (typed.length === 0) return [];
  const category = options.category ?? 'all';
  const year = options.yearGroup ? normalise(options.yearGroup) : '';
  const scored: { entry: Indexed; scores: number[] }[] = [];
  const known = new Set<number>();
  for (const entry of index) {
    if (category !== 'all' && KIND_CATEGORY[entry.kind] !== category) continue;
    const scores = typed.map((word, i) => {
      const s = Math.max(bestScore(word, entry.titleWords), bestScore(word, entry.otherWords) * 0.6);
      if (s > 0) known.add(i);
      return s;
    });
    if (scores.some((s) => s > 0)) scored.push({ entry, scores });
  }
  // At least half the words must count, so one familiar word in an unfamiliar request
  // ("particle physics for maths") is not enough to call its subject a match.
  const counted = Math.max(known.size, Math.ceil(typed.length / 2));
  const hits: Hit[] = [];
  for (const { entry, scores } of scored) {
    let score = scores.reduce((sum, s) => sum + s, 0) / counted;
    if (phrase.length >= 4 && entry.titleText.includes(phrase)) score += 0.3;
    if (entry.titleText === phrase) score += 0.2;
    if (year && normalise(entry.yearGroup) === year) score += 0.05;
    if (score >= 0.45) hits.push({ entry, score });
  }
  return hits
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title))
    .slice(0, options.limit ?? 12);
}
