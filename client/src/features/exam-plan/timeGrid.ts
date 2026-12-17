import { toMinutes } from './dates';

/** The grid's everyday hours. A session outside them stretches the grid rather than going missing. */
const FIRST_HOUR = 8;
const LAST_HOUR = 20;

export type Timed = { startTime: string; durationMinutes: number };

export type Placed<T> = { item: T; start: number; end: number; lane: number; lanes: number };

/** Put blocks that overlap side by side, and give the rest the whole width. */
export function placeBlocks<T extends Timed>(items: T[]): Placed<T>[] {
  const blocks: Placed<T>[] = items
    .map((item) => {
      const start = toMinutes(item.startTime);
      return { item, start, end: Math.min(start + item.durationMinutes, 24 * 60), lane: 0, lanes: 1 };
    })
    .filter((block) => Number.isFinite(block.start))
    .sort((a, b) => a.start - b.start || b.end - a.end);

  let cluster: Placed<T>[] = [];
  let laneEnds: number[] = [];
  const close = () => {
    const lanes = laneEnds.length;
    cluster.forEach((block) => {
      block.lanes = lanes;
    });
    cluster = [];
    laneEnds = [];
  };

  for (const block of blocks) {
    if (cluster.length > 0 && block.start >= Math.max(...laneEnds)) close();
    const free = laneEnds.findIndex((end) => end <= block.start);
    block.lane = free === -1 ? laneEnds.length : free;
    laneEnds[block.lane] = block.end;
    cluster.push(block);
  }
  close();
  return blocks;
}

/** The hour rows to draw. */
export function gridHours(items: Timed[]): number[] {
  let first = FIRST_HOUR;
  let last = LAST_HOUR;
  for (const { start, end } of placeBlocks(items)) {
    first = Math.min(first, Math.floor(start / 60));
    last = Math.max(last, Math.ceil(end / 60) - 1);
  }
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}
