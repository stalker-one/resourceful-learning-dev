import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  IoArrowBackOutline,
  IoArrowDown,
  IoArrowForward,
  IoArrowUp,
  IoBarChart,
  IoBook,
  IoBulb,
  IoCalculator,
  IoCalendar,
  IoCalendarOutline,
  IoCheckmark,
  IoCheckmarkCircle,
  IoClipboard,
  IoEarth,
  IoFlame,
  IoFlask,
  IoLayers,
  IoLeaf,
  IoLanguage,
  IoSettingsOutline,
  IoSparkles,
  IoTime,
} from 'react-icons/io5';
import type { IconType } from 'react-icons';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { Button, ButtonLink, EmptyState } from '../../../ui';
import { cx } from '../../../ui/cx';
import { ManageChildDrawer } from '../components/ChildDialogs';
import { ParentGuard } from '../components/ParentGuard';
import { SwitchButton } from '../components/SwitchButton';
import { firstName, goalPct, lastActiveLabel, minutesLabel, progressTip } from '../format';
import { useChild } from '../hooks';
import type { ActivityItem, ChildDetail, ChildHomework, ChildPlan, DayActivity, ProgressTrend, SubjectProgress } from '../types';
import styles from '../components/ParentHub.module.css';
import ui from '../components/ChildProgress.module.css';

const TREND: Record<ProgressTrend, { icon: JSX.Element; label: string; className: string }> = {
  up: { icon: <IoArrowUp aria-hidden="true" />, label: 'Improving', className: ui.trendUp },
  flat: { icon: <IoArrowForward aria-hidden="true" />, label: 'Steady', className: ui.trendFlat },
  down: { icon: <IoArrowDown aria-hidden="true" />, label: 'Slipping', className: ui.trendDown },
};

const ACTIVITY_LABEL: Record<string, string> = {
  topic: 'Skill Quest topic',
  quiz: 'Quiz',
  'test-me': 'Test Me in 5',
  worksheet: 'Worksheet',
  flashcards: 'Flashcards',
  roulette: 'Revision Roulette',
  'english-hub': 'English Hub',
};

type Look = { Icon: IconType; tone: string };

/** A subject's bold icon and colour (#1071): Maths a blue calculator, Biology a green leaf… */
function subjectLook(name: string): Look {
  const s = name.toLowerCase();
  if (s.includes('math')) return { Icon: IoCalculator, tone: ui.toneBlue };
  if (s.includes('bio')) return { Icon: IoLeaf, tone: ui.toneGreen };
  if (/chem|phys|science/.test(s)) return { Icon: IoFlask, tone: ui.toneTeal };
  if (s.includes('english') || s.includes('literature')) return { Icon: IoBook, tone: ui.tonePink };
  if (/history|geograph/.test(s)) return { Icon: IoEarth, tone: ui.toneAmber };
  if (/french|spanish|german|language/.test(s)) return { Icon: IoLanguage, tone: ui.toneViolet };
  return { Icon: IoLayers, tone: ui.toneViolet };
}

const BAR_TONES = [ui.barBlue, ui.barViolet, ui.barGreen, ui.barPink, ui.barAmber];

const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
const whenFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const dueFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

