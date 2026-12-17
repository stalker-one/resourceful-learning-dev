import { IoCheckmarkCircle, IoEllipseOutline, IoRadioButtonOn } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { resolveAssetUrl } from '../../../../utils/api';
import { cx } from '../../../../ui/cx';
import type { ActSummary, EnglishHubArticle, EnglishHubSection } from '../../types';
import styles from './ActHeader.module.css';
import { unitOf, useTextWords } from '../../content/wording';

type Props = {
  article: Pick<EnglishHubArticle, 'title' | 'imageUrl'>;
  section: Pick<EnglishHubSection, 'pageDescription' | 'bannerImageUrl'>;
  acts: ActSummary[];
  activeKey: string | null;
  completedActKeys: string[];
  hrefFor: (actKey: string) => string;
};

export function ActHeader({ article, section, acts, activeKey, completedActKeys, hrefFor }: Props) {
  const words = useTextWords();
  const unit = unitOf(acts[0]?.label, words.Unit);
  const banner = resolveAssetUrl(section.bannerImageUrl || article.imageUrl || '');
  const done = acts.filter((a) => completedActKeys.includes(a.key)).length;

  return (
    <>
      <header className={styles.hero}>
        {banner ? <img className={styles.image} src={banner} alt="" aria-hidden /> : null}
        <div className={styles.scrim} aria-hidden />
        <div className={styles.copy}>
          <p className={styles.eyebrow}>GCSE English Literature</p>
          <h1 className={styles.title}>{article.title}: The Story Unfolds</h1>
          {section.pageDescription ? <p className={styles.subtitle}>{section.pageDescription}</p> : null}
        </div>
      </header>

      <div className={styles.bar}>
        <nav className={styles.tabs} aria-label={`${unit}s`}>
          {acts.map((act) => {
            const active = act.key === activeKey;
            const complete = completedActKeys.includes(act.key);
            return (
              <Link
                key={act.key}
                to={hrefFor(act.key)}
                className={cx(styles.tab, active && styles.tabActive)}
                aria-current={active ? 'page' : undefined}
              >
                <span className={cx(styles.mark, complete && styles.markDone)} aria-hidden>
                  {active ? <IoRadioButtonOn /> : complete ? <IoCheckmarkCircle /> : <IoEllipseOutline />}
                </span>
                <span className={styles.tabText}>
                  <span className={styles.tabLabel}>{act.label}</span>
                  <span className={styles.tabTitle}>{act.title}</span>
                </span>
                {complete ? <span className={styles.srOnly}>(completed)</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className={styles.progress}>
          <p className={styles.progressText}>
            {done} / {acts.length} Acts Completed
          </p>
          <progress
            className={styles.progressBar}
            max={acts.length || 1}
            value={done}
            aria-label={`${done} of ${acts.length} ${unit.toLowerCase()}s completed`}
          />
        </div>
      </div>
    </>
  );
}
