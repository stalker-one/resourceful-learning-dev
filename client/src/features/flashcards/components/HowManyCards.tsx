import { IoFlashOutline, IoLeafOutline, IoSparkles, IoTrophyOutline } from 'react-icons/io5';
import { cx } from '../../../ui';
import styles from '../HowManyCards.module.css';

/**
 * How many cards, as three tiles rather than a list of sentences (#1008).
 *
 * This is now the only question on step two, so it gets to be the thing you look at: the number
 * large and first, a short name under it, and how long it will actually take under that. A
 * learner choosing between "a short set" and "a big set" is really choosing between five minutes
 * and fifteen, and the old list said that in small grey text at the end of a line.
 *
 * One of the three is marked as suggested for the learner's year. It is a hint, not a rule —
 * every option stays pickable, because a Year 4 who wants twenty cards should be allowed twenty.
 */

export type CardSize = {
  value: string;
  name: string;
  minutes: string;
  tone: 'teal' | 'blue' | 'violet';
  icon: React.ReactNode;
};

export const SIZES: CardSize[] = [
  { value: '8', name: 'Quick set', minutes: '~5 min', tone: 'teal', icon: <IoLeafOutline /> },
  { value: '12', name: 'Standard set', minutes: '~8–10 min', tone: 'blue', icon: <IoFlashOutline /> },
  { value: '20', name: 'Deep dive', minutes: '~15 min', tone: 'violet', icon: <IoTrophyOutline /> },
];

/**
 * The size we would pick for this learner.
 *
 * Younger learners get the short set because a twenty-card deck is a long sitting at seven, and
 * everybody else gets the middle one. Deliberately crude: it only has to be a sensible default,
 * and the learner can overrule it with one tap.
 */
export function suggestedFor(early: boolean): string {
  return early ? '8' : '12';
}

export type HowManyCardsProps = {
  value: string;
  onChange: (value: string) => void;
  /** The learner's year, for the "suggested for" line. Omitted when we do not know it. */
  yearLabel?: string;
  early?: boolean;
  disabled?: boolean;
};

export function HowManyCards({ value, onChange, yearLabel, early = false, disabled }: HowManyCardsProps) {
  const suggested = suggestedFor(early);

  return (
    <fieldset className={styles.root} disabled={disabled}>
      <div className={styles.head}>
        {/*
          Visible again (#1055). It was hidden because the step heading above used to ask the
          same thing — "What are the cards about?" — and saying it twice was noise. That heading
          is now "Create flashcards", which names the page rather than asking a question, so this
          group needs its own name on the screen as well as in the accessibility tree.
        */}
        <legend className={styles.legendShown}>
          How many cards?
          <span className={styles.legendBlurb}>Choose a set size that suits your revision.</span>
        </legend>
        {yearLabel ? (
          <p className={styles.suggestion}>
            <IoSparkles aria-hidden /> Suggested for {yearLabel}:{' '}
            <strong>{suggested} cards</strong>
          </p>
        ) : null}
      </div>

      <div className={styles.tiles}>
        {SIZES.map((size) => {
          const on = value === size.value;
          return (
            <button
              key={size.value}
              type="button"
              className={cx(styles.tile, on && styles.tileOn)}
              data-tone={size.tone}
              aria-pressed={on}
              onClick={() => onChange(size.value)}
            >
              <span className={styles.count}>
                <span className={styles.icon} aria-hidden>
                  {size.icon}
                </span>
                {size.value}
              </span>
              <span className={styles.name}>{size.name}</span>
              <span className={styles.minutes}>{size.minutes}</span>
              {size.value === suggested ? <span className={styles.flag}>Suggested</span> : null}
            </button>
          );
        })}
      </div>

      <p className={styles.note}>
        <IoSparkles aria-hidden /> A balanced mix of key facts, questions and challenges, written
        for the year and topic you picked.
      </p>
    </fieldset>
  );
}

export default HowManyCards;
