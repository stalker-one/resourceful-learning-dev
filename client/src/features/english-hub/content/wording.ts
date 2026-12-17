import { createContext, useContext } from 'react';
import type { TextKind } from '../types';

/**
 * The words a study page uses for the text it is about (#964). A play has acts and scenes; a novel
 * has chapters (or staves, books… — the imported labels carry the document's own heading). Plays
 * keep exactly the wording the pages always had.
 */
export type TextWords = {
  kind: TextKind;
  /** `play` / `novel`, for "through the play". */
  work: string;
  Work: string;
  /** The top-level division: `Act` / `Chapter`. */
  Unit: string;
  units: string;
  /** One reading page of the full text: `scene` / `chapter`. */
  scene: string;
  scenes: string;
  /** The author's surname, for "Shakespeare’s world". */
  authorName: string;
};

export function wordsFor(article?: { kind?: TextKind | null; author?: string | null }): TextWords {
  const novel = article?.kind === 'novel';
  const author = (article?.author || '').trim();
  const fallbackAuthor = novel ? 'the author' : 'Shakespeare';
  return {
    kind: novel ? 'novel' : 'play',
    work: novel ? 'novel' : 'play',
    Work: novel ? 'Novel' : 'Play',
    Unit: novel ? 'Chapter' : 'Act',
    units: novel ? 'chapters' : 'acts',
    scene: novel ? 'chapter' : 'scene',
    scenes: novel ? 'chapters' : 'scenes',
    authorName: author ? author.split(/\s+/).pop() || author : fallbackAuthor,
  };
}

/**
 * The heading word of an imported division's label: `Stave 1` → `Stave`, `Act 3` → `Act`. Falls back
 * when the label has no number after a word.
 */
export function unitOf(label: string | undefined, fallback: string): string {
  const match = /^([A-Za-z]+)\s+(?:[0-9]+|[IVXLCDM]+)\b/.exec((label || '').trim());
  const word = match?.[1];
  return word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : fallback;
}

export const TextWordsContext = createContext<TextWords>(wordsFor());

export function useTextWords(): TextWords {
  return useContext(TextWordsContext);
}
