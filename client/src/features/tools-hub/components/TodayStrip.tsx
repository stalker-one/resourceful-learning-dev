import { Link } from 'react-router-dom';
import { useFeatureFlags } from '../../../core/features';
import { useSession } from '../../../core/session';
import { buildToolCards } from '../catalogue';
import styles from './TodayStrip.module.css';

/** Signed-in learners only: quick links into today's plan, rendered under the Home hero. */
export default function TodayStrip() {
  const { features } = useFeatureFlags();
  const { status, user } = useSession();

  if (status !== 'authenticated' || !user) return null;

  const cards = buildToolCards(features);
  const examPlan = cards.find((card) => card.key === 'exam-plan');
  return (
    <section className={styles.strip} aria-labelledby="today-strip-heading">
      <div className={styles.inner}>
        <div>
          <p className={styles.kicker}>Today</p>
          <h2 className={styles.title} id="today-strip-heading">
            {user.role === 'parent' ? "Today for your child" : 'Pick up where you left off'}
          </h2>
        </div>
        <ul className={styles.actions}>
          <li>
            {examPlan && !examPlan.comingSoon ? (
              <Link to={examPlan.path}>Open My Exam Planner</Link>
            ) : (
              <span>My Exam Planner · Coming soon</span>
            )}
          </li>
          <li>
            <Link to="/tools">Browse Tools &amp; Games</Link>
          </li>
        </ul>
      </div>
    </section>
  );
}
