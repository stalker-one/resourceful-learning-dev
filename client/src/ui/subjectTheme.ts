import type { IconType } from 'react-icons';
import {
  IoBookOutline,
  IoBriefcaseOutline,
  IoCalculatorOutline,
  IoChatbubblesOutline,
  IoColorPaletteOutline,
  IoEarthOutline,
  IoFlashOutline,
  IoFlaskOutline,
  IoHourglassOutline,
  IoLaptopOutline,
  IoLayersOutline,
  IoLeafOutline,
  IoMusicalNotesOutline,
  IoSparklesOutline,
} from 'react-icons/io5';
import { toneFor, type Tone } from './subjectTone';

/**
 * A subject's colour and picture on the flashcard screens (#968): the deck's art panel, its tag,
 * and the study screen's icon tile and watermark. The colour is the product-wide one
 * (`ui/subjectTone`), so Biology is the same green here as in every other tool; the icon is ours.
 * Tone names map to CSS Module classes `tone-<tone>`.
 */
export type SubjectTheme = { tone: Tone; Icon: IconType };

const ICONS: Array<[RegExp, IconType]> = [
  [/biolog/i, IoLeafOutline],
  [/chem/i, IoFlaskOutline],
  [/physic/i, IoFlashOutline],
  [/science/i, IoFlaskOutline],
  [/math|numera/i, IoCalculatorOutline],
  [/french|spanish|german|mfl|languages/i, IoChatbubblesOutline],
  [/english|literac|reading|phonic|spelling|grammar|writing/i, IoBookOutline],
  [/geograph/i, IoEarthOutline],
  [/histor/i, IoHourglassOutline],
  [/comput|technolog|coding/i, IoLaptopOutline],
  [/business|econom/i, IoBriefcaseOutline],
  [/relig/i, IoSparklesOutline],
  [/music/i, IoMusicalNotesOutline],
  [/\bart\b|design|drama/i, IoColorPaletteOutline],
];

export function subjectTheme(subject: string | undefined | null): SubjectTheme {
  const name = subject || '';
  return {
    tone: toneFor(name, name || 'flashcards'),
    Icon: ICONS.find(([pattern]) => pattern.test(name))?.[1] ?? IoLayersOutline,
  };
}
