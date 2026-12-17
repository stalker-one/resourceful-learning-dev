import { IoArrowForward, IoCheckmarkCircle, IoListOutline, IoLocateOutline, IoPersonCircleOutline } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { resolveAssetUrl } from '../../../../utils/api';
import type { ThemesResponse, ThemeSummary } from '../../types';
import { ArtImage } from '../ArtImage';
import shared from '../study/shared.module.css';
import { ThemeBadge } from './ThemeBadge';
import type { ThemeLinks } from './Themes';
import styles from './ThemesIndex.module.css';

type Props = {
  articleTitle: string;
  bannerUrl: string;
  themes: ThemeSummary[];
  recommended: ThemesResponse['recommended'];
  completedKeys: string[];
  links: ThemeLinks;
};

export function ThemesIndex({ articleTitle, bannerUrl, themes, recommended, completedKeys, links }: Props) {
  const banner = resolveAssetUrl(bannerUrl);
  const start = recommended ? themes.find((t) => t.key === recommended.themeKey) : undefined;
  const mastered = themes.filter((t) => completedKeys.includes(t.key)).length;

  return (
    <>
      <header className={styles.hero}>
        {banner ? <img className={styles.image} src={banner} alt="" aria-hidden /> : null}
        <div className={styles.scrim} aria-hidden />
        <div className={styles.inner}>
          <p className={styles.eyebrow}>
            {articleTitle} <span aria-hidden>|</span> English Hub
          </p>
          <h1 className={styles.title}>
            Themes in <em>{articleTitle}</em>
          </h1>
          <p className={styles.lead}>Discover the big ideas behind the story and how the writer explores them.</p>
          <p className={styles.progress}>
            <IoCheckmarkCircle aria-hidden />
            {mastered} / {themes.length} themes mastered
          </p>
        </div>
      </header>

      <ul className={styles.grid}>
        {themes.map((theme) => {
          const done = completedKeys.includes(theme.key);
          return (
            <li key={theme.key} className={styles.card}>
              <div className={styles.art}>
                <ArtImage src={theme.imageUrl} />
                {done ? (
                  <span className={styles.done}>
                    <IoCheckmarkCircle aria-hidden />
                    Mastered
                  </span>
                ) : null}
              </div>
              <div className={styles.body}>
                <h2 className={styles.cardTitle}>
                  <ThemeBadge icon={theme.icon} className={styles.cardIcon} />
                  {theme.title}
                </h2>
                <p className={styles.summary}>{theme.summary}</p>
                {theme.characters.length > 0 ? (
                  <ul className={styles.people} aria-label={`Characters linked to ${theme.title}`}>
                    {theme.characters.map((name) => (
                      <li key={name}>
                        <IoPersonCircleOutline aria-hidden />
                        {name}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <Link to={links.theme(theme.key)} className={`${shared.primary} ${styles.explore}`}>
                  Explore Theme
                  <span className={styles.srOnly}>: {theme.title}</span>
                  <IoArrowForward aria-hidden />
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      {start && recommended ? (
        <section className={styles.start} aria-labelledby="themes-start-heading">
          <IoLocateOutline aria-hidden className={styles.startIcon} />
          <h2 id="themes-start-heading" className={styles.startTitle}>
            Not Sure Where to Start?
          </h2>
          <p className={styles.startText}>{recommended.reason}</p>
          <div className={styles.startActions}>
            <Link to={links.theme(start.key)} className={shared.primary}>
              <ThemeBadge icon={start.icon} />
              Explore {start.title}
              <IoArrowForward aria-hidden />
            </Link>
            <Link to={links.overview} className={shared.button}>
              <IoListOutline aria-hidden />
              View Themes Summary
            </Link>
          </div>
        </section>
      ) : null}
    </>
  );
}
