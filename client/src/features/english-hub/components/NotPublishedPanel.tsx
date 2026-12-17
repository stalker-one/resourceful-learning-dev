import { IoDocumentTextOutline } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import styles from './ComingSoonPanel.module.css';

type Props = {
  title: string;
  articleTitle: string;
  overviewHref: string;
};

/**
 * For pages that have a backend (#925, #928) but no published content for this article yet:
 * the text has not been imported or an admin has not published it. Not the Coming Soon banner —
 * the page exists, it is just empty for now.
 */
export function NotPublishedPanel({ title, articleTitle, overviewHref }: Props) {
  return (
    <div className={styles.panel} role="status">
      <IoDocumentTextOutline aria-hidden className={styles.icon} />
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.lead}>
        {articleTitle} has not been published here yet. The Overview has the plot, characters, themes and key quotations
        in the meantime.
      </p>
      <Link className={styles.cta} to={overviewHref}>
        Back to Overview
      </Link>
    </div>
  );
}
