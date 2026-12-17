import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  IoAdd,
  IoChevronForward,
  IoDocumentText,
  IoPeople,
  IoSparkles,
  IoTime,
  IoTimeOutline,
  IoTrendingUp,
} from 'react-icons/io5';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { Button, cx } from '../../../ui';
import { fetchTeacherOverview } from '../api';
import { TEACHER_ART } from '../art';
import { formatMinutes } from '../format';
import { LessonResources } from './LessonResources';
import styles from './TeacherHub.module.css';

type OverviewProps = {
  onCreateClass?: () => void;
  onOpenClasses?: () => void;
  onOpenStudents?: () => void;
};

function StatCard({
  icon,
  label,
  value,
  hint,
  tone,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint: string;
  tone: 'blue' | 'violet' | 'amber';
  onClick?: () => void;
}) {
  const inner = (
    <>
      <span
        className={cx(
          styles.statIconWell,
          tone === 'blue' && styles.statIconBlue,
          tone === 'violet' && styles.statIconViolet,
          tone === 'amber' && styles.statIconAmber,
        )}
      >
        {icon}
      </span>
      <span className={styles.statCopy}>
        <span className={styles.statLabel}>{label}</span>
        <span className={styles.statValue}>{value}</span>
        <span className={styles.statHint}>{hint}</span>
      </span>
      <IoChevronForward className={styles.statChevron} aria-hidden />
    </>
  );

  if (onClick) {
    return (
      <button type="button" className={styles.statCard} onClick={onClick}>
        {inner}
      </button>
    );
  }

  return <div className={styles.statCard}>{inner}</div>;
}

export function TeacherOverview({ onCreateClass, onOpenClasses, onOpenStudents }: OverviewProps) {
  const overview = useQuery({ queryKey: ['teacher', 'overview'], queryFn: fetchTeacherOverview });

  if (overview.isLoading) return <AppLoadingScreen variant="section" />;
  if (overview.isError) return <p className={styles.formError}>{overview.error.message}</p>;

  const data = overview.data!;
  const stats = data.stats;

  return (
    <div className={styles.overview}>
      <div className={styles.statRow}>
        <StatCard
          tone="blue"
          icon={<IoPeople aria-hidden />}
          label="Students"
          value={String(stats.studentCount)}
          hint="Across your classes"
          onClick={onOpenStudents}
        />
        <StatCard
          tone="violet"
          icon={<IoTime aria-hidden />}
          label="Learning this week"
          value={formatMinutes(stats.learningMinutesWeek)}
          hint="Total student learning time"
        />
        <StatCard
          tone="amber"
          icon={<IoTrendingUp aria-hidden />}
          label="On track"
          value={`${stats.onTrackCount} / ${stats.studentTotal}`}
          hint="Students on track this week"
          onClick={onOpenStudents}
        />
      </div>

      <div className={styles.overviewGrid}>
        <section className={styles.scenePanel} aria-labelledby="teacher-classes-title">
          <div className={styles.panelHead}>
            <span className={cx(styles.panelIcon, styles.panelIconViolet)}>
              <IoPeople aria-hidden />
            </span>
            <span className={styles.panelHeadCopy}>
              <h2 id="teacher-classes-title" className={styles.panelTitle}>Your classes</h2>
              <span className={styles.panelSub}>Create and manage your classrooms.</span>
            </span>
          </div>
          {data.primaryClass ? (
            <button type="button" className={styles.classPreview} onClick={onOpenClasses}>
              <span className={styles.classPreviewArt} aria-hidden>
                <img src={TEACHER_ART.classes} alt="" />
              </span>
              <span className={styles.classPreviewCopy}>
                <span className={styles.studentName}>{data.primaryClass.name}</span>
                <span className={styles.codeValue}>{data.primaryClass.code}</span>
                <span className={styles.panelLead}>
                  Students enter this code from their own dashboard.
                </span>
              </span>
              <IoChevronForward className={styles.statChevron} aria-hidden />
            </button>
          ) : (
            <div className={styles.emptyScene}>
              <span className={styles.workspaceArt} aria-hidden>
                <img src={TEACHER_ART.emptyClasses} alt="" />
              </span>
              <h3 className={styles.emptyTitle}>Your classroom starts here.</h3>
              <p className={styles.emptyLead}>
                Create a class and share its code with your students to start assigning work and
                tracking progress.
              </p>
              {onCreateClass ? (
                <Button type="button" className={styles.ctaPrimary} leadingIcon={<IoAdd aria-hidden />} onClick={onCreateClass}>
                  Create Class
                </Button>
              ) : null}
            </div>
          )}
        </section>

        <section className={styles.scenePanel} aria-labelledby="teacher-activity-title">
          <div className={styles.panelHead}>
            <span className={cx(styles.panelIcon, styles.panelIconViolet)}>
              <IoTimeOutline aria-hidden />
            </span>
            <span className={styles.panelHeadCopy}>
              <h2 id="teacher-activity-title" className={styles.panelTitle}>Recent activity</h2>
              <span className={styles.panelSub}>Activity will appear here as your students learn.</span>
            </span>
          </div>
          {data.recentActivity.length === 0 ? (
            <div className={cx(styles.emptyScene, styles.emptySceneCentered)}>
              <span className={styles.docArt} aria-hidden>
                <IoSparkles className={styles.sparkleA} />
                <IoSparkles className={styles.sparkleB} />
                <IoSparkles className={styles.sparkleC} />
                <span className={styles.docTile}>
                  <IoDocumentText />
                </span>
              </span>
              <h3 className={styles.emptyTitle}>No activity yet</h3>
              <p className={styles.emptyLead}>
                Once your students start learning, you&apos;ll see their recent activity here.
              </p>
            </div>
          ) : (
            <ul className={styles.activityList}>
              {data.recentActivity.map((item) => (
                <li key={`${item.at}-${item.studentId}`} className={styles.activityItem}>
                  <span className={styles.studentName}>{item.studentName}</span>
                  <span className={styles.studentEmail}>{item.label}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {data.attention.length > 0 ? (
        <section className={styles.scenePanel}>
          <h2 className={styles.panelTitle}>Students needing attention</h2>
          <ul className={styles.attentionList}>
            {data.attention.map((student) => (
              <li key={student.id} className={styles.attentionRow}>
                <div>
                  <p className={styles.studentName}>{student.name}</p>
                  <p className={styles.studentEmail}>{student.yearGroup || 'Year not set'}</p>
                </div>
                <span className={styles.badgeWarn}>Needs support</span>
                <span className={styles.statMuted}>
                  {formatMinutes(student.minutesThisWeek)} · {student.tasksCompletedThisWeek} tasks
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <LessonResources />
    </div>
  );
}
