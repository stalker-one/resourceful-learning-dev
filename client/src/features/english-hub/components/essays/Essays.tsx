import { useCallback } from 'react';
import { IoCreateOutline } from 'react-icons/io5';
import { useSearchParams } from 'react-router-dom';
import { AppLoadingScreen } from '../../../../components/AppLoadingScreen';
import { getEssay, getEssays } from '../../api';
import { useStudyData } from '../../hooks/useStudyData';
import type { EnglishHubArticle, EnglishHubSection } from '../../types';
import { ComingSoonPanel } from '../ComingSoonPanel';
import { PageHeader } from '../study/PageHeader';
import page from '../study/StudyPage.module.css';
import { EssaysIndex } from './EssaysIndex';
import { EssayStudy } from './EssayStudy';
import { ESSAY_STEPS, isEssayStep, type EssayStep } from './steps';

type Props = {
  article: EnglishHubArticle;
  section: EnglishHubSection;
};

/** `/essay-plans` lists the questions; `?essay=ambition&step=paragraph` opens the guided plan (#926). */
export function Essays({ article, section }: Props) {
  const [params] = useSearchParams();
  const list = useStudyData(() => getEssays(article.slug), article.slug);
  const essays = list.data?.essays ?? [];
  const askedEssay = params.get('essay');
  const essayKey = essays.some((e) => e.key === askedEssay) ? askedEssay : null;
  const item = useStudyData(essayKey ? () => getEssay(article.slug, essayKey) : null, `${article.slug}/${essayKey ?? ''}`);
  const askedStep = params.get('step');
  const step: EssayStep = isEssayStep(askedStep) ? askedStep : 'understand';

  const base = `/english-hub/${article.slug}/essay-plans`;
  const essayHref = useCallback(
    (key: string, nextStep?: EssayStep) => {
      const q = new URLSearchParams({ essay: key });
      if (nextStep && nextStep !== 'understand') q.set('step', nextStep);
      return `${base}?${q.toString()}`;
    },
    [base],
  );
  const bannerUrl = section.bannerImageUrl || article.imageUrl;

  if (list.status === 'loading') return <AppLoadingScreen variant="section" />;
  if (list.status === 'missing' || (list.status === 'ready' && essays.length === 0)) {
    return <ComingSoonPanel title={section.navLabel || 'Essay plans'} overviewHref={`/english-hub/${article.slug}/overview`} />;
  }
  if (list.status === 'error' || !list.data) {
    return (
      <p className={page.status} role="alert">
        {list.error || 'Could not load the essay plans.'}
      </p>
    );
  }

  if (!essayKey) {
    return (
      <div className={page.root}>
        <PageHeader
          eyebrow={`${article.title} | GCSE English Literature`}
          title="Essay"
          accent="Studio"
          lead="Understand the question. Build your argument. Plan and write with confidence."
          bannerUrl={bannerUrl}
          icon={<IoCreateOutline />}
        />
        <EssaysIndex
          essays={essays}
          guidedKey={list.data.guidedKey}
          completedKeys={list.data.progress.completedKeys}
          essayHref={essayHref}
          articleTitle={article.title}
          imageUrl={bannerUrl}
          overviewHref={`/english-hub/${article.slug}/overview`}
        />
      </div>
    );
  }

  const essay = item.data?.essay ?? null;
  const stepInfo = ESSAY_STEPS.find((s) => s.key === step)!;

  return (
    <div className={page.root}>
      <PageHeader
        eyebrow={`${article.title} | Essay Studio | ${essay?.title ?? ''}`}
        title={stepInfo.heroTitle}
        accent={step === 'understand' ? `${essay?.title ?? ''}` : stepInfo.heroAccent}
        lead={stepInfo.heroLead}
        bannerUrl={essay?.imageUrl || bannerUrl}
        icon={<IoCreateOutline />}
      />
      {essay ? (
        <EssayStudy key={essay.key} slug={article.slug} essay={essay} step={step} essayHref={essayHref} backHref={base} />
      ) : item.status === 'error' || item.status === 'missing' ? (
        <p className={page.status} role="alert">
          {item.error || 'This essay plan is not available yet.'}
        </p>
      ) : (
        <AppLoadingScreen variant="section" />
      )}
    </div>
  );
}
