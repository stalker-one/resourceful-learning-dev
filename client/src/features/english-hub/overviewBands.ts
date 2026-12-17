import type { EnglishHubBlock } from './types';

/** Bands on the learner Overview board (Canva mock). Stored on `secondaryHref`. */
export const OVERVIEW_BANDS = ['plot', 'characters', 'themes'] as const;
export type OverviewBand = (typeof OVERVIEW_BANDS)[number];

const PREFIX = 'hub-band:';

export function encodeOverviewBand(band: OverviewBand): string {
  return `${PREFIX}${band}`;
}

export function isOverviewBandHref(href: string): boolean {
  return href.startsWith(PREFIX);
}

export function overviewBandOf(block: Pick<EnglishHubBlock, 'secondaryHref'>): OverviewBand {
  const href = block.secondaryHref || '';
  if (href === `${PREFIX}characters`) return 'characters';
  if (href === `${PREFIX}themes`) return 'themes';
  return 'plot';
}

export function groupOverviewBlocks(blocks: EnglishHubBlock[]): Record<OverviewBand, EnglishHubBlock[]> {
  const grouped: Record<OverviewBand, EnglishHubBlock[]> = { plot: [], characters: [], themes: [] };
  for (const block of blocks) grouped[overviewBandOf(block)].push(block);
  return grouped;
}
