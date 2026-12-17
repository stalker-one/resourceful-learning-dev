import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { useSchoolClasses } from '../hooks';
import styles from './SchoolHub.module.css';

export function ClassesPanel() {
  const classes = useSchoolClasses();
  return (
    <section className={styles.panel} aria-labelledby="school-classes-title">
      <h2 id="school-classes-title" className={styles.panelTitle}>Class management</h2>
      <p className={styles.panelLead}>
        Class codes belong to your teachers. Students join with the code their teacher shares.
      </p>
      {classes.isLoading && <AppLoadingScreen variant="section" />}
      {classes.isError && <p role="alert" className={styles.formError}>{classes.error.message}</p>}
      {!classes.isLoading && (classes.data?.length ?? 0) === 0 && (
        <p className={styles.empty}>Add a teacher to see their class code here.</p>
      )}
      {(classes.data?.length ?? 0) > 0 && (
        <ul className={styles.list}>
          {classes.data!.map((row) => (
            <li key={row.teacherId} className={styles.row}>
              <div className={styles.meta}>
                <p className={styles.name}>{row.teacherName}</p>
                <p className={styles.hint}>
                  {row.studentCount} student{row.studentCount === 1 ? '' : 's'}
                </p>
              </div>
              <span className={styles.code}>{row.code || 'No code yet'}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
