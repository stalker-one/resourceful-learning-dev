import { IoCheckmark, IoCheckmarkCircle } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { HOMEWORK_KIND_LABEL, type AssignedHomework } from '../homework';
import styles from './Today.module.css';

type Props = {
  homework: AssignedHomework[];
  onOpen: (item: AssignedHomework) => void;
  onToggleDone: (item: AssignedHomework) => void;
};

function dueText(dueDate: string | null): string {
  if (!dueDate) return 'No due date';
  const day = new Date(`${dueDate}T12:00:00`);
  return `Due ${day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`;
}

/**
 * Homework a teacher set (#934): what it is, when it is due, and a tick for the student to say they
 * finished it. A Skills Quest topic ticks itself once it is played.
 */
export function HomeworkList({ homework, onOpen, onToggleDone }: Props) {
  return (
    <ul className={styles.hwList} aria-label="Homework">
      {homework.map((item) => (
        <li key={`${item.kind}-${item.id}`} className={styles.hwRow}>
          <button type="button" className={styles.hwOpen} onClick={() => onOpen(item)}>
            <span className={cx(styles.kind, styles[`kind-${item.kind}`])}>{HOMEWORK_KIND_LABEL[item.kind]}</span>
            <span className={styles.hwTitle}>{item.title}</span>
            <span className={styles.hwDue}>{dueText(item.dueDate)}</span>
          </button>
          {item.canTick ? (
            <button
              type="button"
              className={cx(styles.hwDone, item.done && styles.hwDoneOn)}
              aria-pressed={item.done}
              onClick={() => onToggleDone(item)}
            >
              <IoCheckmark aria-hidden /> {item.done ? 'Done' : 'Mark done'}
            </button>
          ) : item.done ? (
            <span className={styles.hwState}>
              <IoCheckmarkCircle aria-hidden /> Done
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
