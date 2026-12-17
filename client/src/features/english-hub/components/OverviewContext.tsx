import { IoReaderOutline } from 'react-icons/io5';
import { resolveAssetUrl } from '../../../utils/api';
import styles from './OverviewContext.module.css';

type Props = {
  heading: string;
  body: string;
  imageUrl?: string;
};

export function OverviewContext({ heading, body, imageUrl }: Props) {
  const image = resolveAssetUrl(imageUrl || '');

  return (
    <section className={styles.wrap} aria-labelledby="overview-context">
      <header className={styles.head}>
        <IoReaderOutline aria-hidden />
        <h2 id="overview-context">{heading}</h2>
      </header>
      <div className={styles.grid}>
        <div className={styles.body}>
          {body
            .split(/\n\s*\n/)
            .map((para) => para.trim())
            .filter(Boolean)
            .map((para, i) => (
              <p key={i}>{para}</p>
            ))}
        </div>
        {image ? (
          <img className={styles.art} src={image} alt="" />
        ) : (
          <div className={styles.artEmpty} aria-hidden />
        )}
      </div>
    </section>
  );
}
