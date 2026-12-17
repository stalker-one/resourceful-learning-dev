import { useCallback, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppLoadingScreen } from '../../../../components/AppLoadingScreen';
import { useActByAct } from '../../hooks/useActByAct';
import { useElementWidth } from '../../hooks/useElementWidth';
import type { EnglishHubArticle, EnglishHubSection } from '../../types';
import { NotPublishedPanel } from '../NotPublishedPanel';
import { ActHeader } from './ActHeader';
import { ActIntro } from './ActIntro';
import { ActQuotes } from './ActQuotes';
import { QuickCheck } from '../quiz/QuickCheck';
import { StoryUnfolds } from './StoryUnfolds';
import styles from './ActByAct.module.css';
import { unitOf, useTextWords } from '../../content/wording';

/** Width (px) from which a scene's detail sits beside the scene list (else it opens under it). */
const DETAIL_BESIDE_MIN = 832; // 52rem

type Props = {
  article: EnglishHubArticle;
  section: EnglishHubSection;
};

export function ActByAct({ article, section }: Props) {
  const words = useTextWords();
  const [params] = useSearchParams();
  const { status, error, acts, actKey, act, quiz, completedActKeys, submitQuiz } = useActByAct(
    article.slug,
    params.get('act'),
  );

  const { ref: rootRef, width } = useElementWidth<HTMLDivElement>();
  const storyRef = useRef<HTMLElement>(null);
  const quizRef = useRef<HTMLElement>(null);

  // Chosen scene and the scenes already opened, per act; a new act starts on its first scene.
  const [picked, setPicked] = useState<{ actKey: string | null; index: number; visited: number[] }>({
    actKey: null,
    index: 0,
    visited: [0],
  });
  const current = picked.actKey === actKey ? picked : { actKey, index: 0, visited: [0] };

  const selectScene = useCallback(
    (index: number) =>
      setPicked((prev) => {
        const base = prev.actKey === actKey ? prev : { actKey, index: 0, visited: [0] };
        return { actKey, index, visited: base.visited.includes(index) ? base.visited : [...base.visited, index] };
      }),
    [actKey],
  );

  const actHref = useCallback(
    (key: string) => `/english-hub/${article.slug}/act-by-act?act=${encodeURIComponent(key)}`,
    [article.slug],
  );
  const fullTextHref = useCallback(
    (sceneKey: string, mode?: 'analyse') =>
      `/english-hub/${article.slug}/full-text?scene=${encodeURIComponent(sceneKey)}${mode ? `&mode=${mode}` : ''}`,
    [article.slug],
  );

  function scrollTo(ref: React.RefObject<HTMLElement | null>) {
    ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    ref.current?.focus({ preventScroll: true });
  }

  if (status === 'loading') return <AppLoadingScreen variant="section" />;
  if (status === 'missing') {
    return (
      <NotPublishedPanel
        title={section.navLabel || 'Act by act'}
        articleTitle={article.title}
        overviewHref={`/english-hub/${article.slug}/overview`}
      />
    );
  }
  if (status === 'error') {
    return (
      <p className={styles.status} role="alert">
        {error || `Could not load the ${words.units}.`}
      </p>
    );
  }

  const position = acts.findIndex((a) => a.key === actKey);
  const nextAct = position >= 0 ? acts[position + 1] : undefined;

  return (
    <div ref={rootRef} className={styles.root}>
      <ActHeader
        article={article}
        section={section}
        acts={acts}
        activeKey={actKey}
        completedActKeys={completedActKeys}
        hrefFor={actHref}
      />

      {act ? (
        <>
          <ActIntro act={act} total={acts.length} onExplore={act.scenes.length > 0 ? () => scrollTo(storyRef) : null} />

          {act.scenes.length > 0 ? (
            <StoryUnfolds
              ref={storyRef}
              act={act}
              selectedIndex={Math.min(current.index, act.scenes.length - 1)}
              visited={new Set(current.visited)}
              onSelect={selectScene}
              detailBeside={width >= DETAIL_BESIDE_MIN}
              fullTextHref={fullTextHref}
            />
          ) : null}

          <ActQuotes act={act} fullTextHref={fullTextHref} onPractise={quiz ? () => scrollTo(quizRef) : null} />

          {quiz ? (
            <QuickCheck
              key={quiz.key}
              ref={quizRef}
              quiz={quiz}
              subject={act.label}
              completeTitle={`${act.label} Complete!`}
              progressNote={`${unitOf(act.label, words.Unit)} Added to Progress`}
              imageUrl={act.imageUrl}
              next={
                nextAct
                  ? { text: `Continue the story in ${nextAct.label}.`, cta: `Continue to ${nextAct.label}`, href: actHref(nextAct.key) }
                  : null
              }
              doneHref={`/english-hub/${article.slug}/overview`}
              onSubmit={submitQuiz}
            />
          ) : null}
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
