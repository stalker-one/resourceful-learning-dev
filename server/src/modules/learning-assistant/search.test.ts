import { describe, expect, it } from 'vitest';
import { distance, indexEntries, queryWords, search, yearIn, type Entry } from './search.js';
import { shortStage, tidyEntry } from './catalogue.js';

function entry(id: string, kind: Entry['kind'], title: string, extra: Partial<Entry> = {}): Entry {
  return {
    id,
    kind,
    title,
    subtitle: '',
    subject: '',
    yearGroup: '',
    keyStage: '',
    href: `/${id}`,
    imageUrl: '',
    links: [],
    keywords: '',
    ...extra,
  };
}

const INDEX = indexEntries([
  entry('topic:1', 'topic', 'Photosynthesis', { subject: 'Biology', yearGroup: 'Year 7', keywords: 'Plants' }),
  entry('topic:2', 'topic', 'Photosynthesis', { subject: 'Biology', yearGroup: 'Year 8', keywords: 'Plants' }),
  entry('topic:3', 'topic', 'Fractions, decimals and percentages', { subject: 'Maths', yearGroup: 'Year 7' }),
  entry('topic:4', 'topic', 'Analysing and displaying data', { subject: 'Maths', yearGroup: 'Year 7' }),
  entry('papers:1', 'past-paper', 'AQA GCSE Maths past papers', { subject: 'Maths', keywords: 'past paper exam' }),
  entry('english:macbeth', 'english', 'Macbeth', { subject: 'English', keywords: 'Shakespeare' }),
  entry('help:year-group', 'help', 'Change your year group', { keywords: 'year group profile settings' }),
]);

describe('learning assistant search (#1254)', () => {
  it('finds a topic through spelling mistakes and the words around it', () => {
    const hits = search(INDEX, 'im in year 8 learning about fotosynthesis');
    expect(hits[0]?.entry.title).toBe('Photosynthesis');
    expect(search(INDEX, 'photosythesis')[0]?.entry.title).toBe('Photosynthesis');
    expect(search(INDEX, 'photo')[0]?.entry.title).toBe('Photosynthesis');
  });

  it('puts the learner’s own year first, but searches every year', () => {
    const hits = search(INDEX, 'photosynthesis', { yearGroup: 'Year 8' });
    expect(hits.map((h) => h.entry.id).slice(0, 2)).toEqual(['topic:2', 'topic:1']);
  });

  it('knows other names for a subject', () => {
    expect(search(INDEX, 'math past papers')[0]?.entry.id).toBe('papers:1');
    expect(search(INDEX, 'fraction')[0]?.entry.id).toBe('topic:3');
  });

  it('keeps to a tab, and finds nothing rather than something wrong', () => {
    expect(search(INDEX, 'macbeth', { category: 'topics' })).toEqual([]);
    expect(search(INDEX, 'macbeth', { category: 'resources' })[0]?.entry.id).toBe('english:macbeth');
    expect(search(INDEX, 'quantum chromodynamics')).toEqual([]);
    expect(search(INDEX, 'hello')).toEqual([]);
  });

  it('does not let a word the site has never heard of hide the words it knows', () => {
    const hits = search(INDEX, 'help me find something to revise for my biology test');
    expect(hits.map((h) => h.entry.id).slice(0, 2).sort()).toEqual(['topic:1', 'topic:2']);
    expect(search(INDEX, 'quantum chromodynamics')).toEqual([]);
    expect(search(INDEX, 'particle physics biology')).toEqual([]);
  });

  it('reads a year from a message and drops the small words', () => {
    expect(yearIn('I am in Y8')).toBe('Year 8');
    expect(yearIn('year 10 maths')).toBe('Year 10');
    expect(yearIn('maths')).toBeNull();
    expect(queryWords("I'm in year 8 and want to find fractions please")).toEqual(['fractions']);
  });

  it('measures spelling distance with swapped letters as one', () => {
    expect(distance('teh', 'the')).toBe(1);
    expect(distance('cat', 'cat')).toBe(0);
    expect(distance('a', 'abcdef', 2)).toBe(3);
  });
});

describe('names from the Content Manager (#1256)', () => {
  it('drops stray spaces so a card never reads "A Levels  Maths"', () => {
    expect(shortStage('A Levels ')).toBe('A Levels');
    expect(shortStage('Key Stage 4')).toBe('KS4');
    const entry = tidyEntry({
      id: 'papers:x', kind: 'past-paper', title: 'AQA A Levels  Maths past papers', subtitle: ' Past papers ',
      subject: 'maths ', yearGroup: '', keyStage: 'A  Levels', href: '/past-papers', imageUrl: '', links: [], keywords: '',
    });
    expect(entry).toMatchObject({ title: 'AQA A Levels Maths past papers', subtitle: 'Past papers', subject: 'maths', keyStage: 'A Levels' });
  });
});
