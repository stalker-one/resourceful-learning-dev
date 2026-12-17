import type { ReactElement } from 'react';
import { GROUP_COLUMNS, type VisualObject } from './index';
import styles from './Visuals.module.css';

/**
 * The things a counting question is made of, drawn rather than fetched.
 *
 * Every shape here is a handful of SVG coordinates on a 20×20 box. That is the whole point of
 * #911: when the generator says eight stars, eight stars appear, because the browser counts to
 * eight — not because an image model was asked nicely and a picture of roughly some stars came
 * back. Nothing to load, nothing to cache, nothing to get out of step with the answer key.
 */

const SHAPES: Record<VisualObject, (key: string, x: number, y: number) => ReactElement> = {
  circle: (key, x, y) => <circle key={key} cx={x} cy={y} r={9} />,
  square: (key, x, y) => <rect key={key} x={x - 8} y={y - 8} width={16} height={16} rx={3} />,
  triangle: (key, x, y) => <polygon key={key} points={`${x},${y - 9} ${x + 9},${y + 8} ${x - 9},${y + 8}`} />,
  star: (key, x, y) => <path key={key} d={starPath(x, y, 10, 4.4)} />,
  heart: (key, x, y) => (
    <path
      key={key}
      d={`M ${x} ${y + 8} C ${x - 12} ${y - 1} ${x - 7} ${y - 10} ${x} ${y - 4} C ${x + 7} ${y - 10} ${x + 12} ${y - 1} ${x} ${y + 8} Z`}
    />
  ),
  apple: (key, x, y) => (
    <g key={key}>
      <circle cx={x} cy={y + 1} r={8} />
      <rect x={x - 1} y={y - 11} width={2} height={5} rx={1} />
    </g>
  ),
  flower: (key, x, y) => (
    <g key={key}>
      {[0, 1, 2, 3, 4].map((petal) => {
        const angle = (petal / 5) * Math.PI * 2 - Math.PI / 2;
        return (
          <circle key={petal} cx={x + Math.cos(angle) * 5.5} cy={y + Math.sin(angle) * 5.5} r={4.2} />
        );
      })}
    </g>
  ),
  counter: (key, x, y) => (
    <g key={key}>
      <circle cx={x} cy={y} r={9} />
      <circle cx={x} cy={y} r={4} className={styles.glyphHole} />
    </g>
  ),
};

function starPath(cx: number, cy: number, outer: number, inner: number): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    points.push(`${(cx + Math.cos(angle) * radius).toFixed(2)},${(cy + Math.sin(angle) * radius).toFixed(2)}`);
  }
  return `M ${points.join(' L ')} Z`;
}

const CELL = 30;
const PAD = 6;

/** A grid of one shape, `columns` across. The layout the label describes, exactly. */
export function ObjectGrid({
  object,
  count,
  columns,
  playful = false,
}: {
  object: VisualObject;
  count: number;
  columns: number;
  playful?: boolean;
}) {
  const perRow = Math.max(1, Math.min(columns, count));
  const rows = Math.ceil(count / perRow);
  const width = perRow * CELL + PAD * 2;
  const height = rows * CELL + PAD * 2;
  const draw = SHAPES[object] ?? SHAPES.circle;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={styles.objectSvg}
      style={{ maxWidth: `${Math.min(width * 1.6, 420)}px` }}
      aria-hidden
      focusable="false"
    >
      <g className={playful ? `${styles.glyph} ${styles.glyphPlayful}` : styles.glyph}>
        {Array.from({ length: count }, (_, i) =>
          draw(`o${i}`, PAD + (i % perRow) * CELL + CELL / 2, PAD + Math.floor(i / perRow) * CELL + CELL / 2),
        )}
      </g>
    </svg>
  );
}

/**
 * Two to four labelled groups, side by side.
 *
 * Labelled with the words the options use, because the question is "which group has fewer" and a
 * learner has to be able to say which one they picked.
 */
export function ObjectGroups({
  object,
  groups,
  playful = false,
}: {
  object: VisualObject;
  groups: { label: string; count: number }[];
  playful?: boolean;
}) {
  return (
    <div className={styles.groupRow}>
      {groups.map((group) => (
        <div key={group.label} className={styles.group}>
          <ObjectGrid
            object={object}
            count={group.count}
            columns={GROUP_COLUMNS}
            playful={playful}
          />
          <span className={styles.groupLabel}>{group.label}</span>
        </div>
      ))}
    </div>
  );
}
