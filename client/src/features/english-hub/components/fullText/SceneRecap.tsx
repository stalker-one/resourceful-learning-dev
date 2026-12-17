import { IoArrowForward, IoCheckmarkCircle, IoDocumentTextOutline, IoLocateOutline } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import type { FullTextRecap } from '../../types';
import styles from './SceneRecap.module.css';

export function SceneRecap({ recap }: { recap: FullTextRecap }) {
  return (
    <section className={styles.recap} aria-labelledby="scene-recap-title">
      <div className={styles.lead}>
        <span className={styles.leadIcon} aria-hidden>
          <IoDocumentTextOutline />
        </span>
        <h2 id="scene-recap-title" className={styles.leadTitle}>
          Scene Recap
        </h2>
      </div>
      <div className={styles.item}>
        <IoCheckmarkCircle aria-hidden className={styles.iconDone} />
        <div>
          <h3 className={styles.itemTitle}>What happened?</h3>
          <p className={styles.itemText}>{recap.whatHappened}</p>
        </div>
      </div>
      <div className={styles.item}>
        <IoLocateOutline aria-hidden className={styles.icon} />
        <div>
          <h3 className={styles.itemTitle}>Why it matters</h3>
          <p className={styles.itemText}>{recap.whyItMatters}</p>
        </div>
      </div>
      <div className={styles.item}>
        <span aria-hidden className={styles.quoteGlyph}>
          “
        </span>
        <div>
          <h3 className={styles.itemTitle}>One quote to remember</h3>
          <p className={styles.itemText}>“{recap.quote}”</p>
        </div>
      </div>
      {recap.checkHref ? (
        <Link className={styles.cta} to={recap.checkHref}>
          Check My Understanding
          <IoArrowForward aria-hidden />
        </Link>
      ) : null}
    </section>
  );
}
