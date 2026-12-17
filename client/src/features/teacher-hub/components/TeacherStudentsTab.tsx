import { useQuery } from '@tanstack/react-query';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { fetchTeacherOverview } from '../api';
import styles from './TeacherHub.module.css';

function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m} min this week`;
  return `${h} h ${m} min this week`;
}

export function TeacherStudentsTab() {
  const overview = useQuery({ queryKey: ['teacher', 'overview'], queryFn: fetchTeacherOverview });
  if (overview.isLoading) return <AppLoadingScreen variant="section" />;
  if (overview.isError) return <p className={styles.formError}>{overview.error.message}</p>;

  const students = overview.data?.students ?? [];
  return (
    <ul className={styles.rosterGrid}>
      {students.length === 0 && <p className={styles.emptyStudents}>No students linked yet.</p>}
      {students.map((student) => (
        <li key={student.id} className={styles.rosterCard}>
          <div className={styles.studentMeta}>
            <p className={styles.studentName}>{student.name}</p>
            <p className={styles.studentEmail}>{student.yearGroup || 'Year not set'}</p>
            <p className={styles.statMuted}>
              {formatMinutes(student.minutesThisWeek)} · {student.tasksCompletedThisWeek} tasks completed
            </p>
          </div>
          <span className={student.status === 'on_track' ? styles.badgeOk : styles.badgeWarn}>
            {student.status === 'on_track' ? 'On track' : 'Needs support'}
          </span>
        </li>
      ))}
    </ul>
  );
}
