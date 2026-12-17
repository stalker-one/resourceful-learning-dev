import { IoCheckmark, IoSparkles, IoSunnyOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { HOMEWORK_KIND_LABEL, type AssignedHomework } from '../homework';
import { fmtTime, subjectStyle } from '../utils';
import styles from './Today.module.css';

type Plan = { id: string; subject?: string; topic?: string; time?: string; duration?: number; completed?: boolean };

type Props = {
  plans: Plan[];
  homework: AssignedHomework[];
  onTogglePlan: (plan: Plan) => void;
  onOpenHomework: (item: AssignedHomework) => void;
  onPlanWeek: () => void;
};

/**
 * Today (#1031): what is on today, ticked off in one tap — the week grid is for planning, this is
 * for doing. Nothing on today says so and offers the quickest way to fill the week.
 */
export function TodayStrip({ plans, homework, onTogglePlan, onOpenHomework, onPlanWeek }: Props) {
  const done = plans.filter((p) => p.completed).length + homework.filter((h) => h.done).length;
  const total = plans.length + homework.length;

  return (
    <section className={styles.today} aria-labelledby="planner-today">
      <div className={styles.head}>
        <h3 id="planner-today">
          <IoSunnyOutline aria-hidden /> Today
        </h3>
        {total > 0 ? (
          <span className={styles.count}>
            {done}/{total} done
          </span>
        ) : null}
      </div>

      {total === 0 ? (
        <div className={styles.empty}>
          <p>Nothing planned for today.</p>
          <button type="button" className={styles.emptyCta} onClick={onPlanWeek}>
            <IoSparkles aria-hidden /> Plan my week
          </button>
        </div>
      ) : (
        <ul className={styles.list}>
          {homework.map((item) => (
            <li key={`hw-${item.id}`}>
              <button type="button" className={cx(styles.item, styles.homework, item.done && styles.done)} onClick={() => onOpenHomework(item)}>
                <span className={styles.badge}>{HOMEWORK_KIND_LABEL[item.kind]}</span>
                <span className={styles.title}>{item.title}</span>
                <span className={styles.meta}>Due today</span>
              </button>
            </li>
          ))}
          {plans.map((plan) => {
            const tone = subjectStyle(plan.subject);
            return (
              <li key={plan.id}>
                <div className={cx(styles.item, tone.bg, tone.border, plan.completed && styles.done)}>
                  <button
                    type="button"
                    className={cx(styles.tick, plan.completed && styles.tickOn)}
                    aria-pressed={Boolean(plan.completed)}
                    aria-label={`${plan.completed ? 'Undo' : 'Mark done'}: ${plan.subject} ${plan.topic ?? ''}`.trim()}
                    onClick={() => onTogglePlan(plan)}
                  >
                    <IoCheckmark aria-hidden />
                  </button>
                  <span className={cx(styles.subject, tone.text)}>{plan.subject}</span>
                  <span className={styles.title}>{plan.topic}</span>
                  <span className={styles.meta}>
                    {[fmtTime(plan.time), plan.duration ? `${plan.duration} min` : ''].filter(Boolean).join(' · ')}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