function todayYmd(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function Subjects({ subjects }: { subjects: SubjectProgress[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? subjects : subjects.slice(0, 4);
  return (
    <section className={ui.card} aria-labelledby="child-subjects">
      <div className={ui.cardHead}>
        <h2 id="child-subjects" className={ui.cardTitle}>
          <IoLayers className={ui.titleIcon} aria-hidden /> Subjects
        </h2>
        {subjects.length > 4 ? (
          <button type="button" className={ui.viewAll} onClick={() => setAll((v) => !v)}>
            {all ? 'Show less' : 'View all'} <IoArrowForward aria-hidden />
          </button>
        ) : null}
      </div>
      {subjects.length === 0 ? (
        <p className={ui.empty}>No subjects started yet.</p>
      ) : (
        <ul className={ui.subjects}>
          {shown.map((subject, i) => {
            const look = subjectLook(subject.subject);
            const trend = TREND[subject.trend];
            return (
              <li key={subject.subject} className={ui.subjectRow}>
                <span className={cx(ui.iconTile, look.tone)} aria-hidden>
                  <look.Icon />
                </span>
                <span className={ui.subjectName}>
                  {subject.subject}
                  <span className={cx(ui.trend, trend.className)}>
                    {trend.icon} {trend.label}
                  </span>
                </span>
                <progress
                  className={cx(ui.bar, BAR_TONES[i % BAR_TONES.length])}
                  value={subject.progressPct}
                  max={100}
                  aria-label={subject.subject}
                />
                <span className={ui.subjectStat}>
                  <span className={ui.pctPill}>{subject.progressPct}%</span>
                  <span className={ui.topics}>
                    {subject.topicsCompleted} of {subject.topicsTotal} topics
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Week({ week }: { week: DayActivity[] }) {
  const today = todayYmd();
  return (
    <section className={ui.card} aria-labelledby="child-week">
      <div className={ui.cardHead}>
        <h2 id="child-week" className={ui.cardTitle}>
          <IoCalendar className={ui.titleIcon} aria-hidden /> This week
        </h2>
      </div>
      <ul className={ui.week} aria-label="Days with learning this week">
        {week.map((day) => {
          const label = dayFormat.format(new Date(`${day.date}T12:00:00`));
          const done = day.minutes > 0;
          const isToday = day.date === today;
          return (
            <li
              key={day.date}
              className={cx(ui.day, done && ui.dayDone, isToday && ui.dayToday)}
              aria-label={`${label}: ${done ? minutesLabel(day.minutes) : 'no learning'}${isToday ? ' (today)' : ''}`}
            >
              <span className={ui.dayMark} aria-hidden>
                {done ? <IoCheckmark /> : null}
              </span>
              <span className={ui.dayName} aria-hidden>
                {label}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Homework({ items, who }: { items: ChildHomework[]; who: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 3);
  const open = items.filter((h) => !h.done).length;
  return (
    <section className={ui.card} aria-labelledby="child-homework">
      <div className={ui.cardHead}>
        <h2 id="child-homework" className={ui.cardTitle}>
          <IoClipboard className={ui.titleIcon} aria-hidden /> Homework
          {items.length ? <span className={ui.countPill}>{open} to do</span> : null}
        </h2>
        {items.length > 3 ? (
          <button type="button" className={ui.viewAll} onClick={() => setAll((v) => !v)}>
            {all ? 'Show less' : 'View all homework'} <IoArrowForward aria-hidden />
          </button>
        ) : null}
      </div>
      {items.length === 0 ? (
        <p className={ui.empty}>No homework from {who}&apos;s teacher right now.</p>
      ) : (
        <ul className={ui.homework}>
          {shown.map((item) => {
            const look = subjectLook(item.subject);
            return (
              <li key={item.id} className={cx(ui.hwRow, item.done && ui.hwRowDone)}>
                <span className={cx(ui.iconTile, look.tone)} aria-hidden>
                  <look.Icon />
                </span>
                <span className={ui.hwTitle}>
                  {item.subject} – {item.title}
                </span>
                <span className={ui.hwDue}>
                  {item.done ? <IoCheckmarkCircle aria-hidden /> : <IoCalendarOutline aria-hidden />}
                  {item.dueAt ? `${item.done ? 'Due' : 'Due:'} ${dueFormat.format(new Date(item.dueAt))}` : 'No due date'}
                </span>
                <span className={cx(ui.statusPill, item.done ? ui.statusDone : ui.statusTodo)}>
                  {item.done ? (
                    <>
                      <IoCheckmark aria-hidden /> Completed
                    </>
                  ) : (
                    'To Do'
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const PLAN_KIND: Record<ChildPlan['kind'], string> = {
  skillquest: 'Skill Quest',
  'past-paper': 'Past paper',
  other: 'Revision',
};

/** What the child planned in their Revision Planner this week, and what they ticked off (#1130). */
function RevisionPlan({ items, who }: { items: ChildPlan[]; who: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 5);
  const done = items.filter((p) => p.completed).length;
  return (
    <section className={ui.card} aria-labelledby="child-plan">
      <div className={ui.cardHead}>
        <h2 id="child-plan" className={ui.cardTitle}>
          <IoCalendar className={ui.titleIcon} aria-hidden /> Revision plan
          {items.length ? (
            <span className={ui.countPill}>
              {done} of {items.length} done
            </span>
          ) : null}
        </h2>
        {items.length > 5 ? (
          <button type="button" className={ui.viewAll} onClick={() => setAll((v) => !v)}>
            {all ? 'Show less' : 'View whole week'} <IoArrowForward aria-hidden />
          </button>
        ) : null}
      </div>
      {items.length === 0 ? (
        <p className={ui.empty}>{who} has not planned any revision for this week yet.</p>
      ) : (
        <ul className={ui.homework} aria-label={`${who}'s revision plan this week`}>
          {shown.map((item) => {
            const look = subjectLook(item.subject);
            return (
              <li key={item.id} className={cx(ui.hwRow, item.completed && ui.hwRowDone)}>
                <span className={cx(ui.iconTile, look.tone)} aria-hidden>
                  <look.Icon />
                </span>
                <span className={ui.hwTitle}>
                  {item.subject ? `${item.subject} – ` : ''}
                  {item.topic}
                </span>
                <span className={ui.hwDue}>
                  <IoCalendarOutline aria-hidden />
                  {dayFormat.format(new Date(`${item.date}T12:00:00`))}
                  {item.time ? ` ${item.time}` : ''} · {PLAN_KIND[item.kind]} · {item.duration} min
                </span>
                <span className={cx(ui.statusPill, item.completed ? ui.statusDone : ui.statusTodo)}>
                  {item.completed ? (
                    <>
                      <IoCheckmark aria-hidden /> Done
                    </>
                  ) : (
                    'Planned'
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Recent({ items }: { items: ActivityItem[] }) {
  return (
    <section className={ui.card} aria-labelledby="child-recent">
      <div className={ui.cardHead}>
        <h2 id="child-recent" className={ui.cardTitle}>
          <IoSparkles className={ui.titleIcon} aria-hidden /> Recent activity
        </h2>
      </div>
      {items.length === 0 ? (
        <p className={ui.empty}>Nothing yet this week.</p>
      ) : (
        <ul className={ui.recent}>
          {items.map((item) => {
            const look = subjectLook(item.subject);
            return (
              <li key={item.id} className={ui.recentRow}>
                <span className={cx(ui.iconTileSm, look.tone)} aria-hidden>
                  <look.Icon />
                </span>
                <span className={ui.recentCopy}>
                  <strong>{item.title}</strong>
                  <span>
                    {ACTIVITY_LABEL[item.kind] ?? 'Activity'} · {item.subject} · {whenFormat.format(new Date(item.at))}
                  </span>
                </span>
                {item.scorePct !== undefined ? <span className={ui.pctPill}>{item.scorePct}%</span> : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Progress({ child }: { child: ChildDetail }) {
  const [managing, setManaging] = useState(false);
  const pct = goalPct(child);
  const who = firstName(child.name);
  const tip = progressTip(child);

  return (
    <>
      <header className={ui.header}>
        <div>
          <p className={ui.eyebrow}>
            {child.yearGroup} · {child.mode === 'supervised' ? 'Supervised' : 'Independent'}
          </p>
          <h1 className={ui.name}>{child.name}</h1>
          <p className={ui.lede}>
            A quick view of {who}&apos;s progress. {lastActiveLabel(child.lastActiveAt)}
          </p>
        </div>
        <div className={ui.headerActions}>
          <SwitchButton child={child} />
          <Button variant="ghost" size="sm" leadingIcon={<IoSettingsOutline aria-hidden="true" />} onClick={() => setManaging(true)}>
            Manage
          </Button>
        </div>
      </header>

      <div className={ui.topRow}>
      <section aria-label="At a glance" className={ui.glance}>
        <article className={ui.glanceCard}>
          <span className={cx(ui.glanceIcon, ui.toneBlue)} aria-hidden>
            <IoTime />
          </span>
          <span className={ui.glanceCopy}>
            <strong className={ui.glanceValue}>{minutesLabel(child.weekMinutes)}</strong>
            <span className={ui.glanceLabel}>Study time this week</span>
            {child.weeklyGoalMinutes > 0 ? (
              <span className={ui.goalPill}>{pct}% of goal</span>
            ) : (
              <span className={ui.glanceHint}>No weekly goal set</span>
            )}
          </span>
        </article>
        <article className={ui.glanceCard}>
          <span className={cx(ui.glanceIcon, ui.toneOrange)} aria-hidden>
            <IoFlame />
          </span>
          <span className={ui.glanceCopy}>
            <strong className={ui.glanceValue}>
              {child.streakDays} {child.streakDays === 1 ? 'day' : 'days'}
            </strong>
            <span className={ui.glanceLabel}>Current streak</span>
          </span>
        </article>
        <article className={ui.glanceCard}>
          <span className={cx(ui.glanceIcon, ui.toneGreen)} aria-hidden>
            <IoBarChart />
          </span>
          <span className={ui.glanceCopy}>
            <strong className={ui.glanceValue}>{child.overallProgressPct}%</strong>
            <span className={ui.glanceLabel}>Overall progress</span>
            <progress className={cx(ui.bar, ui.barGreen)} value={child.overallProgressPct} max={100} aria-label={`Overall progress ${child.overallProgressPct}%`} />
          </span>
        </article>
      </section>
        <Week week={child.week} />
      </div>

      {/* Everything a parent checks, side by side, so the page reads at a glance (#119). */}
      <div className={ui.threeCol}>
        <Subjects subjects={child.subjects} />
        <Homework items={child.homework ?? []} who={who} />
        <RevisionPlan items={child.plans ?? []} who={who} />
      </div>

      <div className={ui.twoCol}>
      <section className={ui.tip} aria-label={`Tip to help ${who} improve`}>
        <span className={ui.tipIcon} aria-hidden>
          <IoBulb />
        </span>
        <div className={ui.tipCopy}>
          <h2 className={ui.tipTitle}>Tip to help {who} improve</h2>
          <p>{tip}</p>
          {child.focusAreas.length > 0 && (
            <ul className={ui.tipChips}>
              {child.focusAreas.map((topic) => {
                const look = subjectLook(topic);
                return (
                  <li key={topic}>
                    <look.Icon aria-hidden /> {topic}
                  </li>
                );
              })}
            </ul>
          )}
          <ButtonLink to="/skill-quest" variant="secondary" size="sm">
            View skills / resources
          </ButtonLink>
        </div>
        <img className={ui.tipArt} src="/images/resources-hub/ks1.png" alt="" />
      </section>

      <Recent items={child.recent} />
      </div>

      <ManageChildDrawer child={managing ? child : null} onClose={() => setManaging(false)} />
    </>
  );
}

function ChildProgress() {
  const { childId = '' } = useParams();
  const child = useChild(childId);

  return (
    <div className={cx(styles.page, ui.page)}>
      <ButtonLink to="/parent" variant="ghost" size="sm" className={styles.back} leadingIcon={<IoArrowBackOutline aria-hidden="true" />}>
        All children
      </ButtonLink>

      {child.isLoading && !child.data && <AppLoadingScreen variant="section" />}

      {child.isError && !child.data && (
        <EmptyState
          tone="error"
          title="We couldn't load this child's progress"
          description="They may have been removed from your family, or the connection dropped."
          action={<Button onClick={() => void child.refetch()}>Try again</Button>}
          secondaryAction={<ButtonLink to="/parent" variant="secondary">Back to your children</ButtonLink>}
        />
      )}

      {child.data && (
        <>
          {child.isError && (
            <p className={styles.refreshBanner} role="status">
              Couldn’t refresh this child’s progress. Showing the last loaded view.
              <Button size="sm" variant="secondary" onClick={() => void child.refetch()}>
                Try again
              </Button>
            </p>
          )}
          <Progress child={child.data} />
        </>
      )}
    </div>
  );
}

export default function ChildProgressPage() {
  return (
    <ParentGuard>
      <ChildProgress />
    </ParentGuard>
  );
}
