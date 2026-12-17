import { IoArrowForward, IoCheckmarkCircle, IoLocateOutline, IoTrophyOutline } from 'react-icons/io5';
import shared from './shared.module.css';
import styles from './StrongerAnswer.module.css';

type Props = {
  headingId: string;
  title: string;
  lead: string;
  basic: string;
  stronger: string;
  why: string[];
};

/** Basic answer → stronger answer → why it is stronger; used by the character and theme studies. */
export function StrongerAnswer({ headingId, title, lead, basic, stronger, why }: Props) {
  return (
    <section className={`${shared.card} ${styles.card}`} aria-labelledby={headingId}>
      <div className={styles.build}>
        <div className={styles.buildLead}>
          <IoLocateOutline aria-hidden className={styles.buildIcon} />
          <div>
            <h2 id={headingId} className={styles.buildTitle}>
              {title}
            </h2>
            <p className={shared.lead}>{lead}</p>
          </div>
        </div>
        <div className={styles.basic}>
          <p className={styles.badgeBasic}>Basic</p>
          <p className={shared.quote}>“{basic}”</p>
        </div>
        <IoArrowForward aria-hidden className={styles.arrow} />
        <div className={styles.stronger}>
          <p className={styles.badgeStrong}>
            <IoTrophyOutline aria-hidden />
            Stronger
          </p>
          <p className={styles.strongText}>“{stronger}”</p>
        </div>
        {why.length > 0 ? (
          <div className={styles.why}>
            <p className={styles.whyTitle}>Why It’s Stronger</p>
            <ul className={styles.whyList}>
              {why.map((reason) => (
                <li key={reason}>
                  <IoCheckmarkCircle aria-hidden />
                  {reason}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
