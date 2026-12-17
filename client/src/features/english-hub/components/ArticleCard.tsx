import { IoArrowForward } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { resolveAssetUrl } from '../../../utils/api';
import type { EnglishHubArticle } from '../types';
import styles from './ArticleCard.module.css';

type Props = {
  article: EnglishHubArticle;
  /** When true, show the hub card chrome without a live navigation link. */
  preview?: boolean;
};

export function ArticleCard({ article, preview = false }: Props) {
  const image = resolveAssetUrl(article.imageUrl);
  const pct = Math.max(0, Math.min(100, article.progressPct ?? 0));

  return (
    <article className={styles.card} aria-label={preview ? 'Hub card preview' : undefined}>
      <div className={styles.media}>
        {image ? (
          <img src={image} alt="" className={styles.image} />
        ) : (
          <div className={styles.placeholder} aria-hidden />
        )}
      </div>
      <div className={styles.body}>
        <h3 className={styles.title}>{article.title}</h3>
        <p className={styles.author}>{article.author}</p>
        <div className={styles.meta}>
          {article.sectionCount > 0 && (
            <span className={styles.chip}>{article.sectionCount} sections</span>
          )}
          <span className={styles.chip}>{pct}% complete</span>
          {article.fullTextIncluded && (
            <span className={`${styles.chip} ${styles.accent}`}>Full text included</span>
          )}
        </div>
        {preview ? (
          <span className={styles.open} aria-hidden>
            <IoArrowForward />
          </span>
        ) : (
          <Link
            className={styles.open}
            to={`/english-hub/${article.slug}`}
            aria-label={`Open ${article.title}`}
          >
            <IoArrowForward aria-hidden />
          </Link>
        )}
      </div>
    </article>
  );
}
