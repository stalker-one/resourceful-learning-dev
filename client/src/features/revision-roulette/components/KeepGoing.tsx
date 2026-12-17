import {
  IoArrowForward,
  IoCheckmarkCircleOutline,
  IoChevronForward,
  IoDiceOutline,
  IoStarOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { Card } from '../../../ui';
import { iconFor } from '../segments';
import type { SpinHistoryItem } from '../types';
import styles from './Roulette.module.css';

const USEFUL_FOR = [
  'Quick revision sessions',
  'Finding weak areas',
  'Topics you keep putting off',
  'Making revision fun',
  'Mixing subjects',
];

/** After a few spins: what today added up to, what came up, and a way to start over. */
export function KeepGoing({
  spinsToday,
  xpEarned,
  recent,
}: {
  spinsToday: number;
  xpEarned: number;
  recent: SpinHistoryItem[];
}) {
  return (
    <section className={styles.keepGoing} aria-labelledby="roulette-keep-going">
      <div className={styles.keepPanel}>
        <div className={styles.keepHead}>
          <div>
            <h2 className={styles.keepTitle} id="roulette-keep-going">
              Keep going!
            </h2>
            <p className={styles.hint}>Spin again or explore more topics.</p>
          </div>
          <div className={styles.keepStats}>
            <span className={styles.keepStat}>
              <IoTrophyOutline aria-hidden />
              <strong>{spinsToday}</strong>
              Spins today
            </span>
            <span className={styles.keepStat}>
              <IoCheckmarkCircleOutline aria-hidden />
              <strong>{xpEarned}</strong>
              XP earned
            </span>
          </div>
        </div>

        {recent.length > 0 && (
          <div className={styles.recentBlock}>
            <h3 className={styles.recentTitle}>Recent picks</h3>
            <ul className={styles.recentRow}>
              {recent.map((item) => (
                <li key={item.id}>
                  <div className={styles.recentItem}>
                    <span className={styles.recentBadge} aria-hidden>
                      {iconFor(item.subjectName)}
                    </span>
                    <span className={styles.recentCopy}>
                      <strong className={styles.recentTopic}>{item.topic}</strong>
                      <span className={styles.hint}>{item.subjectName}</span>
                    </span>
                    <IoChevronForward className={styles.recentGo} aria-hidden />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className={styles.keepLower}>
          <Link className={styles.newWheel} to="/roulette/build">
            <span className={styles.wayIcon} aria-hidden>
              <IoDiceOutline />
            </span>
            <span className={styles.wayText}>
              <strong className={styles.wayTitle}>Try a new wheel</strong>
              <span className={styles.wayBody}>Reset and add different topics.</span>
            </span>
            <IoArrowForward className={styles.wayGo} aria-hidden />
          </Link>

          <Card padding="lg" className={styles.usefulCard}>
            <h3 className={styles.usefulTitle}>
              <IoStarOutline aria-hidden />
              Useful for…
            </h3>
            <ul className={styles.usefulList}>
              {USEFUL_FOR.map((item) => (
                <li key={item}>
                  <IoCheckmarkCircleOutline aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </section>
  );
}
