import type { Motif } from './topicMotif';
import { TopicMotif } from './motifPaths';
import { cx } from './cx';
import styles from './CoverArt.module.css';

/**
 * The art panel a generated piece wears until it has a photograph (#997).
 *
 * What this replaces was a flat gradient with one thin outline glyph floating in the middle of
 * it. Side by side, four of those read as four coloured rectangles — the topic was in the title
 * underneath and nowhere in the picture, which is the opposite of what a cover is for.
 *
 * This is still drawn rather than fetched, and it is still the **fallback**: once `titleImage`
 * exists (#984, #994) the real picture fills the panel and none of this is rendered. But the
 * fallback is what every deck shows before a cover exists, what admin-authored decks show for
 * good, and what a learner sees while a slow image loads — so it has to be worth looking at on
 * its own.
 *
 * Three layers, all from one hue:
 *
 * 1. a two-stop wash, deeper at one corner, so the panel has a direction;
 * 2. the topic's own motif **tiled** across it at low opacity — texture that is about *this*
 *    topic, the way wrapping paper is about what is inside;
 * 3. one large filled motif, off-centre, with a soft shadow under it.
 *
 * The tile is why two maths decks no longer look identical: fractions are tiled with cut circles
 * and shapes with triangles, at a size you read as pattern before you read as picture.
 */

export type CoverArtProps = {
  motif: Motif;
  /** 0–4, from `motifShade` — the same stable spread the panels already used. */
  shade?: number;
  /** Smaller tiles and a smaller hero, for a short panel in a row. */
  compact?: boolean;
  className?: string;
};

export function CoverArt({ motif, shade = 0, compact = false, className }: CoverArtProps) {
  // One pattern id per motif *and* shade: two panels on a page with the same id would share a
  // definition, and the second would silently take the first one's tile.
  const patternId = `cover-${motif}-${shade}`;

  return (
    <span className={cx(styles.art, compact && styles.compact, className)} data-shade={shade} aria-hidden>
      <svg className={styles.tile} role="presentation">
        <defs>
          <pattern
            id={patternId}
            width={compact ? 46 : 64}
            height={compact ? 46 : 64}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-12)"
          >
            <g className={styles.tileMark} transform={compact ? 'translate(11 11) scale(1)' : 'translate(20 20) scale(1)'}>
              <TopicMotif motif={motif} width={24} height={24} />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>

      <TopicMotif motif={motif} className={styles.hero} />
    </span>
  );
}
