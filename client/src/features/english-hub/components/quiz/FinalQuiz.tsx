import { useCallback } from 'react';
import { IoTrophyOutline } from 'react-icons/io5';
import { AppLoadingScreen } from '../../../../components/AppLoadingScreen';
import { getQuiz, submitQuizAttempt } from '../../api';
import { useStudyData } from '../../hooks/useStudyData';
import type { EnglishHubArticle, EnglishHubSection } from '../../types';
import { NotPublishedPanel } from '../NotPublishedPanel';
import { PageHeader } from '../study/PageHeader';
import page from '../study/StudyPage.module.css';
import { QuickCheck } from './QuickCheck';

type Props = {
  article: EnglishHubArticle;
  section: EnglishHubSection;
};

/** `/final-quiz`, the Final Challenge: the published final quiz on the whole text, one question at a time (#997). */
export function FinalQuiz({ article, section }: Props) {
  const { data, status, error } = useStudyData(() => getQuiz(article.slug, 'final'), article.slug);
  const quiz = data?.quiz ?? null;
  const overviewHref = `/english-hub/${article.slug}/overview`;
  const bannerUrl = section.bannerImageUrl || article.imageUrl;

  const submit = useCallback(
    (answers: { questionId: string; optionId: string }[]) => submitQuizAttempt(article.slug, 'final', answers),
    [article.slug],
  );

  if (status === 'loading') return <AppLoadingScreen variant="section" />;
  if (status === 'missing' || (status === 'ready' && (!quiz || quiz.questions.length === 0))) {
    return (
      <NotPublishedPanel title={section.navLabel || 'Final Challenge'} articleTitle={article.title} overviewHref={overviewHref} />
    );
  }
  if (status === 'error' || !quiz) {
    return (
      <p className={page.status} role="alert">
        {error || 'Could not load the Final Challenge.'}
      </p>
    );
  }

  return (
    <div className={page.root}>
      <PageHeader
        eyebrow={`${article.title} | Exam Preparation`}
        title="Final"
        accent="Challenge"
        lead={
          section.pageDescription ||
          `${quiz.questions.length} questions on the whole text. Answer each one to see why it is right, then see your score.`
        }
        bannerUrl={bannerUrl}
        icon={<IoTrophyOutline />}
      />
      <QuickCheck
        quiz={quiz}
        subject={article.title}
        heading={`Final Challenge: ${article.title}`}
        completeTitle="Final Challenge Complete!"
        progressNote="Challenge Added to Progress"
        imageUrl={bannerUrl}
        next={null}
        doneHref={overviewHref}
        onSubmit={submit}
      />
    </div>
  );
}
