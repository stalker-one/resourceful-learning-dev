import { useCallback, useEffect, useState } from 'react';
import {
  IoAdd,
  IoBookOutline,
  IoCalendarOutline,
  IoCloudOfflineOutline,
  IoHappyOutline,
  IoSchoolOutline,
  IoSyncOutline,
} from 'react-icons/io5';
import { loginPathFor, useSession } from '../../../core/session';
import { Button, ButtonLink, EmptyState, SkeletonText } from '../../../ui';
import { cx } from '../../../ui/cx';
import { ToolBanner } from '../../../ui/ToolBanner';
import { ToolBenefits, type ToolBenefit } from '../../../ui/ToolBanner/ToolBenefits';
import { getProfile } from '../../../utils/profile.js';
import { inExamYears } from '../access';
import { Celebration } from '../components/Celebration';
import { ExamStats } from '../components/ExamStats';
import {
  DeletePlanDialog,
  ExamDialog,
  PlanDialog,
  RevisionDialog,
} from '../components/PlannerDialogs';
import { learnerKeyStage } from '../curriculum';
import { PlanSheet } from '../components/PlanSheet';
import styles from '../components/Planner.module.css';
import { clamp, longDay, openingPlan, plural, todayKey, weeksOf } from '../dates';
import { useExamPlans } from '../hooks/useExamPlans';
import { useRevision } from '../hooks/useRevision';
import { londonNow, planProgress } from '../progress';
import type { Exam, RevisionItem } from '../types';

type Dialog =
  | { kind: 'create' }
  | { kind: 'edit' }
  | { kind: 'delete' }
  | { kind: 'exam'; exam?: Exam; date: string }
  | { kind: 'revision'; item?: RevisionItem; date: string; time: string };

const BENEFITS: ToolBenefit[] = [
  { icon: IoCalendarOutline, tone: 'blue', title: 'Every exam in one place', text: 'Dates, times and papers' },
  { icon: IoBookOutline, tone: 'green', title: 'Revise around them', text: 'Find a free hour and fill it' },
  { icon: IoSyncOutline, tone: 'violet', title: 'One calendar', text: 'Shared with your Revision Planner' },
  { icon: IoHappyOutline, tone: 'amber', title: 'Feel ready', text: 'Watch your progress grow' },
];

function Banner({ onCreate }: { onCreate?: () => void }) {
  return (
    <ToolBanner
      className={styles.banner}
      backTo="/tools"
      eyebrow="Your learning toolkit"
      title="My Exam"
      accent="Planner"
      image="/images/tools/main-tool-banner.png"
      clearCopy
      subtitle={
        <>
          One day at a time. Plan your exams and make time to revise.
          {onCreate ? (
            <button type="button" className={styles.create} onClick={onCreate}>
              <IoAdd aria-hidden /> Create exam plan
            </button>
          ) : null}
        </>
      }
      footer={<ToolBenefits items={BENEFITS} />}
    />
  );
}

