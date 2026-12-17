import { cx } from '../../ui/cx';
import { ObjectGrid, ObjectGroups } from './Glyphs';
import { Angle, Array2D, BarChart, ClockFace, FractionShape, PlaceValue } from './Diagrams';
import { ShapeRow } from './Shapes';
import { visualLabel, type QuestionVisual } from './index';
import styles from './Visuals.module.css';

/**
 * Draws a visual the generator supplied, or one worked out from the words.
 *
 * Inline SVG rather than an image file: it is drawn from numbers, so there is nothing to fetch,
 * nothing to cache and nothing to go stale when the question or the card changes. It also
 * inherits the surrounding colours, which an image could not.
 *
 * Renders nothing for a visual it cannot draw exactly — the caller decides what an absent picture
 * means, because the answer differs: a quiz question that was *written* with a picture is dropped
 * before it reaches the browser, while a helper diagram that declines is simply not shown.
 */
export function VisualFigure({
  visual,
  playful = false,
  className,
}: {
  visual: QuestionVisual | null;
  /** The warm, counted-object look. The caller knows the year; this component does not. */
  playful?: boolean;
  className?: string;
}) {
  if (!visual) return null;
  // Everything except the two inline helper diagrams gets the roomier frame: these are the
  // thing being read, not a hint beside it.
  const counting = visual.kind !== 'counters' && visual.kind !== 'numberLine';

  return (
    <figure
      className={cx(counting ? styles.visualCount : styles.visual, className)}
      aria-label={visualLabel(visual)}
      role="img"
      data-testid="question-visual"
    >
      {render(visual, playful)}
    </figure>
  );
}

function render(visual: QuestionVisual, playful: boolean) {
  if (visual.kind === 'objects') {
    return (
      <ObjectGrid
        object={visual.object}
        count={visual.count}
        columns={visual.columns}
        playful={playful}
      />
    );
  }
  if (visual.kind === 'groups') {
    return <ObjectGroups object={visual.object} groups={visual.groups} playful={playful} />;
  }
  if (visual.kind === 'shapes') {
    return <ShapeRow shapes={visual.shapes} labels={visual.labels} playful={playful} />;
  }
  if (visual.kind === 'clock') return <ClockFace hour={visual.hour} minute={visual.minute} />;
  if (visual.kind === 'array') return <Array2D rows={visual.rows} columns={visual.columns} />;
  if (visual.kind === 'placeValue') return <PlaceValue tens={visual.tens} ones={visual.ones} />;
  if (visual.kind === 'angle') return <Angle degrees={visual.degrees} />;
  if (visual.kind === 'fractionShape') {
    return <FractionShape parts={visual.parts} shaded={visual.shaded} round={visual.round} />;
  }
  if (visual.kind === 'barChart') return <BarChart bars={visual.bars} />;
  if (visual.kind === 'counters') return <Counters left={visual.left} right={visual.right} />;
  if (visual.kind === 'numberLine') return <NumberLine visual={visual} />;
  return <FractionBar parts={visual.parts} shaded={visual.shaded} of={visual.of} />;
}

/**
 * Two groups of dots, with a gap between them.
 *
 * The gap is the whole point: it is what makes them two groups to be joined rather than one pile
 * already counted, which is the idea the question is asking about.
 */
function Counters({ left, right }: { left: number; right: number }) {
  const dot = (key: string, index: number, group: 'a' | 'b') => (
    <circle
      key={key}
      cx={16 + (index % 5) * 30}
      cy={16 + Math.floor(index / 5) * 30}
      r={11}
      className={group === 'a' ? styles.counterA : styles.counterB}
    />
  );
  const rows = Math.max(Math.ceil(left / 5), Math.ceil(right / 5));
  const height = rows * 30 + 8;

  return (
    <svg viewBox={`0 0 340 ${height}`} className={styles.visualSvg} aria-hidden focusable="false">
      <g>{Array.from({ length: left }, (_, i) => dot(`a${i}`, i, 'a'))}</g>
      <g transform="translate(180 0)">
        {Array.from({ length: right }, (_, i) => dot(`b${i}`, i, 'b'))}
      </g>
    </svg>
  );
}

/** A number line with the jump drawn on it, which is how counting on is taught. */
function NumberLine({ visual }: { visual: Extract<QuestionVisual, { kind: 'numberLine' }> }) {
  const { from, to, start, step, operator } = visual;
  const span = Math.max(1, to - from);
  const x = (value: number) => 20 + ((value - from) / span) * 300;
  const end = operator === '+' ? start + step : start - step;
  const ticks = Array.from({ length: span + 1 }, (_, i) => from + i);

  return (
    <svg viewBox="0 0 340 86" className={styles.visualSvg} aria-hidden focusable="false">
      <line x1={20} y1={58} x2={320} y2={58} className={styles.lineAxis} />
      {ticks.map((value) => (
        <g key={value}>
          <line x1={x(value)} y1={52} x2={x(value)} y2={64} className={styles.lineTick} />
          {/* Every label at 0–20 would collide; fives are what a learner counts in anyway. */}
          {value % 5 === 0 ? (
            <text x={x(value)} y={80} textAnchor="middle" className={styles.lineLabel}>
              {value}
            </text>
          ) : null}
        </g>
      ))}
      <path
        d={`M ${x(start)} 48 Q ${(x(start) + x(end)) / 2} 12 ${x(end)} 48`}
        fill="none"
        className={styles.lineJump}
      />
      <circle cx={x(start)} cy={58} r={5} className={styles.lineFrom} />
      <circle cx={x(end)} cy={58} r={5} className={styles.lineTo} />
    </svg>
  );
}

/** One bar in equal parts, some shaded. The oldest fraction picture there is, and the clearest. */
function FractionBar({ parts, shaded, of }: { parts: number; shaded: number; of?: number }) {
  const width = 300 / parts;
  return (
    <svg viewBox="0 0 340 72" className={styles.visualSvg} aria-hidden focusable="false">
      {Array.from({ length: parts }, (_, i) => (
        <rect
          key={i}
          x={20 + i * width}
          y={16}
          width={width - 2}
          height={34}
          rx={4}
          className={i < shaded ? styles.barShaded : styles.barEmpty}
        />
      ))}
      {of ? (
        <text x={170} y={66} textAnchor="middle" className={styles.lineLabel}>
          of {of}
        </text>
      ) : null}
    </svg>
  );
}
