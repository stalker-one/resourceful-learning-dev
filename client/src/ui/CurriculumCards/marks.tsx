import type { ReactNode } from 'react';
import {
  IoCalculatorOutline,
  IoEarthOutline,
  IoFlaskOutline,
  IoGlobeOutline,
  IoLanguageOutline,
  IoLeafOutline,
  IoLibraryOutline,
  IoNuclearOutline,
} from 'react-icons/io5';

/**
 * The mark a subject wears on a card, anywhere in the product (#327).
 *
 * The colour already had one home — `subjectTone` — but the icon did not: the Worksheet Builder
 * and the Revision Roulette each kept their own copy of this list, and Test Me had no icons at
 * all. One list, so Chemistry is the same flask in every tool.
 *
 * Matched on what a name contains rather than on an exact string, because the hub names its
 * subjects freely. This is decoration: an unmatched name gets a book, and nothing here is
 * curriculum — no name, no ordering and no id comes from this file.
 */
const MARKS: Array<[RegExp, ReactNode]> = [
  [/math/i, <IoCalculatorOutline key="maths" />],
  [/biolog/i, <IoLeafOutline key="biology" />],
  [/chem/i, <IoFlaskOutline key="chemistry" />],
  [/physic/i, <IoNuclearOutline key="physics" />],
  [/science/i, <IoFlaskOutline key="science" />],
  [/geograph/i, <IoEarthOutline key="geography" />],
  [/histor/i, <IoGlobeOutline key="history" />],
  [/english|language|literac|writing|reading/i, <IoLanguageOutline key="english" />],
];

export function subjectMark(name: string): ReactNode {
  return MARKS.find(([pattern]) => pattern.test(name))?.[1] ?? <IoLibraryOutline />;
}
