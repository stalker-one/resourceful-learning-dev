import { useCallback, useState, type ReactNode } from 'react';
import { IoBookmarkOutline, IoFlashOutline, IoLocateOutline } from 'react-icons/io5';
import { useSearchParams } from 'react-router-dom';
import { AppLoadingScreen } from '../../../../components/AppLoadingScreen';
import { getQuotations, setQuotationProgress } from '../../api';
import { useStudyData } from '../../hooks/useStudyData';
import type { EnglishHubArticle, EnglishHubSection, QuotationProgress } from '../../types';
import { ComingSoonPanel } from '../ComingSoonPanel';
import { PageHeader, type PageTab } from '../study/PageHeader';
import page from '../study/StudyPage.module.css';
import { QuotePower } from './QuotePower';
import { QuotePractise } from './QuotePractise';
import { QuotesExplore } from './QuotesExplore';
import { QuotesSaved } from './QuotesSaved';

type Props = {
  article: EnglishHubArticle;
  section: EnglishHubSection;
};

export type QuotesTab = 'explore' | 'power' | 'practise' | 'saved';

const TABS: { key: QuotesTab; label: string; icon: ReactNode }[] = [
  { key: 'explore', label: 'Explore Quotes', icon: <span aria-hidden className="font-serif text-lg leading-none">“</span> },
  { key: 'power', label: 'Quote Power', icon: <IoFlashOutline aria-hidden /> },
  { key: 'practise', label: 'Practise Quotes', icon: <IoLocateOutline aria-hidden /> },
  { key: 'saved', label: 'My Saved Quotes', icon: <IoBookmarkOutline aria-hidden /> },
];

const HERO: Record<QuotesTab, { title: string; accent: string; lead: string }> = {
  explore: {
    title: 'Key',
    accent: 'Quotations',
    lead: 'Learn the most important quotations, understand them clearly and use them confidently in your exam.',
  },
  power: {
    title: 'Quote',
    accent: 'Power',
    lead: 'One quotation. Multiple meanings. See how a single quote can answer different exam questions.',
  },
  practise: {
    title: 'Practise',
    accent: 'Quotes',
    lead: 'Active revision to help you remember, understand and use key quotations in your exam.',
  },
  saved: {
    title: 'My Saved',
    accent: 'Quotes',
    lead: 'Your personal quote collection. Revise, practise and keep track of the quotations you have chosen to learn.',
  },
};

function isTab(value: string | null): value is QuotesTab {
  return TABS.some((t) => t.key === value);
}

/** `/quotations?tab=power&quote=fair-is-foul` (#926). */
export function Quotations({ article, section }: Props) {
  const [params] = useSearchParams();
  const asked = params.get('tab');
  const tab: QuotesTab = isTab(asked) ? asked : 'explore';
  const { data, setData, status, error } = useStudyData(() => getQuotations(article.slug), article.slug);
  const [saveError, setSaveError] = useState<string | null>(null);

  const base = `/english-hub/${article.slug}/quotations`;
  const href = useCallback(
    (nextTab: QuotesTab, extra?: Record<string, string>) => {
      const q = new URLSearchParams(extra);
      if (nextTab !== 'explore') q.set('tab', nextTab);
      const query = q.toString();
      return query ? `${base}?${query}` : base;
    },
    [base],
  );

  /** Saved / learned flips show at once and roll back if the server refuses. */
  const change = useCallback(
    (quoteKey: string, next: { saved?: boolean; learned?: boolean }) => {
      if (!data) return;
      const before = data.progress;
      const toggle = (list: string[], on: boolean | undefined) =>
        on === undefined ? list : on ? [...new Set([...list, quoteKey])] : list.filter((k) => k !== quoteKey);
      const optimistic: QuotationProgress = {
        savedKeys: toggle(before.savedKeys, next.saved),
        learnedKeys: toggle(before.learnedKeys, next.learned),
      };
      setSaveError(null);
      setData({ ...data, progress: optimistic });
      setQuotationProgress(article.slug, quoteKey, next)
        .then((progress) => setData((current) => (current ? { ...current, progress } : current)))
        .catch(() => {
          setData((current) => (current ? { ...current, progress: before } : current));
          setSaveError('That change could not be saved. Try again.');
        });
    },
    [article.slug, data, setData],
  );

  if (status === 'loading') return <AppLoadingScreen variant="section" />;
  if (status === 'missing' || (status === 'ready' && !data?.quotations.length)) {
    return <ComingSoonPanel title={section.navLabel || 'Key quotations'} overviewHref={`/english-hub/${article.slug}/overview`} />;
  }
  if (status === 'error' || !data) {
    return (
      <p className={page.status} role="alert">
        {error || 'Could not load the quotations.'}
      </p>
    );
  }

  const tabs: PageTab[] = TABS.map((t) => ({ ...t, href: href(t.key) }));
  const hero = HERO[tab];

  return (
    <div className={page.root}>
      <PageHeader
        eyebrow={`${article.title} | Key Quotations`}
        title={hero.title}
        accent={hero.accent}
        lead={hero.lead}
        bannerUrl={section.bannerImageUrl || article.imageUrl}
        tabs={tabs}
        activeTab={tab}
        tabsLabel="Key quotations"
      />
      {saveError ? (
        <p className={page.status} role="alert">
          {saveError}
        </p>
      ) : null}

      {tab === 'explore' ? (
        <QuotesExplore
          data={data}
          onChange={change}
          powerHref={(key) => href('power', { quote: key })}
          practiseHref={href('practise')}
        />
      ) : null}
      {tab === 'power' ? (
        <QuotePower quotations={data.quotations} quoteKey={params.get('quote')} hrefFor={(key) => href('power', { quote: key })} />
      ) : null}
      {tab === 'practise' ? (
        <QuotePractise
          slug={article.slug}
          practice={data.practice}
          practiceKey={params.get('set')}
          hrefFor={(key) => href('practise', { set: key })}
          doneHref={href('saved')}
        />
      ) : null}
      {tab === 'saved' ? (
        <QuotesSaved
          data={data}
          onChange={change}
          exploreHref={href('explore')}
          practiseHref={href('practise')}
          essaysHref={`/english-hub/${article.slug}/essay-plans`}
        />
      ) : null}
    </div>
  );
}
