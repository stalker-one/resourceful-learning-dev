import styles from './SubjectQuoteFill.module.css';

const SPAN: Record<number, string> = {
  1: 'xl:col-span-3',
  2: 'xl:col-span-2',
  3: 'xl:col-span-1',
};

export function SubjectQuoteFill({ subjectCount }: { subjectCount: number }) {
  const span = SPAN[subjectCount];
  if (!span) return null;

  return (
    <aside className={`${styles.quote} ${span}`} aria-hidden="true">
      <p className={styles.mark}>&ldquo;</p>
      <p className={styles.text}>Small steps lead to big futures.</p>
      <p className={styles.attr}>Resourceful Learning</p>
    </aside>
  );
}
