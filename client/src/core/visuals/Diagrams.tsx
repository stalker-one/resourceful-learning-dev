import styles from './Visuals.module.css';

/**
 * The diagrams a primary question is actually made of (#954).
 *
 * Shapes answer "which one"; counting answers "how many". These are the rest of what a Key Stage
 * 1–3 maths question looks like on paper — a clock face, an array, tens and ones, an angle, a
 * fraction of a shape, a bar chart. Each is a few lines of geometry drawn from the numbers the
 * generator gave, so the picture cannot disagree with the question the way a fetched image can.
 *
 * None of them are decoration. If a card can be answered without the picture, the generator is
 * told to leave the picture out.
 */

/** An analogue face. The hour hand moves with the minutes, as a real one does. */
export function ClockFace({ hour, minute }: { hour: number; minute: number }) {
  const minuteAngle = (minute / 60) * 360;
  const hourAngle = ((hour % 12) / 12) * 360 + (minute / 60) * 30;
  const hand = (angle: number, length: number, className: string) => {
    const radians = (angle - 90) * (Math.PI / 180);
    return (
      <line
        x1={50}
        y1={50}
        x2={50 + Math.cos(radians) * length}
        y2={50 + Math.sin(radians) * length}
        className={className}
      />
    );
  };

  return (
    <svg viewBox="0 0 100 100" className={styles.diagram} aria-hidden focusable="false">
      <circle cx={50} cy={50} r={44} className={styles.clockFace} />
      {Array.from({ length: 12 }, (_, i) => {
        const radians = ((i / 12) * 360 - 90) * (Math.PI / 180);
        return (
          <text
            key={i}
            x={50 + Math.cos(radians) * 34}
            y={50 + Math.sin(radians) * 34 + 4}
            textAnchor="middle"
            className={styles.clockNumeral}
          >
            {i === 0 ? 12 : i}
          </text>
        );
      })}
      {hand(hourAngle, 22, styles.clockHour)}
      {hand(minuteAngle, 32, styles.clockMinute)}
      <circle cx={50} cy={50} r={3} className={styles.clockPin} />
    </svg>
  );
}

/** Rows of dots: what "3 lots of 4" looks like before it is written as a sum. */
export function Array2D({ rows, columns }: { rows: number; columns: number }) {
  const step = 24;
  const pad = 14;
  return (
    <svg
      viewBox={`0 0 ${columns * step + pad} ${rows * step + pad}`}
      className={styles.diagram}
      style={{ maxWidth: `${Math.min(columns * step + pad, 300)}px` }}
      aria-hidden
      focusable="false"
    >
      <g className={styles.glyph}>
        {Array.from({ length: rows * columns }, (_, i) => (
          <circle
            key={i}
            cx={pad / 2 + (i % columns) * step + step / 2}
            cy={pad / 2 + Math.floor(i / columns) * step + step / 2}
            r={8}
          />
        ))}
      </g>
    </svg>
  );
}

/** Tens rods and ones cubes — the blocks on a Key Stage 1 table. */
export function PlaceValue({ tens, ones }: { tens: number; ones: number }) {
  return (
    <div className={styles.placeRow}>
      <div className={styles.placeGroup}>
        <svg viewBox={`0 0 ${Math.max(tens, 1) * 18} 86`} className={styles.diagram} aria-hidden>
          {Array.from({ length: tens }, (_, t) => (
            <g key={t} className={styles.rod}>
              <rect x={t * 18 + 2} y={2} width={13} height={82} rx={2} />
              {Array.from({ length: 10 }, (_, i) => (
                <line key={i} x1={t * 18 + 2} y1={2 + i * 8.2} x2={t * 18 + 15} y2={2 + i * 8.2} />
              ))}
            </g>
          ))}
        </svg>
        <span className={styles.placeLabel}>{tens === 1 ? '1 ten' : `${tens} tens`}</span>
      </div>
      <div className={styles.placeGroup}>
        <svg viewBox="0 0 70 86" className={styles.diagram} aria-hidden>
          <g className={styles.cube}>
            {Array.from({ length: ones }, (_, i) => (
              <rect
                key={i}
                x={(i % 5) * 14 + 2}
                y={Math.floor(i / 5) * 14 + 2}
                width={11}
                height={11}
                rx={2}
              />
            ))}
          </g>
        </svg>
        <span className={styles.placeLabel}>{ones === 1 ? '1 one' : `${ones} ones`}</span>
      </div>
    </div>
  );
}

