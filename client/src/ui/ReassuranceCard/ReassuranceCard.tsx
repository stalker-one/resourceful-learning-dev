import type { ReactNode } from 'react';
import { IoBulb, IoCheckmarkCircle } from 'react-icons/io5';
import { cx } from '../cx';
import styles from './ReassuranceCard.module.css';

export type ReassuranceCardProps = {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Short check-marked reassurances: "Curriculum aligned", "Automatically checked", … */
  points?: ReactNode[];
  /** Illustration or extra content under the list. */
  children?: ReactNode;
  /** Handwritten tagline in the accent face. */
  tagline?: ReactNode;
  className?: string;
};

/** Right-rail "You're in control" card used by the tool wizards. */
export function ReassuranceCard({ icon, title, description, points = [], children, tagline, className }: ReassuranceCardProps) {
  return (
    <aside className={cx(styles.card, className)}>
      <div className={styles.head}>
        <span className={styles.icon} aria-hidden>{icon ?? <IoBulb />}</span>
        <div>
          <h3 className={styles.title}>{title}</h3>
          {description && <p className={styles.description}>{description}</p>}
        </div>
      </div>
      {points.length > 0 && (
        <ul className={styles.list}>
          {points.map((point, index) => (
            <li key={index} className={styles.point}>
              <IoCheckmarkCircle className={styles.check} aria-hidden />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      )}
      {children}
      {tagline && <p className={styles.tagline}>{tagline}</p>}
    </aside>
  );
}
