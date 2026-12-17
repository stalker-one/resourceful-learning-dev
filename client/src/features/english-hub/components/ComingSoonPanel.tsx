import { Link } from 'react-router-dom';
import { ComingSoonBannerImage } from '../../../components/ComingSoonHero';
import styles from './ComingSoonPanel.module.css';

type Props = {
  title: string;
  overviewHref: string;
};

export function ComingSoonPanel({ title, overviewHref }: Props) {
  return (
    <div className={styles.panel}>
      <ComingSoonBannerImage className={styles.banner} />
      <p className={styles.eyebrow}>Coming soon</p>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.lead}>
        We are building this page next. The Overview is ready to use now — plot, characters, themes
        and key quotations in one place.
      </p>
      <Link className={styles.cta} to={overviewHref}>
        Back to Overview
      </Link>
    </div>
  );
}