/** Two arms and the arc between them. No number written: reading it is the question. */
export function Angle({ degrees }: { degrees: number }) {
  const radians = (-degrees * Math.PI) / 180;
  const arm = 62;
  const end = { x: 20 + Math.cos(radians) * arm, y: 72 + Math.sin(radians) * arm };
  const arc = 22;
  const arcEnd = { x: 20 + Math.cos(radians) * arc, y: 72 + Math.sin(radians) * arc };

  return (
    <svg viewBox="0 0 100 90" className={styles.diagram} aria-hidden focusable="false">
      <path
        d={`M ${20 + arc} 72 A ${arc} ${arc} 0 ${degrees > 180 ? 1 : 0} 0 ${arcEnd.x} ${arcEnd.y}`}
        className={styles.angleArc}
      />
      <line x1={20} y1={72} x2={92} y2={72} className={styles.angleArm} />
      <line x1={20} y1={72} x2={end.x} y2={end.y} className={styles.angleArm} />
      <circle cx={20} cy={72} r={2.5} className={styles.clockPin} />
    </svg>
  );
}

/** A circle or a bar cut into equal parts, some shaded. The oldest fraction picture there is. */
export function FractionShape({
  parts,
  shaded,
  round = true,
}: {
  parts: number;
  shaded: number;
  round?: boolean;
}) {
  if (!round) {
    const width = 96 / parts;
    return (
      <svg viewBox="0 0 100 40" className={styles.diagram} aria-hidden focusable="false">
        {Array.from({ length: parts }, (_, i) => (
          <rect
            key={i}
            x={2 + i * width}
            y={6}
            width={width - 1}
            height={28}
            className={i < shaded ? styles.sliceOn : styles.sliceOff}
          />
        ))}
      </svg>
    );
  }

  const slice = (i: number) => {
    const from = (i / parts) * 360 - 90;
    const to = ((i + 1) / parts) * 360 - 90;
    const point = (deg: number) => {
      const r = (deg * Math.PI) / 180;
      return `${(50 + Math.cos(r) * 40).toFixed(2)} ${(50 + Math.sin(r) * 40).toFixed(2)}`;
    };
    // A whole circle cannot be drawn as one arc, so a single part is the circle itself.
    if (parts === 1) return <circle key={i} cx={50} cy={50} r={40} className={styles.sliceOn} />;
    return (
      <path
        key={i}
        d={`M 50 50 L ${point(from)} A 40 40 0 ${to - from > 180 ? 1 : 0} 1 ${point(to)} Z`}
        className={i < shaded ? styles.sliceOn : styles.sliceOff}
      />
    );
  };

  return (
    <svg viewBox="0 0 100 100" className={styles.diagram} aria-hidden focusable="false">
      {Array.from({ length: parts }, (_, i) => slice(i))}
    </svg>
  );
}

/** A bar chart with its axis, for the data-handling questions that are all about reading one. */
export function BarChart({ bars }: { bars: { label: string; value: number }[] }) {
  const top = Math.max(1, ...bars.map((bar) => bar.value));
  const width = 100 / bars.length;

  return (
    <div className={styles.chartWrap}>
      <svg viewBox="0 0 100 70" className={styles.diagram} aria-hidden focusable="false">
        {bars.map((bar, i) => {
          const height = (bar.value / top) * 54;
          return (
            <g key={bar.label}>
              <rect
                x={i * width + width * 0.2}
                y={60 - height}
                width={width * 0.6}
                height={height}
                className={styles.bar}
              />
              <text x={i * width + width / 2} y={58 - height} textAnchor="middle" className={styles.barValue}>
                {bar.value}
              </text>
            </g>
          );
        })}
        <line x1={0} y1={60} x2={100} y2={60} className={styles.angleArm} />
      </svg>
      <div className={styles.chartLabels}>
        {bars.map((bar) => (
          <span key={bar.label} style={{ width: `${width}%` }}>
            {bar.label}
          </span>
        ))}
      </div>
    </div>
  );
}
