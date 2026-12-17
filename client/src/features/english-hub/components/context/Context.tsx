import { useCallback, type ReactNode } from 'react';
import { IoCompassOutline, IoGameControllerOutline, IoLinkOutline, IoSchoolOutline } from 'react-icons/io5';
import { useSearchParams } from 'react-router-dom';
import { AppLoadingScreen } from '../../../../components/AppLoadingScreen';
import { getContext } from '../../api';
import { useStudyData, useStudyQuiz } from '../../hooks/useStudyData';
import type { EnglishHubArticle, EnglishHubSection } from '../../types';
import { ComingSoonPanel } from '../ComingSoonPanel';
import { QuickCheck } from '../quiz/QuickCheck';
import { PageHeader, type PageTab } from '../study/PageHeader';
import shared from '../study/shared.module.css';
import page from '../study/StudyPage.module.css';
import { ContextExam } from './ContextExam';
import { ContextExplore } from './ContextExplore';
import { ContextHistory } from './ContextHistory';
import { useTextWords } from '../../content/wording';

type Props = {
  article: EnglishHubArticle;
  section: EnglishHubSection;
};

export type ContextTab = 'explore' | 'history' | 'exam' | 'quiz';

const TABS: { key: ContextTab; label: string; icon: ReactNode }[] = [
  { key: 'explore', label: 'Explore the Context', icon: <IoCompassOutline aria-hidden /> },
  { key: 'history', label: 'History Meets Macbeth', icon: <IoLinkOutline aria-hidden /> },
  { key: 'exam', label: 'Context in Your Exam', icon: <IoSchoolOutline aria-hidden /> },
  { key: 'quiz', label: 'Quick Check', icon: <IoGameControllerOutline aria-hidden /> },
];

const HERO: Record<ContextTab, { title: string; accent: string }> = {
  explore: { title: 'Explore the', accent: 'Context' },
  history: { title: 'History Meets', accent: '' },
  exam: { title: 'Context in Your', accent: 'Exam' },
  quiz: { title: 'Quick', accent: 'Check' },
};

function isTab(value: string | null): value is ContextTab {
  return TABS.some((t) => t.key === value);
}

/** `/context?tab=history&topic=king-james` (#926). Tabs and topics live in the URL so they can be shared. */
export function Context({ article, section }: Props) {
  const words = useTextWords();
  const [params] = useSearchParams();
  const asked = params.get('tab');
  const tab: ContextTab = isTab(asked) ? asked : 'explore';
  const { data, status, error } = useStudyData(() => getContext(article.slug), article.slug);
  const study = data?.context ?? null;
  const { quiz, submit } = useStudyQuiz(article.slug, study?.quizKey ?? null);

  const base = `/english-hub/${article.slug}/context`;
  const href = useCallback(
    (nextTab: ContextTab, topic?: string) => {
      const q = new URLSearchParams();
      if (nextTab !== 'explore') q.set('tab', nextTab);
      if (topic) q.set('topic', topic);
      const query = q.toString();
      return query ? `${base}?${query}` : base;
    },
    [base],
  );
  const overviewHref = `/english-hub/${article.slug}/overview`;

  if (status === 'loading') return <AppLoadingScreen variant="section" />;
  if (status === 'missing' || (status === 'ready' && !study?.topics.length)) {
    return <ComingSoonPanel title={section.navLabel || 'Context'} overviewHref={overviewHref} />;
  }
  if (status === 'error' || !study) {
    return (
      <p className={page.status} role="alert">
        {error || 'Could not load the context.'}
      </p>
    );
  }

  // Named for this text, not Macbeth (#1134).
  const tabs: PageTab[] = TABS.map((t) => ({
    ...t,
    label: t.key === 'history' ? `History Meets ${article.title}` : t.label,
    href: href(t.key),
  }));
  const hero = HERO[tab];
  const topicKey = study.topics.some((t) => t.key === params.get('topic')) ? params.get('topic')! : study.topics[0].key;

  return (
    <div className={page.root}>
      <PageHeader
        eyebrow={`${article.title} | Context`}
        title={tab === 'history' ? `${hero.title} ${article.title}` : hero.title}
        accent={hero.accent}
        lead={
          tab === 'history'
            ? `See how real events and beliefs from ${words.authorName}’s world connect to the ${words.work}.`
            : tab === 'exam'
              ? 'Learn how to use historical context to strengthen your analysis and reach higher marks.'
              : tab === 'quiz'
                ? `Test your understanding of ${article.title}’s context.`
                : study.intro
        }
        bannerUrl={section.bannerImageUrl || article.imageUrl}
        tabs={tabs}
        activeTab={tab}
        tabsLabel="Context"
      />

      {tab === 'explore' ? <ContextExplore topics={study.topics} topicHref={(key) => href('history', key)} /> : null}
      {tab === 'history' ? (
        <ContextHistory
          articleTitle={article.title}
          topics={study.topics}
          topicKey={topicKey}
          topicHref={(key) => href('history', key)}
        />
      ) : null}
      {tab === 'exam' ? (
        <ContextExam exam={study.exam} quizHref={href('quiz')} essaysHref={`/english-hub/${article.slug}/essay-plans`} />
      ) : null}
      {tab === 'quiz' ? (
        quiz ? (
          <QuickCheck
            key={quiz.key}
            quiz={quiz}
            subject={`${article.title} Context`}
            completeTitle="Context Checked!"
            progressNote="Context Added to Progress"
            imageUrl={study.topics[0]?.imageUrl ?? ''}
            next={{ text: 'Next: Key Quotations', cta: 'Go to Key Quotations', href: `/english-hub/${article.slug}/quotations` }}
            doneHref={base}
            onSubmit={submit}
          />
        ) : (
          <p className={shared.empty}>The quick check for this page is on its way.</p>
        )
      ) : null}
    </div>
  );
}
