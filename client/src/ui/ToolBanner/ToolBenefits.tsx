import type { IconType } from 'react-icons';
import { cx } from '../cx';
import styles from './ToolBenefits.module.css';

export type BenefitTone = 'blue' | 'green' | 'violet' | 'amber' | 'rose';

export type ToolBenefit = {
  icon: IconType;
  title: string;
  /** A second, quieter line. Tools & Games says each benefit in one line and has none. */
  text?: string;
  tone?: BenefitTone;
};

/** Each benefit takes the next colour when it does not name one, so a row is never all one. */
const TONES: BenefitTone[] = ['blue', 'green', 'violet', 'amber'];

/**
 * The reasons to use a tool, in the strip under its banner (#1194).
 *
 * Every tool drew its own: a lavender box on My Worksheets, grey outlines on Flashcards, pastel
 * pills on Revision Roulette, coloured tiles on My Exam Planner. This is the planner's, for all
 * of them: a coloured tile with the icon, then the reason and a line about it.
 */
export function ToolBenefits({ items, className }: { items: ToolBenefit[]; className?: string }) {
  return (
    <ul className={cx(styles.benefits, className)}>
      {items.map(({ icon: Icon, title, text, tone }, index) => (
        <li key={title} className={styles.benefit}>
          <span className={cx(styles.mark, styles[tone ?? TONES[index % TONES.length]!])} aria-hidden>
            <Icon />
          </span>
          <span className={styles.copy}>
            <strong>{title}</strong>
            {text ? <span>{text}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
