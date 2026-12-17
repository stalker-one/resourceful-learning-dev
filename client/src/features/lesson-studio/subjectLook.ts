/**
 * Subject colours and icons (design slide 13: "use colours purposefully for subjects"). The same
 * subject always gets the same tile, on the timetable, in My Lessons and on class cards.
 */

import type { IconType } from 'react-icons';
import {
  IoBookOutline,
  IoCalculatorOutline,
  IoColorPaletteOutline,
  IoDesktopOutline,
  IoEarthOutline,
  IoFlaskOutline,
  IoFootballOutline,
  IoHeartOutline,
  IoLanguageOutline,
  IoLibraryOutline,
  IoMusicalNotesOutline,
  IoSchoolOutline,
} from 'react-icons/io5';
import s from './styles/studio.module.css';

export type SubjectLook = { tone: string; Icon: IconType; colour: string };

const LOOKS: Array<{ match: RegExp; look: SubjectLook }> = [
  { match: /art|design|photograph/i, look: { tone: s.toneOrange, Icon: IoColorPaletteOutline, colour: 'orange' } },
  { match: /english|literacy|reading|writing|phonics|drama/i, look: { tone: s.toneBlue, Icon: IoBookOutline, colour: 'blue' } },
  { match: /science|biology|chemistry|physics/i, look: { tone: s.toneGreen, Icon: IoFlaskOutline, colour: 'green' } },
  { match: /math|numeracy|statistic/i, look: { tone: s.toneViolet, Icon: IoCalculatorOutline, colour: 'violet' } },
  { match: /history|religio|citizen|philosoph/i, look: { tone: s.toneAmber, Icon: IoLibraryOutline, colour: 'amber' } },
  { match: /geograph/i, look: { tone: s.toneTeal, Icon: IoEarthOutline, colour: 'teal' } },
  { match: /comput|ict|technolog/i, look: { tone: s.toneSlate, Icon: IoDesktopOutline, colour: 'slate' } },
  { match: /french|spanish|german|arabic|urdu|language|mfl/i, look: { tone: s.tonePink, Icon: IoLanguageOutline, colour: 'pink' } },
  { match: /music/i, look: { tone: s.tonePink, Icon: IoMusicalNotesOutline, colour: 'pink' } },
  { match: /\bpe\b|physical|sport/i, look: { tone: s.toneGreen, Icon: IoFootballOutline, colour: 'green' } },
  { match: /pshe|wellbeing|rshe/i, look: { tone: s.tonePink, Icon: IoHeartOutline, colour: 'pink' } },
];

const DEFAULT: SubjectLook = { tone: s.toneViolet, Icon: IoSchoolOutline, colour: 'violet' };

export function subjectLook(subject: string | undefined): SubjectLook {
  const name = subject ?? '';
  return LOOKS.find((entry) => entry.match.test(name))?.look ?? DEFAULT;
}
