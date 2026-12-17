import { useId, type CSSProperties, type ReactNode } from 'react';
import { cx } from '../../../ui/cx';
import { subjectMark } from '../../../ui/CurriculumCards/marks';
import { SEGMENT_COLOURS } from '../segments';
import { topicMark } from '../topics';
import type { WheelSegment } from '../types';
import { sliceDegrees } from '../wheel';
import styles from './Roulette.module.css';

function polar(cx_: number, cy: number, radius: number, angle: number): [number, number] {
  const rad = ((angle - 90) * Math.PI) / 180;
  return [cx_ + radius * Math.cos(rad), cy + radius * Math.sin(rad)];
}

function slicePath(index: number, count: number, radius = 94): string {
  if (count <= 1) {
    return `M 100 ${100 - radius} A ${radius} ${radius} 0 1 1 100 ${100 + radius} A ${radius} ${radius} 0 1 1 100 ${100 - radius} Z`;
  }
  const slice = sliceDegrees(count);
  const start = index * slice;
  const end = start + slice;
  const [x1, y1] = polar(100, 100, radius, start);
  const [x2, y2] = polar(100, 100, radius, end);
  const large = slice > 180 ? 1 : 0;
  return `M 100 100 L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`;
}

/**
 * The upright label box for one wedge: centred on the wedge bisector, sitting in its fat outer
 * half so it clears the hub, and wide enough that full topic words wrap instead of being clipped.
 */
function labelMetrics(count: number): {
  width: number;
  height: number;
  radius: number;
  fontSize: number;
  lines: number;
} {
  const slice = sliceDegrees(Math.max(count, 1));
  // Centre the label in the wedge's fat band — clear of the ~27u hub and inside the 93u rim clip —
  // and keep it narrow enough that full topic words wrap across up to three lines, never clipped.
  const radius = count <= 3 ? 61 : count <= 4 ? 62 : 62;
  const chord = 2 * radius * Math.sin((slice * Math.PI) / 360);
  const widthCap = count <= 3 ? 64 : count <= 4 ? 70 : 72;
  const width = Math.max(48, Math.min(chord * 0.96, widthCap));
  const height = count <= 3 ? 62 : count <= 4 ? 56 : 52;
  const fontSize = count <= 3 ? 9.5 : count <= 4 ? 8.5 : 7.5;
  const lines = 3;
  return { width, height, radius, fontSize, lines };
}

function sliceIcon(segment: WheelSegment): ReactNode {
  return topicMark(segment.unitName) ?? subjectMark(segment.subjectName);
}

/**
 * The wheel: one flat coloured segment per topic (#559). Labels stay upright (product mock) —
 * icon over bold topic — and are clipped to the wedge so long names cannot spill into neighbours.
 */
export function Wheel({
  segments,
  rotation,
  instant,
  onLanded,
}: {
  segments: WheelSegment[];
  rotation: number;
  instant?: boolean;
  onLanded?: () => void;
}) {
  const uid = useId().replace(/:/g, '');
  const count = Math.max(segments.length, 1);
  const slice = sliceDegrees(count);
  const box = labelMetrics(count);
  const spin: CSSProperties = { transform: `rotate(${rotation}deg)` };

  return (
    <div className={styles.wheelWrap}>
      <div className={styles.wheelGlow} aria-hidden />
      <svg className={styles.pointer} viewBox="0 0 36 28" aria-hidden>
        <polygon points="18,26 3,4 33,4" />
      </svg>
      <svg
        className={cx(styles.wheel, instant && styles.wheelInstant)}
        viewBox="0 0 200 200"
        role="img"
        aria-label={
          segments.length > 0
            ? `Revision wheel: ${segments.map((segment) => segment.unitName).join(', ')}`
            : 'Revision wheel'
        }
        style={spin}
        onTransitionEnd={(event) => {
          if (event.propertyName === 'transform') onLanded?.();
        }}
      >
        <defs>
          {segments.map((segment, index) => (
            <clipPath key={`def-${segment.unitId}`} id={`slice-clip-${uid}-${segment.unitId}`}>
              <path d={slicePath(index, count, 96)} />
            </clipPath>
          ))}
        </defs>

        <circle cx="100" cy="100" r="98" className={styles.wheelDisc} />

        {segments.map((segment, index) => {
          const mid = index * slice + slice / 2;
          const [lx, ly] = polar(100, 100, box.radius, mid);
          const colour = SEGMENT_COLOURS[index % SEGMENT_COLOURS.length];

          return (
            // Clip the wedge and its label together so a long name can never bleed into a
            // neighbour; the label counter-rotates inside that clip to stay upright (#456).
            <g key={segment.unitId} clipPath={`url(#slice-clip-${uid}-${segment.unitId})`}>
              <path
                d={slicePath(index, count)}
                fill={colour}
                stroke="#ffffff"
                strokeWidth="3.4"
              />
              <foreignObject
                x={lx - box.width / 2}
                y={ly - box.height / 2}
                width={box.width}
                height={box.height}
                className={styles.sliceLabelCounter}
                style={{ transform: `rotate(${-rotation}deg)` }}
              >
                <div className={styles.sliceLabel} style={{ fontSize: `${box.fontSize}px` }}>
                  <span className={styles.sliceIcon} aria-hidden>
                    {sliceIcon(segment)}
                  </span>
                  <span
                    className={styles.sliceTopic}
                    style={{ ['--slice-lines' as string]: box.lines }}
                  >
                    {segment.unitName}
                  </span>
                </div>
              </foreignObject>
            </g>
          );
        })}
        <circle cx="100" cy="100" r="99.2" className={styles.wheelRim} />
      </svg>
      <div className={styles.wheelSheen} aria-hidden />
      <div className={styles.hub} data-testid="wheel-hub" aria-hidden>
        <span className={styles.hubBadge}>
          <img className={styles.hubLogo} src="/logos/logo-new.png" alt="" width={72} height={72} />
        </span>
      </div>
    </div>
  );
}
