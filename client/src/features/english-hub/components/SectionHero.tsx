import { resolveAssetUrl } from '../../../utils/api';
import type { EnglishHubArticle, EnglishHubSection } from '../types';
import styles from './SectionHero.module.css';

type Props = {
  section: EnglishHubSection;
  article?: Pick<EnglishHubArticle, 'imageUrl' | 'quoteImageUrl' | 'quoteText' | 'quoteAttribution'>;
};

export function SectionHero({ section, article }: Props) {
  const banner = resolveAssetUrl(section.bannerImageUrl || article?.quoteImageUrl || article?.imageUrl || '');
  const quote = article?.quoteText?.trim() || '';
  const who = article?.quoteAttribution?.trim() || '';

  return (
    <header className={styles.hero}>
      {banner ? (
        <img className={styles.image} src={banner} alt="" aria-hidden />
      ) : (
        <div className={styles.fallback} aria-hidden />
      )}
      <div className={styles.scrim} aria-hidden />
      <div className={quote ? styles.inner : styles.innerPlain}>
        <div className={styles.copy}>
          <p className={styles.eyebrow}>{section.pageEyebrow || 'GCSE English Literature'}</p>
          <h1 className={styles.title}>{section.pageTitle}</h1>
          {section.pageDescription ? <p className={styles.subtitle}>{section.pageDescription}</p> : null}
        </div>
        {quote ? (
          <blockquote className={styles.quote}>
            <p>“{quote}”</p>
            {who ? <footer>— {who}</footer> : null}
          </blockquote>
        ) : null}
      </div>
    </header>
  );
}
