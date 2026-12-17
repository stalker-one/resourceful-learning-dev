import { IoBookOutline, IoChevronForward } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import type { ContextTopic } from '../../types';
import { ArtImage } from '../ArtImage';
import { StudyIcon } from '../study/StudyIcon';
import styles from './Context.module.css';
import { useTextWords } from '../../content/wording';

type Props = {
  topics: ContextTopic[];
  topicHref: (key: string) => string;
};

/** Explore the Context: one numbered card per idea, each linking into History Meets Macbeth. */
export function ContextExplore({ topics, topicHref }: Props) {
  const words = useTextWords();
  return (
    <ul className={styles.topicGrid}>
      {topics.map((topic, i) => (
        <li key={topic.key} className={styles.topicCard}>
          <ArtImage src={topic.imageUrl} className={styles.topicArt} />
          <div className={styles.topicBody}>
            <h2 className={styles.topicTitle}>
              <span className={styles.number} aria-hidden>
                {i + 1}
              </span>
              <StudyIcon icon={topic.icon} className={styles.topicIcon} />
              {topic.title}
            </h2>
            <p className={styles.topicText}>{topic.summary}</p>
            <Link to={topicHref(topic.key)} className={styles.inPlay} aria-label={`${topic.title} in the ${words.work}`}>
              <IoBookOutline aria-hidden className={styles.inPlayIcon} />
              <span>
                <strong>In the {words.work}:</strong> {topic.inMacbeth}
              </span>
              <IoChevronForward aria-hidden className={styles.inPlayGo} />
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
