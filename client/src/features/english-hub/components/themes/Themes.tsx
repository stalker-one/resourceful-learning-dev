import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppLoadingScreen } from '../../../../components/AppLoadingScreen';
import { useThemes } from '../../hooks/useThemes';
import type { EnglishHubArticle, EnglishHubSection } from '../../types';
import { ComingSoonPanel } from '../ComingSoonPanel';
import { ThemeEvidenceTab } from './ThemeEvidenceTab';
import { ThemeExamTab } from './ThemeExamTab';
import { ThemeHeader } from './ThemeHeader';
import { ThemeOverviewTab } from './ThemeOverviewTab';
import { ThemesIndex } from './ThemesIndex';
import { ThemeTrackerTab } from './ThemeTrackerTab';
import { isThemeTab, type ThemeTab } from './tabs';
import styles from './Themes.module.css';

type Props = {
  article: EnglishHubArticle;
  section: EnglishHubSection;
};

export type ThemeLinks = {
  theme: (themeKey: string, tab?: ThemeTab) => string;
  scene: (sceneKey: string, mode?: 'analyse') => string;
  character: (characterKey: string) => string;
  /** Another page of this article, e.g. `context`. */
  section: (sectionKey: string) => string;
  overview: string;
};

/** `/themes` lists the themes; `/themes?theme=ambition&tab=evidence` opens one theme study. */
export function Themes({ article, section }: Props) {
  const [params] = useSearchParams();
  const { status, error, themes, recommended, themeKey, theme, quiz, completedThemeKeys, submitQuiz } = useThemes(
    article.slug,
    params.get('theme'),
  );
  const askedTab = params.get('tab');
  const tab: ThemeTab = isThemeTab(askedTab) ? askedTab : 'overview';

  const themeHref = useCallback(
    (key: string, nextTab?: ThemeTab) => {
      const q = new URLSearchParams({ theme: key });
      if (nextTab && nextTab !== 'overview') q.set('tab', nextTab);
      return `/english-hub/${article.slug}/themes?${q.toString()}`;
    },
    [article.slug],
  );
  const sceneHref = useCallback(
    (sceneKey: string, mode?: 'analyse') =>
      `/english-hub/${article.slug}/full-text?scene=${encodeURIComponent(sceneKey)}${mode ? `&mode=${mode}` : ''}`,
    [article.slug],
  );
  const characterHref = useCallback(
    (characterKey: string) => `/english-hub/${article.slug}/characters?character=${encodeURIComponent(characterKey)}`,
    [article.slug],
  );
  const sectionHref = useCallback((sectionKey: string) => `/english-hub/${article.slug}/${sectionKey}`, [article.slug]);
  const overviewHref = sectionHref('overview');
  const links: ThemeLinks = {
    theme: themeHref,
    scene: sceneHref,
    character: characterHref,
    section: sectionHref,
    overview: overviewHref,
  };

  if (status === 'loading') return <AppLoadingScreen variant="section" />;
  if (status === 'missing') {
    return <ComingSoonPanel title={section.navLabel || 'Themes'} overviewHref={overviewHref} />;
  }
  if (status === 'error') {
    return (
      <p className={styles.status} role="alert">
        {error || 'Could not load the themes.'}
      </p>
    );
  }

  const bannerUrl = section.bannerImageUrl || article.imageUrl;

  if (!themeKey) {
    return (
      <div className={styles.root}>
        <ThemesIndex
          articleTitle={article.title}
          bannerUrl={bannerUrl}
          themes={themes}
          recommended={recommended}
          completedKeys={completedThemeKeys}
          links={links}
        />
      </div>
    );
  }

  const position = themes.findIndex((t) => t.key === themeKey);
  const nextTheme = position >= 0 ? themes[position + 1] : undefined;
  const allThemesHref = `/english-hub/${article.slug}/themes`;

  return (
    <div className={styles.root}>
      {theme ? (
        <>
          <ThemeHeader
            articleTitle={article.title}
            bannerUrl={bannerUrl}
            themes={themes}
            completedKeys={completedThemeKeys}
            theme={theme}
            tab={tab}
            allThemesHref={allThemesHref}
            hrefFor={themeHref}
          />
          {/* Keyed by theme so each study opens with its own Quick Check closed. */}
          <div key={theme.key} className={styles.panel}>
            {tab === 'overview' ? <ThemeOverviewTab theme={theme} links={links} /> : null}
            {tab === 'tracker' ? <ThemeTrackerTab theme={theme} links={links} /> : null}
            {tab === 'evidence' ? <ThemeEvidenceTab theme={theme} links={links} /> : null}
            {tab === 'exam' ? (
              <ThemeExamTab
                theme={theme}
                links={links}
                quiz={quiz}
                progress={{ done: completedThemeKeys.length, total: themes.length }}
                next={nextTheme ? { title: nextTheme.title, href: themeHref(nextTheme.key) } : null}
                doneHref={allThemesHref}
                onSubmit={submitQuiz}
              />
            ) : null}
          </div>
        </>
      ) : error ? (
        <p className={styles.status} role="alert">
          {error}
        </p>
      ) : (
        <AppLoadingScreen variant="section" />
      )}
    </div>
  );
}
