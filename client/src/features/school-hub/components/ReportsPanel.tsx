import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { useSchoolReports } from '../hooks';
import styles from './SchoolHub.module.css';

function minutesLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function ReportsPanel() {
  const reports = useSchoolReports();
  return (
    <section className={styles.panel} aria-labelledby="school-reports-title">
      <h2 id="school-reports-title" className={styles.panelTitle}>Student progress reports</h2>
      <p className={styles.panelLead}>
        Completed topics and this week’s learning time for students in your teachers’ classes.
      </p>
      {reports.isLoading && <AppLoadingScreen variant="section" />}
      {reports.isError && <p role="alert" className={styles.formError}>{reports.error.message}</p>}
      {!reports.isLoading && (reports.data?.length ?? 0) === 0 && (
        <p className={styles.empty}>No student progress yet. Teachers add students to their class first.</p>
      )}
      {(reports.data?.length ?? 0) > 0 && (
        <ul className={styles.list}>
          {reports.data!.map((row) => (
            <li key={row.id} className={styles.row}>
              <div className={styles.meta}>
                <p className={styles.name}>{row.name}</p>
                <p className={styles.hint}>
                  {row.teacherName} · {row.topicsCompleted} topics · {row.activitiesWeek} activities this week
                </p>
              </div>
              <span>{minutesLabel(row.minutesWeek)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
