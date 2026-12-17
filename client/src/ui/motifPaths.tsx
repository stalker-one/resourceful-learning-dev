import type { ReactElement, SVGProps } from 'react';
import type { Motif } from './topicMotif';

/**
 * The drawings behind `topicMotif` (#973).
 *
 * A file of its own so `topicMotif.ts` stays a table of rules with no JSX in it: the matching is
 * what the tests care about, and a module exporting both a component and a handful of functions
 * costs fast refresh for everything that imports it.
 *
 * One 24-unit box each, outlined, so they sit beside `react-icons`' outline set without looking
 * like a different family.
 */

type MotifIconProps = SVGProps<SVGSVGElement> & { motif: Motif };

export function TopicMotif({ motif, ...props }: MotifIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      {...props}
    >
      {PATHS[motif]}
    </svg>
  );
}

const PATHS: Record<Motif, ReactElement> = {
  // A circle cut into quarters with one filled: the picture of a fraction.
  fractions: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5v17M3.5 12h17" />
      <path d="M12 12V3.5A8.5 8.5 0 0 1 20.5 12Z" fill="currentColor" stroke="none" />
    </>
  ),
  shapes: (
    <>
      <path d="M6 4 9.8 10.5H2.2Z" />
      <rect x="13" y="4" width="7.5" height="7" rx="1" />
      <circle cx="12" cy="17" r="4.6" />
    </>
  ),
  time: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7v5.2l3.2 2" />
    </>
  ),
  money: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.5 16h5.2M9.5 12.4h4M14 8.4a2.6 2.6 0 0 0-4.3 2v5.6" />
    </>
  ),
  measure: (
    <>
      <rect x="2.5" y="8" width="19" height="8" rx="1.5" />
      <path d="M7 8v3.2M11 8v4.4M15 8v3.2M19 8v4.4" />
    </>
  ),
  graph: (
    <>
      <path d="M4 20V4" />
      <path d="M4 20h16" />
      <rect x="7" y="12" width="3" height="5" rx="0.6" fill="currentColor" stroke="none" />
      <rect x="12" y="8" width="3" height="9" rx="0.6" fill="currentColor" stroke="none" />
      <rect x="17" y="14" width="3" height="3" rx="0.6" fill="currentColor" stroke="none" />
    </>
  ),
  algebra: (
    <>
      <path d="M4 7.5 12 17M12 7.5 4 17" />
      <path d="M15 8.5a2 2 0 1 1 3.4 1.4L15 13.5h3.8" />
      <path d="M15 17.5h5" />
    </>
  ),
  numbers: (
    <>
      <rect x="2.5" y="3.5" width="8" height="8" rx="1.6" />
      <rect x="13.5" y="3.5" width="8" height="8" rx="1.6" />
      <rect x="2.5" y="14" width="8" height="6.5" rx="1.6" />
      <path d="M15.5 17.2h4.5M17.7 15v4.5" />
    </>
  ),
  vectors: (
    <>
      <path d="M4 20 16 8" />
      <path d="M11 7h6v6" />
      <path d="M4 20h4M4 20v-4" />
    </>
  ),
  cells: (
    <>
      <ellipse cx="12" cy="12" rx="9" ry="7.5" />
      <circle cx="11" cy="11.5" r="2.6" fill="currentColor" stroke="none" />
      <circle cx="16.5" cy="14" r="1.1" />
      <circle cx="7" cy="14.5" r="1.1" />
    </>
  ),
  plants: (
    <>
      <path d="M12 21v-8" />
      <path d="M12 13c0-4 2.5-6.5 7-7 .5 4.5-2 7-7 7Z" />
      <path d="M12 16c-3.5 0-5.5-2-6-5.5 3.5.3 5.5 2 6 5.5Z" />
    </>
  ),
  animals: (
    <>
      <ellipse cx="12" cy="16" rx="4.2" ry="3.6" />
      <ellipse cx="6.2" cy="11" rx="2" ry="2.6" />
      <ellipse cx="17.8" cy="11" rx="2" ry="2.6" />
      <ellipse cx="9.4" cy="7" rx="1.8" ry="2.4" />
      <ellipse cx="14.6" cy="7" rx="1.8" ry="2.4" />
    </>
  ),
  body: (
    <>
      <path d="M12 20s-7.5-4.6-7.5-9.4A4.1 4.1 0 0 1 12 8.2a4.1 4.1 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20Z" />
      <path d="M4.5 13h3.2l1.4-2.4 1.8 4.4 1.6-3 1.1 1h5.9" />
    </>
  ),
  forces: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.5v4.5M12 17v4.5M2.5 12H7M17 12h4.5" />
      <path d="M10 4.5 12 2.5l2 2M10 19.5l2 2 2-2M4.5 10l-2 2 2 2M19.5 10l2 2-2 2" />
    </>
  ),
  energy: (
    <>
      <path d="M13.5 2.5 5 13.5h5.5L9.8 21.5 19 10h-6Z" />
    </>
  ),
  matter: (
    <>
      <circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none" />
      <ellipse cx="12" cy="12" rx="9.5" ry="4" />
      <ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(60 12 12)" />
      <ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-60 12 12)" />
    </>
  ),
  space: (
    <>
      <circle cx="12" cy="12" r="5.5" />
      <ellipse cx="12" cy="12" rx="10.5" ry="3.6" transform="rotate(-22 12 12)" />
    </>
  ),
  rocks: (
    <>
      <path d="M2.5 19 9 8l4.2 6.6L15.5 11l6 8Z" />
      <path d="M6.6 13.4 9 8l2.4 3.8" fill="currentColor" stroke="none" opacity="0.45" />
    </>
  ),
  weather: (
    <>
      <circle cx="8" cy="8" r="3" />
      <path d="M8 2.6v1.6M8 11.8v1.6M2.6 8h1.6M11.8 8h1.6" />
      <path d="M9.5 19a3.6 3.6 0 0 1 .5-7.1 4.8 4.8 0 0 1 9 1.6A2.8 2.8 0 0 1 18.3 19Z" />
    </>
  ),
  maps: (
    <>
      <path d="M2.5 6 9 3.5l6 2.5 6.5-2.5v14L15 20l-6-2.5L2.5 20Z" />
      <path d="M9 3.5v14M15 6v14" />
    </>
  ),
  timeline: (
    <>
      <path d="M6.5 3h11M6.5 21h11" />
      <path d="M8 3c0 5 8 5 8 0M8 21c0-5 8-5 8 0" />
      <path d="M12 8v8" />
    </>
  ),
  grammar: (
    <>
      <path d="M4 20V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H8Z" />
      <path d="M8.5 11.5h7M8.5 8.5h4" />
    </>
  ),
  reading: (
    <>
      <path d="M2.5 5.5h6A3.5 3.5 0 0 1 12 9v10a3 3 0 0 0-3-2.6H2.5Z" />
      <path d="M21.5 5.5h-6A3.5 3.5 0 0 0 12 9v10a3 3 0 0 1 3-2.6h6.5Z" />
    </>
  ),
  writing: (
    <>
      <path d="M4 20h4L19.3 8.7a2.4 2.4 0 0 0-3.4-3.4L4.6 16.6Z" />
      <path d="M14.6 6.6 18 10" />
    </>
  ),
  speaking: (
    <>
      <path d="M3 5.5h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8l-5 4v-4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z" />
      <path d="M6.5 12 9 6.5 11.5 12M7.3 10.2h3.4" />
    </>
  ),
  code: (
    <>
      <path d="M8.5 8 3.5 12l5 4M15.5 8l5 4-5 4" />
      <path d="M13.5 4.5 10.5 19.5" />
    </>
  ),
  music: (
    <>
      <path d="M9 18V5.5l10-2V16" />
      <circle cx="6.4" cy="18" r="2.6" />
      <circle cx="16.4" cy="16" r="2.6" />
    </>
  ),
  art: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.7 0 1.7-1.7 1.1-2.8s0-2.8 1.7-2.8H18a3 3 0 0 0 3-3A9 9 0 0 0 12 3Z" />
      <circle cx="8" cy="9" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="13" cy="7" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="6.5" cy="14" r="1.3" fill="currentColor" stroke="none" />
    </>
  ),
  cards: (
    <>
      <rect x="2.5" y="6" width="12" height="15" rx="2.2" transform="rotate(-7 8.5 13.5)" />
      <rect x="9" y="3" width="12" height="15" rx="2.2" transform="rotate(6 15 10.5)" />
    </>
  ),
};
