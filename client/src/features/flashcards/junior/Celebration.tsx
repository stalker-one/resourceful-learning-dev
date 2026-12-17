import styles from './Junior.module.css';

/** How many confetti pieces fall; each one's colour, place and timing is set in the stylesheet. */
const PIECES = 24;

type Props = {
  stars: number;
  total: number;
};

/**
 * The end of a deck for the youngest learners (#968): confetti, a cheering mascot and the stars
 * they earned. Decorative apart from the sentence, which is what a screen reader hears.
 */
export function Celebration({ stars, total }: Props) {
  const cheer = stars === total ? 'Superstar! You knew them all!' : stars > 0 ? 'Brilliant work!' : 'Great try!';
  return (
    <div className={styles.celebration}>
      <div className={styles.confetti} aria-hidden>
        {Array.from({ length: PIECES }, (_, i) => (
          <span key={i} className={styles.piece} />
        ))}
      </div>
      <div className={styles.mascot} aria-hidden>
        <span className={styles.mascotFace}>🦉</span>
        <span className={styles.bubble}>{cheer}</span>
      </div>
      <p className={styles.earned}>
        <span aria-hidden className={styles.earnedStars}>
          {'⭐'.repeat(Math.min(stars, 10))}
        </span>
        <span>
          {cheer} You earned {stars} {stars === 1 ? 'star' : 'stars'}.
        </span>
      </p>
    </div>
  );
}
