import { useState } from 'react';
import {
  IoAdd,
  IoCalendarOutline,
  IoDocumentTextOutline,
  IoFlagOutline,
  IoFlashOutline,
  IoLayersOutline,
  IoPeopleOutline,
  IoPersonOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import { cx } from '../../../ui';
import {
  canOpen,
  dueLabel,
  matchesFilter,
  statusOf,
  TYPE_LABEL,
  type HomeworkFilter,
  type HomeworkItem,
  type HomeworkType,
} from '../homework';
import styles from './HomeworkPanel.module.css';

const FILTERS: { id: HomeworkFilter; label: string }[] = [
  { id: 'all', label: 'All Tasks' },
  { id: 'active', label: 'Active' },
  { id: 'due-soon', label: 'Due Soon' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'completed', label: 'Completed' },
];

const TYPE_ICON: Record<HomeworkType, typeof IoDocumentTextOutline> = {
  worksheet: IoDocumentTextOutline,
  'past-paper': IoLayersOutline,
  'skills-quest': IoTrophyOutline,
  flashcards: IoFlashOutline,
  custom: IoFlagOutline,
};

function assignedLabel(item: HomeworkItem): string {
  const { kind, count } = item.assignedTo;
  return kind === 'class' ? `Whole class (${count})` : `${count} student${count === 1 ? '' : 's'}`;
}

type Props = {
  items: HomeworkItem[];
  loading: boolean;
  onAssign: () => void;
  /** Open a task to see who it was set for and how each of them got on (#1192). */
  onOpen?: (homeworkId: string) => void;
};

/** The class Homework tab (#935): filters by status and a task table that folds into cards on phones. */
export function HomeworkPanel({ items, loading, onAssign, onOpen }: Props) {
  const [filter, setFilter] = useState<HomeworkFilter>('all');
  const now = new Date();
  const shown = items.filter((item) => matchesFilter(item, filter, now));

  return (
    <section className={styles.panel} aria-labelledby="class-homework-heading">
      <header className={styles.head}>
        <span className={styles.headIcon} aria-hidden>
          <IoCalendarOutline />
        </span>
        <div className={styles.headCopy}>
          <h3 id="class-homework-heading" className={styles.title}>
            Homework
          </h3>
          <p className={styles.lead}>Assign, track and manage student work.</p>
        </div>
        <button type="button" className={styles.assign} onClick={onAssign}>
          <IoAdd aria-hidden />
          Assign Homework
        </button>
      </header>

      <div className={styles.filters} role="group" aria-label="Filter homework">
        {FILTERS.map((option) => {
          const count = items.filter((item) => matchesFilter(item, option.id, now)).length;
          const on = filter === option.id;
          return (
            <button
              key={option.id}
              type="button"
              className={cx(styles.filter, on && styles.filterOn)}
              aria-pressed={on}
              onClick={() => setFilter(option.id)}
            >
              {option.id === 'due-soon' && <span className={styles.dot} aria-hidden />}
              {option.label} ({count})
            </button>
          );
        })}
      </div>

      {loading && <p className={styles.empty}>Loading homework…</p>}
      {!loading && shown.length === 0 && (
        <p className={styles.empty}>{items.length === 0 ? 'No homework assigned yet.' : 'Nothing here right now.'}</p>
      )}
      {shown.length > 0 && (
        <div className={styles.table} role="table" aria-label="Homework tasks">
          <div className={styles.headRow} role="row">
            <span role="columnheader">Task</span>
            <span role="columnheader">Assigned to</span>
            <span role="columnheader">Due Date</span>
            <span role="columnheader">Progress</span>
          </div>
          {shown.map((item) => {
            const Icon = TYPE_ICON[item.type];
            const status = statusOf(item, now);
            const due = dueLabel(item.dueAt, now);
            const urgent = status === 'due-soon' || status === 'overdue';
            const pct = item.progress && item.progress.total > 0
              ? Math.round((item.progress.completed / item.progress.total) * 100)
              : 0;
            return (
              <div key={item.id} className={styles.row} role="row">
                <div className={styles.task} role="cell">
                  <span className={styles.taskIcon} data-type={item.type} aria-hidden>
                    <Icon />
                  </span>
                  <div className={styles.taskCopy}>
                    {onOpen && canOpen(item) ? (
                      <button
                        type="button"
                        className={cx(styles.taskTitle, styles.taskOpen)}
                        title="See who it was set for and their results"
                        onClick={() => onOpen(item.id)}
                      >
                        {TYPE_LABEL[item.type]}: {item.title}
                      </button>
                    ) : (
                      <p className={styles.taskTitle}>
                        {TYPE_LABEL[item.type]}: {item.title}
                      </p>
                    )}
                    {item.tags.length > 0 && (
                      <ul className={styles.tags}>
                        {item.tags.map((tag, i) => (
                          <li key={tag} className={i === 0 ? styles.tag : styles.tagSubject}>
                            {tag}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
                <div className={styles.cell} role="cell">
                  {item.assignedTo.kind === 'class' ? (
                    <IoPeopleOutline aria-hidden className={styles.cellIcon} />
                  ) : (
                    <IoPersonOutline aria-hidden className={styles.cellIcon} />
                  )}
                  {onOpen && canOpen(item) ? (
                    <button type="button" className={styles.assignedOpen} onClick={() => onOpen(item.id)}>
                      {assignedLabel(item)}
                    </button>
                  ) : (
                    <span>{assignedLabel(item)}</span>
                  )}
                </div>
                <div className={cx(styles.cell, urgent && styles.urgent)} role="cell">
                  <IoCalendarOutline aria-hidden className={styles.cellIcon} />
                  <span className={styles.due}>
                    {due.relative === 'Tomorrow' || due.relative === 'Today' ? (
                      <strong>{due.relative}</strong>
                    ) : (
                      <>
                        <strong>{due.date}</strong>
                        {due.relative && <span>{due.relative}</span>}
                      </>
                    )}
                  </span>
                </div>
                <div className={styles.progress} role="cell">
                  {item.progress ? (
                    <>
                      <span className={styles.bar} aria-hidden>
                        <span className={styles.fill} data-tone={pct >= 70 ? 'high' : 'low'} data-pct={Math.round(pct / 10) * 10} />
                      </span>
                      <span className={styles.progressText}>
                        {item.progress.completed} / {item.progress.total} <span>({pct}%)</span>
                      </span>
                    </>
                  ) : (
                    <span className={styles.untracked}>Progress not tracked yet</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
