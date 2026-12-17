import { IoArrowForward, IoBookOutline, IoBulbOutline, IoCheckmarkCircle, IoLinkOutline, IoLocateOutline } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import type { ContextTopic } from '../../types';
import { ArtImage } from '../ArtImage';
import shared from '../study/shared.module.css';
import { StudyIcon } from '../study/StudyIcon';
import styles from './Context.module.css';

type Props = {
  articleTitle: string;
  topics: ContextTopic[];
  topicKey: string;
  topicHref: (key: string) => string;
};

/** History Meets Macbeth: the real event or belief beside the moment in the play it shapes. */
export function ContextHistory({ articleTitle, topics, topicKey, topicHref }: Props) {
  const topic = topics.find((t) => t.key === topicKey) ?? topics[0];

  return (
    <>
      <nav className={styles.chips} aria-label="Context topics">
        {topics.map((t) => {
          const active = t.key === topic.key;
          return (
            <Link
              key={t.key}
              to={topicHref(t.key)}
              className={cx(styles.chip, active && styles.chipActive)}
              aria-current={active ? 'page' : undefined}
            >
              <StudyIcon icon={t.icon} className={styles.chipIcon} />
              {t.title}
            </Link>
          );
        })}
      </nav>

      <div className={styles.meet}>
        <section className={styles.side} aria-labelledby="history-world">
          {topic.historical.imageUrl || topic.imageUrl ? (
            <ArtImage src={topic.historical.imageUrl || topic.imageUrl} className={styles.sideArt} />
          ) : null}
          <div className={styles.sideScrim} aria-hidden />
          <div className={styles.sideCopy}>
            <p className={styles.sideLabel}>The Historical World</p>
            <h2 id="history-world" className={styles.sideTitle}>
              <StudyIcon icon={topic.icon} />
              {topic.historical.title}
            </h2>
            <p className={styles.sideText}>{topic.historical.text}</p>
          </div>
        </section>
        <span className={styles.meetArrow} aria-hidden>
          <IoArrowForward />
        </span>
        <section className={styles.side} aria-labelledby="history-play">
          {topic.inside.imageUrl ? <ArtImage src={topic.inside.imageUrl} className={styles.sideArt} /> : null}
          <div className={styles.sideScrim} aria-hidden />
          <div className={styles.sideCopy}>
            <p className={styles.sideLabel}>Inside {articleTitle}</p>
            <h2 id="history-play" className={styles.sideTitle}>
              {topic.inside.title}
            </h2>
            <p className={styles.sideText}>{topic.inside.text}</p>
          </div>
        </section>
      </div>

      <div className={cx(shared.card, styles.triple)}>
        <section aria-labelledby="ctx-evidence">
          <h3 id="ctx-evidence" className={styles.miniTitle}>
            <IoBookOutline aria-hidden />
            Key Evidence
          </h3>
          <blockquote className={styles.evidence}>
            <p className={shared.quote}>“{topic.evidence.quote}”</p>
            <footer>{topic.evidence.ref}</footer>
          </blockquote>
        </section>
        <section aria-labelledby="ctx-connection">
          <h3 id="ctx-connection" className={styles.miniTitle}>
            <IoLinkOutline aria-hidden />
            The Connection
          </h3>
          <p className={shared.body}>{topic.connection}</p>
        </section>
        <section aria-labelledby="ctx-why">
          <h3 id="ctx-why" className={styles.miniTitle}>
            <IoBulbOutline aria-hidden />
            Why It Matters
          </h3>
          <ul className={styles.ticks}>
            {topic.whyItMatters.map((line) => (
              <li key={line}>
                <IoCheckmarkCircle aria-hidden />
                {line}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className={styles.takeaway} aria-labelledby="ctx-takeaway">
        <IoLocateOutline aria-hidden className={styles.takeawayIcon} />
        <h3 id="ctx-takeaway" className={styles.takeawayTitle}>
          Key Takeaway
        </h3>
        <p className={styles.takeawayText}>{topic.takeaway}</p>
      </section>
    </>
  );
}
