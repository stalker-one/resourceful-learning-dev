import {
  IoBookOutline,
  IoCreateOutline,
  IoStatsChartOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import styles from './HubHero.module.css';

const FEATURES = [
  { icon: IoBookOutline, label: 'Study', text: 'Clear, structured notes' },
  { icon: IoCreateOutline, label: 'Practise', text: 'Exam-style questions' },
  { icon: IoTrophyOutline, label: 'Earn Rewards', text: 'Gain XP and trophies' },
  { icon: IoStatsChartOutline, label: 'Track Progress', text: 'See your improvement' },
] as const;

export function HubHero() {
  return (
    <header className={styles.hero}>
      <img
        className={styles.banner}
        src="/images/english-gcse-banner.png"
        alt=""
        aria-hidden
      />
      <div className={styles.copy}>
        <p className={styles.eyebrow}>GCSE English</p>
        <h1 className={styles.title}>
          English <span>Learning Hub</span>
        </h1>
        <p className={styles.subtitle}>
          Explore English Literature and Language with clear explanations, guided learning,
          practice questions and exam-style support. Pick a text to start your journey.
        </p>
        <ul className={styles.features}>
          {FEATURES.map(({ icon: Icon, label, text }) => (
            <li key={label} className={styles.feature}>
              <span className={styles.featureIcon} aria-hidden>
                <Icon />
              </span>
              <span>
                <strong>{label}</strong>
                <span>{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </header>
  );
}
