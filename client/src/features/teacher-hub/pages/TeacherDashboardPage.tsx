import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { IoAddOutline, IoDocumentTextOutline } from 'react-icons/io5';
import { Button, useToast } from '../../../ui';
import { listTeacherClassrooms } from '../../classrooms/api';
import { AssignHomeworkFlow } from '../components/AssignHomeworkFlow';
import { CreateClassModal } from '../components/CreateClassModal';
import { homeworkKey } from '../hooks';
import { useSession } from '../../../core/session';
import { TEACHER_ART } from '../art';
import { ClassroomsPanel } from '../components/ClassroomsPanel';
import { TeacherGuard } from '../components/TeacherGuard';
import { TeacherOverview } from '../components/TeacherOverview';
import { TeacherStudentsTab } from '../components/TeacherStudentsTab';
import { firstName, timeOfDayGreeting } from '../format';
import styles from '../components/TeacherHub.module.css';

type Tab = 'overview' | 'classes' | 'students';

function TeacherDashboard() {
  const { user } = useSession();
  const toast = useToast();
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>('overview');
  const [createClass, setCreateClass] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const classes = useQuery({ queryKey: ['teacher', 'classrooms'], queryFn: listTeacherClassrooms });

  // Both buttons open their pop-ups right here (#1049): no detour to another tab first.
  const openCreateClass = () => setCreateClass(true);
  const openAssign = () => {
    if ((classes.data ?? []).length === 0) {
      toast.push({ message: 'Create a class first, then set its homework.' });
      setCreateClass(true);
      return;
    }
    setAssigning(true);
  };

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.heroBand}>
          <img className={styles.heroBanner} src={TEACHER_ART.banner} alt="" aria-hidden />
          <div className={styles.heroCopy}>
            <p className={styles.heroGreeting}>{timeOfDayGreeting()},</p>
            <h1 className={styles.heroTitle}>
              Welcome back, <span className={styles.heroName}>{firstName(user?.name)}!</span>
            </h1>
            <p className={styles.heroLead}>
              Manage your classes, assign work and track student progress.
            </p>
          </div>
          <div className={styles.heroActions}>
            <Button
              type="button"
              block
              className={styles.ctaPrimary}
              leadingIcon={<IoAddOutline aria-hidden />}
              onClick={openCreateClass}
            >
              Create Class
            </Button>
            <Button
              type="button"
              variant="secondary"
              block
              className={styles.ctaSecondary}
              leadingIcon={<IoDocumentTextOutline aria-hidden />}
              onClick={openAssign}
            >
              Assign Homework
            </Button>
          </div>
        </div>
        <nav className={styles.dashTabs} aria-label="Teacher home">
          {(['overview', 'classes', 'students'] as Tab[]).map((key) => (
            <button
              key={key}
              type="button"
              className={tab === key ? styles.dashTabActive : styles.dashTab}
              onClick={() => setTab(key)}
            >
              {key === 'overview' ? 'Overview' : key === 'classes' ? 'Classes' : 'Students'}
            </button>
          ))}
        </nav>
      </header>

      {tab === 'overview' && (
        <TeacherOverview
          onCreateClass={openCreateClass}
          onOpenClasses={() => setTab('classes')}
          onOpenStudents={() => setTab('students')}
        />
      )}
      {tab === 'classes' && <ClassroomsPanel onBack={() => setTab('overview')} />}

      <CreateClassModal open={createClass} onClose={() => setCreateClass(false)} onCreated={() => setTab('classes')} />
      {assigning && (
        <AssignHomeworkFlow
          open={assigning}
          onClose={() => setAssigning(false)}
          classes={classes.data ?? []}
          onAssigned={(count, title) => {
            for (const room of classes.data ?? []) client.invalidateQueries({ queryKey: homeworkKey(room.id) });
            client.invalidateQueries({ queryKey: ['teacher', 'worksheets'] });
            toast.success(`Assigned “${title}” to ${count} student${count === 1 ? '' : 's'}.`);
          }}
        />
      )}
      {tab === 'students' && <TeacherStudentsTab />}
    </div>
  );
}

export default function TeacherDashboardPage() {
  return (
    <TeacherGuard>
      <TeacherDashboard />
    </TeacherGuard>
  );
}
