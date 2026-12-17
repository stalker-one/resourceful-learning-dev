import { useFeature } from '../../../core/features';
import { useSession } from '../../../core/session';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { ButtonLink } from '../../../ui';
import { ClassesPanel } from '../components/ClassesPanel';
import { ReportsPanel } from '../components/ReportsPanel';
import { SchoolGuard } from '../components/SchoolGuard';
import { SettingsPanel } from '../components/SettingsPanel';
import { TeachersPanel } from '../components/TeachersPanel';
import { useSchoolOverview } from '../hooks';
import styles from '../components/SchoolHub.module.css';

function firstName(name?: string | null): string {
  const part = (name || '').trim().split(/\s+/)[0];
  return part || 'there';
}

function Dashboard() {
  const { user } = useSession();
  const overview = useSchoolOverview();
  const data = overview.data;
  // The referral link lives on the one affiliate programme page now; this is the way in
  // (#629, #810).
  const referrals = useFeature('affiliates');

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <p className={styles.eyebrow}>School / Tuition Centre</p>
        <h1 className={styles.title}>Welcome, {firstName(user?.name)}</h1>
        <p className={styles.lead}>
          Manage teacher licences, classes and student progress for {data?.name || 'your organisation'}.
          This account has no XP, streaks, trophies or leaderboards.
        </p>
      </header>

      {overview.isLoading && (
        <AppLoadingScreen variant="section" />
      )}

      {data && (
        <section className={styles.stats} aria-label="Organisation summary">
          <article className={styles.statCard}>
            <p className={styles.statValue}>{data.teacherLicenceUsed} / {data.teacherLicenceLimit}</p>
            <p className={styles.statLabel}>Teacher licences</p>
          </article>
          <article className={styles.statCard}>
            <p className={styles.statValue}>{data.teacherCount}</p>
            <p className={styles.statLabel}>Teacher accounts</p>
          </article>
          <article className={styles.statCard}>
            <p className={styles.statValue}>{data.classCount}</p>
            <p className={styles.statLabel}>Active classes</p>
          </article>
          <article className={styles.statCard}>
            <p className={styles.statValue}>{data.studentCount}</p>
            <p className={styles.statLabel}>Students in classes</p>
          </article>
        </section>
      )}

      {referrals.enabled && (
        <section className={styles.panel} aria-labelledby="school-referrals-title">
          <h2 id="school-referrals-title" className={styles.panelTitle}>Referral link</h2>
          <p className={styles.panelLead}>
            One link to share with your parents and staff. Everyone who joins through it is
            recorded against your school, and you can see who and how many.
          </p>
          <ButtonLink to="/affiliates">Open your referral link</ButtonLink>
        </section>
      )}

      <div className={styles.grid}>
        <TeachersPanel />
        <ClassesPanel />
        <ReportsPanel />
        <SettingsPanel />
      </div>
    </div>
  );
}

export default function SchoolDashboardPage() {
  return (
    <SchoolGuard>
      <Dashboard />
    </SchoolGuard>
  );
}
