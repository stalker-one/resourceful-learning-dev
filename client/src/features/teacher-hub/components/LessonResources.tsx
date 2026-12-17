import { Link } from 'react-router-dom';
import { IoArrowForward, IoBook, IoBookOutline, IoChevronForward, IoDocumentText, IoPencil, IoRocket } from 'react-icons/io5';
import { cx } from '../../../ui';
import styles from './TeacherHub.module.css';

const RESOURCES = [
  {
    to: '/past-papers',
    label: 'Past papers',
    hint: 'GCSE and key-stage papers for lessons and homework.',
    Icon: IoDocumentText,
    tone: 'papers',
  },
  {
    to: '/packs',
    label: 'Study packs',
    hint: 'Topic packs and documents you can open in class.',
    Icon: IoBook,
    tone: 'packs',
  },
  {
    to: '/skill-quest',
    label: 'Skills Quest',
    hint: 'Browse the curriculum and preview topics.',
    Icon: IoRocket,
    tone: 'quest',
  },
  {
    to: '/worksheets',
    label: 'Worksheet Builder',
    hint: 'Create sheets and assign them to linked students.',
    Icon: IoPencil,
    tone: 'sheets',
  },
] as const;

const TONE_CLASS = {
  papers: styles.resourceTonePapers,
  packs: styles.resourceTonePacks,
  quest: styles.resourceToneQuest,
  sheets: styles.resourceToneSheets,
} as const;

/** Shortcuts to lesson resources teachers already have access to. */
export function LessonResources() {
  return (
    <section className={styles.resourcesBlock} aria-labelledby="teacher-resources-title">
      <div className={styles.resourcesHead}>
        <div className={styles.resourcesTitle}>
          <span className={cx(styles.panelIcon, styles.panelIconViolet)}>
            <IoBookOutline aria-hidden />
          </span>
          <span className={styles.panelHeadCopy}>
            <h2 id="teacher-resources-title" className={styles.panelTitle}>
              Teaching resources
            </h2>
            <span className={styles.panelSub}>Open resources and assign them to your classes.</span>
          </span>
        </div>
        <Link to="/packs" className={styles.viewAll}>
          View all resources <IoArrowForward aria-hidden />
        </Link>
      </div>
      <ul className={styles.resourceGrid}>
        {RESOURCES.map((item) => (
          <li key={item.to}>
            <Link to={item.to} className={cx(styles.resourceTile, TONE_CLASS[item.tone])}>
              <span className={styles.resourceIcon} aria-hidden>
                <item.Icon />
              </span>
              <span className={styles.resourceCopy}>
                <span className={styles.resourceLabel}>{item.label}</span>
                <span className={styles.resourceHint}>{item.hint}</span>
              </span>
              <IoChevronForward className={styles.resourceChevron} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
