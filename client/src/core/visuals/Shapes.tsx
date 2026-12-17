import type { ReactElement } from 'react';
import type { VisualShape } from './index';
import styles from './Visuals.module.css';

/**
 * The shapes a card or a question can be about, drawn rather than described (#954).
 *
 * A card asking *"which shape has a flat base and a pointed top?"* is a diagram question with no
 * diagram. The counting shapes in `Glyphs` are things to tally; these are things to recognise, so
 * they are drawn larger, outlined rather than filled, and in a row the learner can compare along.
 *
 * Everything is plain geometry on a 100×100 box. The 3-D ones are the classroom drawings — an
 * ellipse and two sides for a cylinder, a triangle on an ellipse for a cone — not renders. That
 * is what a Year 3 is shown and what they will be asked to draw back.
 */
const PATHS: Record<VisualShape, () => ReactElement> = {
  circle: () => <circle cx={50} cy={50} r={36} />,
  square: () => <rect x={16} y={16} width={68} height={68} rx={3} />,
  rectangle: () => <rect x={8} y={26} width={84} height={48} rx={3} />,
  triangle: () => <polygon points="50,12 88,84 12,84" />,
  pentagon: () => <polygon points={regular(5, -90)} />,
  hexagon: () => <polygon points={regular(6, 0)} />,
  octagon: () => <polygon points={regular(8, 22.5)} />,
  oval: () => <ellipse cx={50} cy={50} rx={40} ry={27} />,
  rhombus: () => <polygon points="50,12 86,50 50,88 14,50" />,

  // --- solids, as a classroom draws them ---------------------------------------------------
  cube: () => (
    <g>
      <rect x={14} y={30} width={52} height={52} />
      <polygon points="14,30 32,14 84,14 66,30" />
      <polygon points="66,30 84,14 84,66 66,82" />
    </g>
  ),
  cuboid: () => (
    <g>
      <rect x={10} y={38} width={62} height={40} />
      <polygon points="10,38 26,20 88,20 72,38" />
      <polygon points="72,38 88,20 88,60 72,78" />
    </g>
  ),
  cone: () => (
    <g>
      <path d="M 50 10 L 82 74 A 32 14 0 0 1 18 74 Z" />
      <ellipse cx={50} cy={74} rx={32} ry={14} />
    </g>
  ),
  cylinder: () => (
    <g>
      <path d="M 16 24 L 16 74 A 34 13 0 0 0 84 74 L 84 24" />
      <ellipse cx={50} cy={24} rx={34} ry={13} />
    </g>
  ),
  sphere: () => (
    <g>
      <circle cx={50} cy={50} r={36} />
      <ellipse cx={50} cy={50} rx={36} ry={13} className={styles.shapeGuide} />
    </g>
  ),
  pyramid: () => (
    <g>
      <polygon points="50,12 88,74 12,74" />
      <polygon points="50,12 88,74 54,86 12,74" />
    </g>
  ),
};

/** The points of a regular polygon on the 100×100 box, starting at `turn` degrees. */
function regular(sides: number, turn: number): string {
  return Array.from({ length: sides }, (_, i) => {
    const angle = ((i / sides) * 360 + turn - 90) * (Math.PI / 180);
    return `${(50 + Math.cos(angle) * 38).toFixed(1)},${(50 + Math.sin(angle) * 38).toFixed(1)}`;
  }).join(' ');
}

/**
 * A row of shapes, optionally named underneath.
 *
 * Unlabelled is the common case and the useful one: when the card asks the learner to name the
 * shape, writing its name under it answers the card.
 */
export function ShapeRow({
  shapes,
  labels = [],
  playful = false,
}: {
  shapes: VisualShape[];
  labels?: string[];
  playful?: boolean;
}) {
  return (
    <div className={styles.shapeRow}>
      {shapes.map((shape, i) => {
        const draw = PATHS[shape];
        return (
          <div key={`${shape}-${i}`} className={styles.shapeCell}>
            <svg
              viewBox="0 0 100 100"
              className={playful ? `${styles.shapeSvg} ${styles.shapePlayful}` : styles.shapeSvg}
              aria-hidden
              focusable="false"
            >
              {draw ? draw() : <rect x={16} y={16} width={68} height={68} rx={3} />}
            </svg>
            {labels[i] ? <span className={styles.shapeLabel}>{labels[i]}</span> : null}
          </div>
        );
      })}
    </div>
  );
}
