/**
 * The shape of each importable section's content (#961), from Macbeth's bundled content: one item
 * per list is enough to show the model every field. Sent with an import as the template the engine
 * fills from the document, and used to make imported content safe to render (`conform`).
 */

import { mockAct } from '../mock/actFixtures';
import { mockCharacter } from '../mock/characterFixtures';
import { mockContext } from '../mock/contextFixtures';
import { mockAmbitionEssay } from '../mock/essayFixtures';
import { mockQuotationsResponse } from '../mock/quotationFixtures';
import { mockTheme, mockThemesRecommended } from '../mock/themeFixtures';
import { mockAct1Quiz } from '../mock/actFixtures';

export type ImportableSection =
  | 'act-by-act'
  | 'characters'
  | 'themes'
  | 'context'
  | 'quotations'
  | 'essay-plans'
  | 'final-quiz';

export const IMPORTABLE_SECTIONS: { key: ImportableSection; label: string; hint: string }[] = [
  { key: 'act-by-act', label: 'Act by act', hint: 'Acts, scenes, quotes' },
  { key: 'characters', label: 'Characters', hint: 'Every character study' },
  { key: 'themes', label: 'Themes', hint: 'Every theme study' },
  { key: 'context', label: 'Context', hint: 'Topics and exam help' },
  { key: 'quotations', label: 'Key quotations', hint: 'Quotes and their meanings' },
  { key: 'essay-plans', label: 'Essay plans', hint: 'Essay studio questions' },
  { key: 'final-quiz', label: 'Final Challenge', hint: 'Every question in the document' },
];

/** A section's AI draft (#989): a study page, or the Overview (published into its own fields). */
export type ContentKey = ImportableSection | 'overview';

/** Where an uploaded document can go: any of those, or the full text to read. */
export type UploadTarget = ContentKey | 'full-text';

export const UPLOAD_TARGETS: { key: UploadTarget; label: string }[] = [
  { key: 'overview', label: 'Overview page (every overview part)' },
  { key: 'full-text', label: 'Read the Full Text' },
  ...IMPORTABLE_SECTIONS.map((s) => ({ key: s.key as UploadTarget, label: s.label })),
];

export function targetLabel(key: UploadTarget): string {
  return UPLOAD_TARGETS.find((t) => t.key === key)?.label ?? key;
}

/**
 * The Overview's draft shape (#989). The server writes each part into the field its own editor
 * uses (hero, key facts, about card, theme chips, exam importance, revision tip, the plot /
 * characters / theme-card bands, historical context, FAQ, sidebar quote).
 */
export const OVERVIEW_TEMPLATE = {
  hero: { eyebrow: 'GCSE ENGLISH LITERATURE', title: 'Macbeth at a Glance', description: 'A short introduction to the text.' },
  keyFacts: { genre: 'Tragedy', year: 'c. 1606', characters: 'Macbeth, Lady Macbeth, Banquo', signatureQuote: 'Fair is foul, and foul is fair' },
  about: { heading: 'What is it about?', intro: 'One sentence that sets the scene.', text: 'A paragraph on what happens and why it matters.' },
  themes: ['Ambition', 'Guilt'],
  examImportance: 'Why the text matters in the exam.',
  revisionTip: 'One practical revision tip.',
  plot: {
    title: 'The plot',
    description: 'The story in a few beats.',
    beats: [{ label: 'ACT 1', title: 'The prophecy', description: 'What happens in this part of the story.' }],
  },
  characters: {
    title: 'Main characters',
    description: 'Who matters and why.',
    people: [{ name: 'Macbeth', role: 'Tragic hero', description: 'Who they are and how they change.' }],
  },
  themeCards: {
    title: 'Key themes',
    description: 'The big ideas.',
    cards: [{ title: 'Ambition', description: 'How the theme runs through the text.' }],
  },
  context: {
    heading: 'Historical context',
    body: 'A paragraph on the world the text was written in and who it was written for.\n\nA paragraph on the beliefs and events of the time that the text draws on.\n\nA paragraph on why this context matters when you write about the text.',
  },
  faqs: [{ q: 'A question students ask', a: 'Its answer.' }],
  sidebarQuote: { text: 'A short memorable quotation', attribution: 'Speaker, Act 1 Scene 1' },
};

const clean = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const act = mockAct('act-1');
const character = mockCharacter('macbeth');
const theme = mockTheme('ambition');

export const TEMPLATES: Record<ContentKey, Record<string, unknown>> = clean({
  overview: OVERVIEW_TEMPLATE,
  'act-by-act': { acts: act ? [act] : [] },
  characters: { characters: character ? [character] : [] },
  themes: { themes: theme ? [theme] : [], recommended: mockThemesRecommended },
  context: { ...mockContext, topics: mockContext.topics.slice(0, 1) },
  quotations: { ...mockQuotationsResponse, quotations: mockQuotationsResponse.quotations.slice(4, 5) },
  'essay-plans': { essays: [{ ...mockAmbitionEssay, category: 'characters', tags: ['Ambition', 'Macbeth'] }] },
  'final-quiz': { quiz: { ...mockAct1Quiz, key: 'final', kind: 'final', title: 'Final Quiz: Macbeth' } },
});

/**
 * `value` made to fit `template`: every key the template has, with the template's kind of value.
 * Imported content comes from a model reading a document, so a field can be missing or the wrong
 * type; the page then gets an empty value rather than a crash. Keys the template lacks are kept.
 */
export function conform<T>(value: unknown, template: T): T {
  if (Array.isArray(template)) {
    if (!Array.isArray(value)) return [] as T;
    const shape = template[0];
    return (shape === undefined ? value : value.map((item) => conform(item, shape))) as T;
  }
  if (template !== null && typeof template === 'object') {
    const source = value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
    const out: Record<string, unknown> = { ...source };
    for (const [key, shape] of Object.entries(template as Record<string, unknown>)) {
      out[key] = conform(source[key], shape);
    }
    return out as T;
  }
  if (typeof template === 'string') return (typeof value === 'string' ? value : value == null ? '' : String(value)) as T;
  if (typeof template === 'number') return (typeof value === 'number' ? value : Number(value) || 0) as T;
  if (typeof template === 'boolean') return Boolean(value) as T;
  return (value ?? null) as T;
}