function Planner() {
  const today = todayKey();
  const exams = useExamPlans();
  const [selectedId, setSelectedId] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const plan = exams.plans.find((row) => row.id === selectedId) ?? openingPlan(exams.plans, today);
  const revision = useRevision(plan ?? null);
  const [celebrating, setCelebrating] = useState('');
  const stopCelebrating = useCallback(() => setCelebrating(''), []);
  const close = () => setDialog(null);

  // A plan made before the key stage was kept, or on a device that did not know it, takes it from
  // the first one that does, and every other device then offers the same subjects (#1159).
  const { setKeyStage } = exams;
  const unstaged = plan && !plan.keyStage ? plan.id : '';
  useEffect(() => {
    const keyStage = learnerKeyStage();
    if (unstaged && keyStage) void setKeyStage(unstaged, keyStage).catch(() => undefined);
  }, [unstaged, setKeyStage]);
  const open = exams.access === 'everyone' || inExamYears(getProfile() as Parameters<typeof inExamYears>[0]);

  const toggleDone = (item: RevisionItem) => {
    if (!item.planId) return;
    revision.setDone(item.planId, !item.done);
    if (item.done) {
      setCelebrating('');
      return;
    }
    const left = revision.items.filter((row) => row.date === item.date && !row.done && row.key !== item.key).length;
    setCelebrating(
      left === 0
        ? `That is all your revision for ${longDay(item.date)}. Amazing!`
        : `Nice work on ${item.subject}! ${plural(left, 'session')} left that day.`,
    );
  };

  // Told after the plans arrive, because the server says who the planner is open to.
  if (exams.status === 'ready' && !open) {
    return (
      <>
        <Banner />
        <div className={styles.notice}>
          <EmptyState
            icon={<IoSchoolOutline />}
            title="My Exam Planner is for Years 10 to 13"
            description="It opens when you start your GCSE or A Level years. If your year is wrong, you can change it on your profile."
            action={<ButtonLink to="/profile">Go to my profile</ButtonLink>}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <Banner onCreate={exams.status === 'ready' ? () => setDialog({ kind: 'create' }) : undefined} />

      {exams.status === 'loading' ? (
        <div className={styles.notice} aria-busy="true">
          <SkeletonText lines={5} />
        </div>
      ) : null}

      {exams.status === 'error' ? (
        <div className={styles.notice}>
          <EmptyState
            tone="error"
            icon={<IoCloudOfflineOutline />}
            title="We could not load your exam plans"
            description="Check your connection and try again."
            action={<Button onClick={() => void exams.load()}>Try again</Button>}
          />
        </div>
      ) : null}

      {exams.status === 'ready' && !plan ? (
        <div className={styles.notice}>
          <EmptyState
            icon={<IoCalendarOutline />}
            title="Make your first exam plan"
            description="Give it a name, then the dates of your first and last exam. Anything on your Revision Planner for those weeks appears on it too."
            action={<Button onClick={() => setDialog({ kind: 'create' })}>Create exam plan</Button>}
          />
        </div>
      ) : null}

      {exams.status === 'ready' && plan ? (
        <>
          <ExamStats progress={planProgress(plan, revision.items, londonNow())} examCount={plan.exams.length} />

          <div className={styles.shelfHead}>
            <span className={styles.shelfMark} aria-hidden>
              <IoCalendarOutline />
            </span>
            <div>
              <h2>My exam plans</h2>
              <p>Pick a plan to open its timetable.</p>
            </div>
          </div>
          <div className={styles.tabs} role="group" aria-label="Your exam plans">
            {exams.plans.map((row) => (
              <button
                key={row.id}
                type="button"
                className={cx(styles.tab, row.id === plan.id && styles.tabOn)}
                aria-pressed={row.id === plan.id}
                onClick={() => setSelectedId(row.id)}
              >
                <strong>
                  {row.id === plan.id ? <span aria-hidden>✓ </span> : null}
                  {row.name}
                </strong>
                <span>
                  {plural(weeksOf(row).length, 'week')} · {plural(row.exams.length, 'exam')}
                </span>
              </button>
            ))}
          </div>

          <PlanSheet
            key={plan.id}
            plan={plan}
            today={today}
            revision={revision.items}
            onEditPlan={() => setDialog({ kind: 'edit' })}
            onDeletePlan={() => setDialog({ kind: 'delete' })}
            onAddExam={(date) => setDialog({ kind: 'exam', date })}
            onOpenExam={(exam) => setDialog({ kind: 'exam', exam, date: exam.date })}
            onAddRevision={(date, time) => setDialog({ kind: 'revision', date, time })}
            onOpenRevision={(item) => setDialog({ kind: 'revision', item, date: item.date, time: item.startTime })}
          />
          <p className={styles.footNote}>Your plans are saved to your account. Revision here is shared with your Revision Planner.</p>
        </>
      ) : null}

      {dialog?.kind === 'create' ? (
        <PlanDialog
          onClose={close}
          onSave={async (input) => {
            const made = await exams.createPlan(input);
            setSelectedId(made.id);
          }}
        />
      ) : null}
      {plan && dialog?.kind === 'edit' ? (
        <PlanDialog
          plan={plan}
          onClose={close}
          onSave={async (input) => {
            await exams.updatePlan(plan.id, input);
            // New dates can reorder the plans; stay on this one.
            setSelectedId(plan.id);
          }}
        />
      ) : null}
      {plan && dialog?.kind === 'delete' ? (
        <DeletePlanDialog plan={plan} onClose={close} onDelete={() => exams.deletePlan(plan.id)} />
      ) : null}
      {plan && dialog?.kind === 'exam' ? (
        <ExamDialog
          plan={plan}
          exam={dialog.exam}
          date={clamp(plan, dialog.date)}
          onClose={close}
          onKeyStage={(keyStage) => exams.setKeyStage(plan.id, keyStage)}
          onSave={(input) => (dialog.exam ? exams.updateExam(plan.id, dialog.exam.id, input) : exams.addExam(plan.id, input))}
          onDelete={dialog.exam ? () => exams.deleteExam(plan.id, dialog.exam!.id) : undefined}
        />
      ) : null}
      {plan && dialog?.kind === 'revision' ? (
        <RevisionDialog
          plan={plan}
          item={dialog.item}
          date={dialog.date}
          time={dialog.time}
          onClose={close}
          onKeyStage={(keyStage) => exams.setKeyStage(plan.id, keyStage)}
          onSave={(input) => (dialog.item?.planId ? revision.update(dialog.item.planId, input) : revision.add(input))}
          onDelete={() => dialog.item?.planId && revision.remove(dialog.item.planId)}
          onToggleDone={() => dialog.item && toggleDone(dialog.item)}
        />
      ) : null}
      {celebrating ? <Celebration message={celebrating} onDone={stopCelebrating} /> : null}
    </>
  );
}

/**
 * My Exam Planner (#1149): named exam plans, each the weeks between a first and a last exam, with
 * the learner's own revision around them.
 */
export default function ExamPlannerPage() {
  const { status, user } = useSession();
  const student = user?.role === 'student';

  return (
    <div className={styles.page}>
      {student ? <Planner /> : <Banner />}
      {status === 'loading' ? (
        <div className={styles.notice} aria-busy="true">
          <SkeletonText lines={5} />
        </div>
      ) : null}
      {status !== 'loading' && !user ? (
        <div className={styles.notice}>
          <EmptyState
            icon={<IoCalendarOutline />}
            title="Log in to plan your exams"
            description="Your exam plans are kept on your account, next to your Revision Planner."
            action={<ButtonLink to={loginPathFor('/exam-plan')}>Log in</ButtonLink>}
          />
        </div>
      ) : null}
      {user && !student ? (
        <div className={styles.notice}>
          <EmptyState
            icon={<IoSchoolOutline />}
            title="My Exam Planner is for students"
            description="It sits on a student’s own Revision Planner, so it needs a student account."
            action={<ButtonLink to="/tools">Back to Tools &amp; Games</ButtonLink>}
          />
        </div>
      ) : null}
    </div>
  );
}
