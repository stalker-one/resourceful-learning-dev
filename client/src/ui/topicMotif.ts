/**
 * The picture a *topic* wears (#973).
 *
 * `subjectTone` already answers "what colour is this subject", and every tool uses it. What
 * nothing answered was "what does this topic look like" — so a list of twelve Maths decks was
 * twelve identical blue calculators, and a worksheet called "Vectors and Translations" was a
 * purple letter V. The art told a learner nothing and the page read as a wall of one colour.
 *
 * Matched on the words in the title and unit, because that is all we reliably have: the Resource
 * Hub names its topics freely and the same idea is called "Fractions", "Ordering fractions" and
 * "Equivalent fractions" in three different years. The subject is the fallback, and a generic
 * stack of cards is the fallback's fallback — never a letter.
 *
 * Deliberately **drawn, not fetched**: a motif per topic as a file is hundreds of images to make
 * and keep, where twenty-odd paths cover the curriculum and recolour themselves.
 */

export type Motif =
  | 'fractions'
  | 'shapes'
  | 'time'
  | 'money'
  | 'measure'
  | 'graph'
  | 'algebra'
  | 'numbers'
  | 'vectors'
  | 'cells'
  | 'plants'
  | 'animals'
  | 'body'
  | 'forces'
  | 'energy'
  | 'matter'
  | 'space'
  | 'rocks'
  | 'weather'
  | 'maps'
  | 'timeline'
  | 'grammar'
  | 'reading'
  | 'writing'
  | 'speaking'
  | 'code'
  | 'music'
  | 'art'
  | 'cards';

/**
 * Topic words first, most specific first.
 *
 * Order carries meaning here: "fractions of shapes" is about fractions, "area of a triangle" is
 * about shapes, and `measure` has to come after both or every one of them matches "cm".
 */
const TOPIC: Array<[RegExp, Motif]> = [
  [/fraction|decimal|percentage|ratio|proportion/i, 'fractions'],
  [/vector|translat|rotat|reflect|transform|coordinat/i, 'vectors'],
  [/shape|angle|polygon|triangle|circle|symmetr|geometr|perimeter|\barea\b|volume/i, 'shapes'],
  [/\btime\b|clock|o.clock|hour|minute|calendar|timetable/i, 'time'],
  [/money|coin|currency|price|profit|interest|budget/i, 'money'],
  [/measur|length|\bmass\b|weight|capacit|metre|litre|gram|scale/i, 'measure'],
  [/graph|chart|data|statistic|average|\bmean\b|probabilit|pictogram|tally/i, 'graph'],
  [/algebra|equation|expression|formula|sequence|quadratic|simultaneous/i, 'algebra'],
  [/count|number|place value|addition|subtraction|multiplic|division|times table|arithmetic/i, 'numbers'],

  [/cell|microscop|dna|gene|organism|classification|microb|bacteria/i, 'cells'],
  [/plant|photosynth|seed|flower|leaf|tree|growth/i, 'plants'],
  [/animal|habitat|food chain|mammal|insect|reptile|bird|ecosystem|adaptation/i, 'animals'],
  [/human body|skelet|muscle|digest|heart|circulat|breath|lung|health|diet|nutrition|teeth/i, 'body'],
  [/force|motion|gravit|friction|magnet|speed|pressure|lever/i, 'forces'],
  [/energy|electric|circuit|current|light|sound|heat|wave|renewable/i, 'energy'],
  [/atom|element|periodic|compound|molecul|reaction|acid|alkali|chemic|solution|material/i, 'matter'],
  [/space|planet|solar system|moon|star|earth and|orbit|universe/i, 'space'],
  [/rock|soil|volcan|earthquake|fossil|mineral|mountain|river|coast|glacier/i, 'rocks'],
  [/weather|climate|season|rain|temperature|water cycle/i, 'weather'],
  [/\bmap\b|maps|continent|country|population|settlement|migration|tourism|geograph/i, 'maps'],
  [/histor|ancient|roman|tudor|victorian|war|empire|revolution|century|invas|monarch/i, 'timeline'],

  [/grammar|punctuat|spelling|phonic|verb|noun|adjective|clause|sentence|apostrophe/i, 'grammar'],
  [/read|comprehens|text|novel|story|poem|poetry|shakespeare|macbeth|character|theme/i, 'reading'],
  [/writ|essay|composition|letter|report|narrative|descriptive|persuasiv/i, 'writing'],
  [/speak|listen|conversation|vocabular|translation|pronunc/i, 'speaking'],
  [/comput|program|algorithm|coding|python|binary|network|database|spreadsheet/i, 'code'],
  [/music|rhythm|melody|instrument|song|compose/i, 'music'],
  [/\bart\b|draw|paint|colour|design|sculpt|textile/i, 'art'],
];

/** When the topic says nothing, the subject still says something. */
const SUBJECT: Array<[RegExp, Motif]> = [
  [/math|numera/i, 'numbers'],
  [/biolog/i, 'cells'],
  [/chem/i, 'matter'],
  [/physic/i, 'forces'],
  [/science/i, 'matter'],
  [/geograph/i, 'maps'],
  [/histor/i, 'timeline'],
  [/french|spanish|german|mfl|language/i, 'speaking'],
  [/english|literac|reading|writing/i, 'reading'],
  [/comput|technolog|ict/i, 'code'],
  [/music/i, 'music'],
  [/\bart\b|design|drama/i, 'art'],
];

/**
 * The motif for a topic, falling back to its subject and then to a stack of cards.
 *
 * `text` is everything we know the topic by — its title and its unit, joined. More words is
 * strictly better here: "4. Ordering fractions" on its own is enough, but "2. Comparing animal
 * groups" only matches because the unit says "Living Things & Habitats".
 */
export function motifFor(text: string | undefined | null, subject?: string | null): Motif {
  const words = text || '';
  const topic = TOPIC.find(([pattern]) => pattern.test(words))?.[1];
  if (topic) return topic;
  return SUBJECT.find(([pattern]) => pattern.test(subject || ''))?.[1] ?? 'cards';
}

/**
 * How many shades of one subject colour a list spreads across.
 *
 * Five, not fifty: the point is that twelve Maths decks are not twelve identical rectangles, not
 * that each deck owns a colour. Every one still reads as maths-blue.
 */
export const MOTIF_SHADES = 5;

/**
 * A stable shade for a title, inside its subject's colour family.
 *
 * Stable, not random: the same deck is the same shade on every render and on every machine, so a
 * list does not flicker when it re-sorts. Same hash as `stableTone`, for the same reason.
 */
export function motifShade(key: string | undefined | null): number {
  let hash = 0;
  const text = key || '';
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return hash % MOTIF_SHADES;
}
