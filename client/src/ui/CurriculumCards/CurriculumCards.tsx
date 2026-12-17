import type { ReactNode } from 'react';
import { IoChevronBackOutline, IoChevronForward, IoLockClosed } from 'react-icons/io5';
import { cx } from '../cx';
import { subjectTone } from '../subjectTone';
import styles from './CurriculumCards.module.css';
import { subjectMark } from './marks';

/** What every one of these cards needs of a curriculum row: something to show, something to send. */
export type CardOption<Id extends string | number = string | number> = {
  id: Id;
  name: string;
};

/**
 * The subjects of a year, as cards (#327).
 *
 * Each wears its own mark and its own colour, chosen or not, so a teacher finds Science by its
 * green flask rather than by reading four words. The same grid appears in the Worksheet Builder,
 * Test Me in 5 and the Revision Roulette.
 */
export function SubjectGrid<T extends CardOption>({
  subjects,
  value,
  onPick,
  disabled,
  legend,
  locked,
  lockedHint = 'Your plan does not include this subject.',
}: {
  subjects: T[];
  value?: T['id'] | null;
  /** Called with the row that was given, not a copy, so a caller keeps whatever else it carries. */
  onPick: (subject: T) => void;
  disabled?: boolean;
  /**
   * A small caps heading, for the screens that are not already inside a numbered block. It also
   * names the group, so a screen reader announces which list a card belongs to.
   */
  legend?: string;
  /**
   * Which subjects this viewer's plan does not cover (#562). A locked card cannot be chosen —
   * the alternative is letting someone build a whole worksheet and be refused at submit.
   */
  locked?: (subject: T) => boolean;
  /** Why it is locked, for the title and the accessible name. */
  lockedHint?: string;
}) {
  return (
    <div role={legend ? 'group' : undefined} aria-label={legend}>
      {legend && <p className={styles.legend}>{legend}</p>}
      <div className={styles.subjectGrid}>
        {subjects.map((subject) => {
          const on = value != null && value === subject.id;
          const shut = Boolean(locked?.(subject));
          return (
            <button
              key={String(subject.id)}
              type="button"
              className={cx(styles.subjectCard, on && styles.subjectCardOn, shut && styles.subjectCardLocked)}
              data-tone={subjectTone(subject.name) ?? 'blue'}
              aria-pressed={on}
              disabled={disabled || shut}
              title={shut ? lockedHint : undefined}
              aria-label={shut ? `${subject.name} — ${lockedHint}` : undefined}
              onClick={() => onPick(subject)}
            >
              <span className={styles.subjectIcon} aria-hidden>{subjectMark(subject.name)}</span>
              <span className={styles.subjectName}>{subject.name}</span>
              {shut && (
                <span className={styles.subjectLocked}>
                  <IoLockClosed aria-hidden />
                  Locked
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The grid units and topics are laid out on — wider boxes, because their names are sentences. */
export function CardGrid({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className={styles.cardGrid} role={label ? 'group' : undefined} aria-label={label}>
      {children}
    </div>
  );
}

/** A unit: not a choice in itself, a door into the topics under it. */
export function UnitCard({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.unitCard} onClick={onClick}>
      <span className={styles.topicName}>{name}</span>
      <IoChevronForward className={styles.unitChevron} aria-hidden />
    </button>
  );
}

/** A topic: the thing actually being chosen, with the unit it came from under its name. */
export function TopicCard({
  name,
  unit,
  selected,
  onClick,
}: {
  name: string;
  unit?: string;
  selected?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={cx(styles.topicCard, selected && styles.topicCardOn)}
      aria-pressed={Boolean(selected)}
      onClick={onClick}
    >
      <span className={styles.topicName}>{name}</span>
      {unit && <span className={styles.topicUnit}>{unit}</span>}
    </button>
  );
}

/** The way back from a unit's topics to the subject's units. */
export function BackToUnits({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.backLink} onClick={onClick}>
      <IoChevronBackOutline aria-hidden />
      {label}
    </button>
  );
}
