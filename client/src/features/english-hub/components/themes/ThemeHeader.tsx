import { IoAppsOutline, IoCheckmarkCircle } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { resolveAssetUrl } from '../../../../utils/api';
import { cx } from '../../../../ui/cx';
import type { Theme, ThemeSummary } from '../../types';
import styles from '../study/StudyHeader.module.css';
import { ThemeBadge } from './ThemeBadge';
import { THEME_TABS, type ThemeTab } from './tabs';
import { useTextWords, type TextWords } from '../../content/wording';

type Props = {
  articleTitle: string;
  bannerUrl: string;
  themes: ThemeSummary[];
  completedKeys: string[];
  theme: Pick<Theme, 'key' | 'title' | 'icon' | 'tagline' | 'imageUrl'>;
  tab: ThemeTab;
  allThemesHref: string;
  hrefFor: (themeKey: string, tab?: ThemeTab) => string;
};

/** Tracker, Key Evidence and Exam Focus retitle the hero, as in the references. */
function heroCopy(tab: ThemeTab, title: string, tagline: string, words: TextWords) {
  const lower = title.toLowerCase();
  if (tab === 'tracker') return { sub: 'Theme Tracker', text: `Follow ${lower} ${words.Unit.toLowerCase()} by ${words.Unit.toLowerCase()} through the ${words.work}.` };
  if (tab === 'evidence') {
    return {
      sub: 'Key Evidence & Connections',
      text: 'The most important quotations, analysis and links to help you write a stronger answer.',
    };
  }
  if (tab === 'exam') return { sub: 'Exam Focus', text: `Turn your understanding of ${lower} into a high-scoring GCSE answer.` };
  return { sub: '', text: tagline };
}

export function ThemeHeader({ articleTitle, bannerUrl, themes, completedKeys, theme, tab, allThemesHref, hrefFor }: Props) {
  const words = useTextWords();
  const banner = resolveAssetUrl(theme.imageUrl || bannerUrl);
  const copy = heroCopy(tab, theme.title, theme.tagline, words);

  return (
    <>
      <nav className={styles.chips} aria-label="Themes">
        <Link to={allThemesHref} className={styles.chip}>
          <span className={styles.chipIcon}>
            <IoAppsOutline aria-hidden />
          </span>
          <span className={styles.chipName}>All Themes</span>
        </Link>
        {themes.map((t) => {
          const active = t.key === theme.key;
          const done = completedKeys.includes(t.key);
          return (
            <Link
              key={t.key}
              to={hrefFor(t.key)}
              className={cx(styles.chip, active && styles.chipActive)}
              aria-current={active ? 'page' : undefined}
            >
              <ThemeBadge icon={t.icon} className={styles.chipIcon} />
              <span className={styles.chipName}>{t.title}</span>
              {done ? (
                <>
                  <IoCheckmarkCircle aria-hidden className={styles.done} />
                  <span className={styles.srOnly}>(mastered)</span>
                </>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <header className={styles.hero}>
        {banner ? <img className={styles.image} src={banner} alt="" aria-hidden /> : null}
        <div className={styles.scrim} aria-hidden />
        <div className={styles.inner}>
          <div className={styles.copy}>
            <p className={styles.eyebrow}>
              {articleTitle} <span aria-hidden>|</span> Theme Study
            </p>
            <div className={styles.titleRow}>
              <ThemeBadge icon={theme.icon} className={styles.titleIcon} />
              <h1 className={styles.name}>{theme.title}</h1>
            </div>
            {copy.sub ? <p className={styles.role}>{copy.sub}</p> : null}
          </div>
          {copy.text ? <p className={styles.tagline}>{copy.text}</p> : null}
        </div>
      </header>

      <nav className={cx(styles.tabs, styles.tabsFour)} aria-label={`${theme.title} study`}>
        {THEME_TABS.map((t) => {
          const active = t.key === tab;
          return (
            <Link
              key={t.key}
              to={hrefFor(theme.key, t.key)}
              className={cx(styles.tab, active && styles.tabActive)}
              aria-current={active ? 'page' : undefined}
            >
              {t.icon}
              {t.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
