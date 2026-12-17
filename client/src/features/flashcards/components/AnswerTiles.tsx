import { IoCheckmarkCircle, IoCloseCircle } from 'react-icons/io5';
import { cx } from '../../../ui';
import { visualFromPayload, type VisualPayload } from '../../../core/visuals';
import { VisualFigure } from '../../../core/visuals/VisualFigure';
import styles from '../AnswerTiles.module.css';

/**
 * Answers a child points at rather than turns over (#1022).
 *
 * For a learner still learning to read, a picture *is* the question: the reference shows *cap*,
 * *cat* and *bat* as three tiles with drawings. These are those tiles.
 *
 * **It is still self-marked.** Picking a tile is a way of turning the card over, not a test: the
 * answer shows, the right tile is marked, and the card is graded from what they picked instead
 * of asking them to grade themselves. A six-year-old pressing "Knew it" honestly is a lot to ask.
 *
 * A tile's picture is an emoji, or a drawn figure where the renderer can draw it exactly. There
 * is no generated artwork here — three pictures a card across a deck is a generation bill for
 * something an emoji does well.
 */

export type AnswerOption = {
  label: string;
  correct?: boolean;
  icon?: string;
  visual?: unknown;
};

export type AnswerTilesProps = {
  options: AnswerOption[];
  /** Which one they picked, by index. `null` until they pick. */
  picked: number | null;
  onPick: (index: number, correct: boolean) => void;
  playful?: boolean;
};

export function AnswerTiles({ options, picked, onPick, playful }: AnswerTilesProps) {
  const answered = picked !== null;

  return (
    <div className={styles.tiles} role="group" aria-label="Choose your answer">
      {options.map((option, index) => {
        const chosen = picked === index;
        // Once answered, the right one is always marked — including when they missed it, which
        // is the moment the learning happens.
        const state = !answered
          ? undefined
          : option.correct
            ? 'right'
            : chosen
              ? 'wrong'
              : 'dimmed';

        return (
          <button
            key={`${option.label}-${index}`}
            type="button"
            className={cx(styles.tile, state && styles[state])}
            data-state={state}
            disabled={answered}
            aria-pressed={chosen}
            onClick={() => onPick(index, option.correct === true)}
          >
            <span className={styles.picture} aria-hidden>
              {option.visual ? (
                <VisualFigure
                  visual={visualFromPayload(option.visual as VisualPayload | null)}
                  playful={playful}
                  className={styles.tileVisual}
                />
              ) : (
                <span className={styles.emoji}>{option.icon || '•'}</span>
              )}
            </span>
            <span className={styles.label}>{option.label}</span>
            {state === 'right' ? (
              <IoCheckmarkCircle className={styles.mark} aria-hidden />
            ) : state === 'wrong' ? (
              <IoCloseCircle className={styles.mark} aria-hidden />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export default AnswerTiles;
