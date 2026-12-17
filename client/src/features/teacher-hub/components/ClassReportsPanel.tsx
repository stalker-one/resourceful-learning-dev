import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { useClassReports } from '../hooks';
import styles from './TeacherHub.module.css';

function minutesLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function ClassReportsPanel() {
  const reports = useClassReports();
  return (
    <section className={styles.panel} aria-labelledby="teacher-reports-title">
      <h2 id="teacher-reports-title" className={styles.panelTitle}>Class reports</h2>
      <p className={styles.panelLead}>
        Completed activities and estimated learning time this week for students on your list.
      </p>
      {reports.isLoading && <AppLoadingScreen variant="section" />}
      {reports.isError && <p role="alert" className={styles.formError}>{reports.error.message}</p>}
      {!reports.isLoading && (reports.data?.length ?? 0) === 0 && (
        <p className={styles.emptyStudents}>Add students to see completed topics and learning time.</p>
      )}
      {(reports.data?.length ?? 0) > 0 && (
        <ul className={styles.studentList}>
          {reports.data!.map((row) => (
            <li key={row.id} className={styles.studentRow}>
              <div className={styles.studentMeta}>
                <p className={styles.studentName}>{row.name}</p>
                <p className={styles.studentEmail}>
                  {row.topicsCompleted} topics · {row.activitiesWeek} activities this week · {minutesLabel(row.minutesWeek)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
