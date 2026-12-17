import { useEffect, useState } from 'react';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { Link, Navigate, useParams } from 'react-router-dom';
import { getSectionPage } from '../api';
import { ActByAct } from '../components/actByAct/ActByAct';
import { ArticleSidebar } from '../components/ArticleSidebar';
import { Characters } from '../components/characters/Characters';
import { Context } from '../components/context/Context';
import { Essays } from '../components/essays/Essays';
import { FullTextReader } from '../components/fullText/FullTextReader';
import { OverviewBoard } from '../components/OverviewBoard';
import { MusicVideo } from '../components/musicVideo/MusicVideo';
import { FinalQuiz } from '../components/quiz/FinalQuiz';
import { Quotations } from '../components/quotations/Quotations';
import { Themes } from '../components/themes/Themes';
import { isLiveSection } from '../liveSections';
import { resolveOverviewContent } from '../overviewContent';
import type { SectionPageResponse } from '../types';
import { cx } from '../../../ui/cx';
import styles from './ArticleSectionPage.module.css';
import { TextWordsContext, wordsFor } from '../content/wording';

const SIDEBAR_KEY = 'englishHubLearnerSidebarCollapsed';

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === '1';
  } catch {
    return false;
  }
}

export default function ArticleSectionPage() {
  const { slug = '', sectionKey = 'overview' } = useParams();
  const [data, setData] = useState<SectionPageResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed);

  function onSidebarCollapsedChange(next: boolean) {
    setSidebarCollapsed(next);
    try {
      window.localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0');
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setLoading(true);
    getSectionPage(slug, sectionKey)
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load this section');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, sectionKey]);

  if (!slug) return <Navigate to="/english-hub" replace />;

  if (!data && loading) {
    return (
      <div className={styles.page} aria-busy="true">
        <aside className={styles.sidebarPlaceholder} aria-hidden />
        <main className={styles.main}>
          <AppLoadingScreen variant="section" />
        </main>
      </div>
    );
  }

  if (!data && (error || !loading)) {
    return (
      <div className={styles.statusBox}>
        <p>{error || 'Section not found'}</p>
        <Link to="/english-hub">← Back to English Learning Hub</Link>
      </div>
    );
  }

  if (!data) return null;

  const { article, nav, section, blocks } = data;
  const ready = !loading && section.key === sectionKey;
  const isOverview = section.key === 'overview';
  const isFullText = section.key === 'full-text';

  return (
    <TextWordsContext.Provider value={wordsFor(article)}>
      <div
        className={cx(
          sidebarCollapsed ? styles.pageSidebarCollapsed : styles.page,
          // The reader carries its own phone drawer with the article pages, so the stacked sidebar goes.
          isFullText && styles.pageOwnPhoneNav,
        )}
      >
        <ArticleSidebar
          article={article}
          nav={nav}
          activeKey={sectionKey}
          collapsed={sidebarCollapsed}
          onCollapsedChange={onSidebarCollapsedChange}
        />
        <main className={styles.main}>
          {!ready && (
            <AppLoadingScreen variant="section" />
          )}
          {ready && isOverview && (
            <OverviewBoard
              article={article}
              section={section}
              blocks={blocks}
              content={resolveOverviewContent(article.slug, article)}
            />
          )}
          {ready && isFullText && <FullTextReader article={article} nav={nav} section={section} />}
          {ready && section.key === 'act-by-act' && <ActByAct article={article} section={section} />}
          {ready && section.key === 'characters' && <Characters article={article} section={section} />}
          {ready && section.key === 'themes' && <Themes article={article} section={section} />}
          {ready && section.key === 'context' && <Context article={article} section={section} />}
          {ready && section.key === 'quotations' && <Quotations article={article} section={section} />}
          {ready && section.key === 'essay-plans' && <Essays article={article} section={section} />}
          {ready && section.key === 'music-video' && <MusicVideo article={article} section={section} />}
          {ready && section.key === 'final-quiz' && <FinalQuiz article={article} section={section} />}
          {ready && !isLiveSection(section.key) && (
            <Navigate to={`/english-hub/${article.slug}/overview`} replace />
          )}
        </main>
      </div>
    </TextWordsContext.Provider>
  );
}
