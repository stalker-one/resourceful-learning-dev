import { IoArrowForward, IoTrendingUpOutline } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import type { Theme } from '../../types';
import shared from '../study/shared.module.css';
import type { ThemeLinks } from './Themes';
import styles from './ThemeTrackerTab.module.css';

const MAX_LEVEL = 5;

/** Act-by-act strength of the theme: a bar per act plus the moment to read. */
export function ThemeTrackerTab({ theme, links }: { theme: Theme; links: ThemeLinks }) {
  const { stages, intro } = theme.tracker;
  if (stages.length === 0) return <p className={shared.empty}>The tracker for {theme.title} arrives with the AI import.</p>;

  return (
    <section className={shared.card} aria-labelledby="theme-tracker-heading">
      <h2 id="theme-tracker-heading" className={shared.title}>
        <IoTrendingUpOutline aria-hidden />
        {theme.title} Across the Play
      </h2>
      {intro ? <p className={shared.lead}>{intro}</p> : null}
      <ol className={styles.stages}>
        {stages.map((stage) => {
          const level = Math.min(MAX_LEVEL, Math.max(1, Math.round(stage.level)));
          return (
            <li key={stage.actKey} className={styles.stage}>
              <div className={styles.meter} aria-hidden>
                <span className={styles.bar} data-level={level} />
              </div>
              <p className={styles.strength}>
                Strength {level} / {MAX_LEVEL}
              </p>
              <p className={styles.label}>{stage.label}</p>
              <h3 className={styles.title}>{stage.title}</h3>
              <p className={styles.text}>{stage.text}</p>
              {stage.sceneKey ? (
                <Link to={links.scene(stage.sceneKey)} className={styles.read}>
                  Read {stage.sceneLabel}
                  <IoArrowForward aria-hidden />
                </Link>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
