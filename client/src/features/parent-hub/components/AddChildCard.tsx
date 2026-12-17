import { IoAddOutline } from 'react-icons/io5';
import { Button } from '../../../ui';
import styles from './ParentHub.module.css';

export function AddChildCard({ onAdd }: { onAdd: () => void }) {
  return (
    <article className={styles.addCard} aria-label="Add another child">
      <span className={styles.addIcon} aria-hidden>
        <IoAddOutline />
      </span>
      <div className={styles.addCopy}>
        <h2 className={styles.addTitle}>Add another child</h2>
        <p className={styles.addText}>Create a child profile to start their learning journey.</p>
      </div>
      <Button
        type="button"
        variant="secondary"
        leadingIcon={<IoAddOutline aria-hidden />}
        onClick={onAdd}
      >
        Add a child
      </Button>
    </article>
  );
}
