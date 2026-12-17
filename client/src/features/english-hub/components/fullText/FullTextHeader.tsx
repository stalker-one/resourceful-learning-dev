import { IoBookOutline } from 'react-icons/io5';
import { resolveAssetUrl } from '../../../../utils/api';
import type { EnglishHubArticle, EnglishHubSection } from '../../types';
import styles from './FullTextHeader.module.css';
import { useTextWords } from '../../content/wording';

type Props = {
  article: Pick<EnglishHubArticle, 'title' | 'imageUrl'>;
  section: Pick<EnglishHubSection, 'pageDescription' | 'bannerImageUrl'>;
  readCount: number;
  totalScenes: number;
};

export function FullTextHeader({ article, section, readCount, totalScenes }: Props) {
  const words = useTextWords();
  const banner = resolveAssetUrl(section.bannerImageUrl || article.imageUrl || '');
  const pct = totalScenes > 0 ? Math.round((readCount / totalScenes) * 100) : 0;

  return (
    <header className={styles.header}>
      {banner ? <img className={styles.image} src={banner} alt="" aria-hidden /> : null}
      <div className={styles.scrim} aria-hidden />
      <div className={styles.inner}>
        <div className={styles.copy}>
          <p className={styles.eyebrow}>GCSE English Literature</p>
          <h1 className={styles.title}>{article.title}</h1>
          {section.pageDescription ? <p className={styles.subtitle}>{section.pageDescription}</p> : null}
        </div>
        {totalScenes > 0 ? (
          <div className={styles.progressCard}>
            <span className={styles.progressIcon} aria-hidden>
              <IoBookOutline />
            </span>
            <div className={styles.progressBody}>
              <p className={styles.progressText}>
                {readCount} / {totalScenes} scenes
              </p>
              <progress
                className={styles.progressBar}
                max={totalScenes}
                value={readCount}
                aria-label={`${pct}% of ${words.scenes} read`}
              />
            </div>
          </div>
        ) : null}
      </div>
    </header>
  );
}
