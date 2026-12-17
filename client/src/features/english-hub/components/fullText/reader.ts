import type { FullTextLine } from '../../types';

export type ReaderMode = 'read' | 'understand' | 'analyse';

export const TEXT_SIZES = ['sizeSm', 'sizeMd', 'sizeLg', 'sizeXl'] as const;

export type Block =
  | { kind: 'direction'; line: FullTextLine }
  | { kind: 'paragraph'; line: FullTextLine }
  | { kind: 'speech'; speaker: string; lines: FullTextLine[] };

/** A speaker heading starts a speech; following lines without a speaker continue it. */
export function groupLines(lines: FullTextLine[]): Block[] {
  const blocks: Block[] = [];
  for (const line of lines) {
    if (line.kind === 'direction' || line.kind === 'paragraph') {
      blocks.push({ kind: line.kind, line });
      continue;
    }
    const last = blocks[blocks.length - 1];
    if (!line.speaker && last?.kind === 'speech') last.lines.push(line);
    else blocks.push({ kind: 'speech', speaker: line.speaker ?? '', lines: [line] });
  }
  return blocks;
}
