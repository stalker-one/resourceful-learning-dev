import {
  IoAnalyticsOutline,
  IoBarChartOutline,
  IoBodyOutline,
  IoBulbOutline,
  IoCalculatorOutline,
  IoColorPaletteOutline,
  IoEarthOutline,
  IoFitnessOutline,
  IoFlameOutline,
  IoFlashOutline,
  IoFlaskOutline,
  IoGitCompareOutline,
  IoGlobeOutline,
  IoLeafOutline,
  IoLibraryOutline,
  IoMagnetOutline,
  IoNuclearOutline,
  IoPulseOutline,
  IoShapesOutline,
  IoThermometerOutline,
  IoTimeOutline,
  IoWaterOutline,
} from 'react-icons/io5';
import type { ReactNode } from 'react';
import type { Tone } from '../../ui/subjectTone';

/**
 * A topic's own mark and colour on the build screen (#304).
 *
 * Every card in a subject used to carry that subject's one icon in that subject's one colour, so
 * a screen of twenty topics was twenty identical tiles and the eye had nothing to catch on. The
 * team's design gives each topic its own, which is what makes the grid readable at a glance.
 *
 * Matched on what the unit's name contains, the same way `subjectMark` matches a subject: the
 * hub names its units freely and this is decoration, so an unmatched name simply falls back to
 * the subject's own mark rather than being wrong about anything.
 *
 * This is presentation only. Nothing here is curriculum: no name, no description and no ordering
 * comes from this list — the hub mirror remains the only source of those.
 */
const MARKS: Array<[RegExp, ReactNode, Tone]> = [
  [/cell|microb|bacteri/i, <IoShapesOutline key="cells" />, 'violet'],
  [/respir|breath|lung|circulat|heart|blood/i, <IoPulseOutline key="respiration" />, 'rose'],
  [/digest|nutrition|diet|food/i, <IoFitnessOutline key="digestion" />, 'amber'],
  [/muscle|skelet|bone|body|anatom/i, <IoBodyOutline key="body" />, 'teal'],
  [/photosynth|plant|leaf|crop/i, <IoLeafOutline key="plants" />, 'green'],
  [/ecosystem|habitat|biodivers|environment|conservation/i, <IoEarthOutline key="eco" />, 'green'],
  [/evolution|inherit|hered|gene|dna|variation/i, <IoGitCompareOutline key="genetics" />, 'violet'],
  [/disease|health|drug|medicine|immun/i, <IoFitnessOutline key="health" />, 'rose'],
  [/atom|element|compound|periodic|bond/i, <IoNuclearOutline key="atoms" />, 'violet'],
  [/reaction|acid|alkali|ph |salt|chemical/i, <IoFlaskOutline key="reaction" />, 'rose'],
  [/energy|kinetic energy|potential energy/i, <IoNuclearOutline key="energy" />, 'amber'],
  [/heat|thermal|temperature/i, <IoThermometerOutline key="heat" />, 'amber'],
  [/electric|circuit|current|voltage/i, <IoFlashOutline key="electricity" />, 'amber'],
  [/magnet/i, <IoMagnetOutline key="magnetism" />, 'blue'],
  [/wave|sound|light|optic/i, <IoAnalyticsOutline key="waves" />, 'teal'],
  [/force|motion|speed|gravity|pressure/i, <IoFlameOutline key="forces" />, 'rose'],
  [/space|planet|solar|astronom|universe/i, <IoGlobeOutline key="space" />, 'amber'],
  [/water|liquid|solution|state/i, <IoWaterOutline key="water" />, 'blue'],
  [/fraction|decimal|percent|ratio|proportion/i, <IoCalculatorOutline key="number" />, 'blue'],
  [/algebra|equation|formula|expression/i, <IoCalculatorOutline key="algebra" />, 'violet'],
  [/brain|nervous|neuron/i, <IoBulbOutline key="brain" />, 'violet'],
  [/geometr|shape|angle|construct|triangl|circle/i, <IoShapesOutline key="shape" />, 'teal'],
  [/statistic|data|graph|chart|average|probabilit/i, <IoBarChartOutline key="data" />, 'green'],
  [/measure|time|clock|unit/i, <IoTimeOutline key="measure" />, 'amber'],
  [/map|place|country|climate|population|settlement/i, <IoGlobeOutline key="geography" />, 'teal'],
  [/art|design|colour|color|draw/i, <IoColorPaletteOutline key="art" />, 'rose'],
  [/read|writ|poem|poetry|story|literatur|grammar|spell/i, <IoLibraryOutline key="english" />, 'violet'],
  [/idea|think|reason|logic|problem/i, <IoBulbOutline key="thinking" />, 'amber'],
];

/** The icon for this topic, or `null` where nothing matches and the subject's mark should show. */
export function topicMark(name: string): ReactNode | null {
  return MARKS.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}

/** The colour for this topic, or `null` to fall back to the subject's own. */
export function topicTone(name: string): Tone | null {
  return MARKS.find(([pattern]) => pattern.test(name))?.[2] ?? null;
}
