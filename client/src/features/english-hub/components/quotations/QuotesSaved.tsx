import { useState } from 'react';
import {
  IoBookmark,
  IoBookmarkOutline,
  IoCheckmarkCircle,
  IoCopyOutline,
  IoCreateOutline,
  IoLayersOutline,
  IoPlayOutline,
  IoRefresh,
  IoSearch,
  IoShuffle,
  IoStatsChart,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import type { QuotationsResponse } from '../../types';
import { ArtImage } from '../ArtImage';
import shared from '../study/shared.module.css';
import styles from './Quotations.module.css';

type Props = {
  data: QuotationsResponse;
  onChange: (quoteKey: string, next: { saved?: boolean; learned?: boolean }) => void;
  exploreHref: string;
  practiseHref: string;
  essaysHref: string;
};

type Filter = 'all' | 'revise' | 'learned';

/** My Saved Quotes: the learner's own collection, split into to-revise and learned. */
export function QuotesSaved({ data, onChange, exploreHref, practiseHref, essaysHref }: Props) {
  const { quotations, progress } = data;
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'saved' | 'play'>('saved');

  // Order of saving, newest first, is the order of `savedKeys` reversed.
  const saved = progress.savedKeys
    .map((key) => quotations.find((q) => q.key === key))
    .filter((q): q is (typeof quotations)[number] => Boolean(q))
    .reverse();
  const learnedCount = saved.filter((q) => progress.learnedKeys.includes(q.key)).length;
  const counts: Record<Filter, number> = { all: saved.length, revise: saved.length - learnedCount, learned: learnedCount };

  const needle = query.trim().toLowerCase();
  const shown = saved
    .filter((q) => {
      const learned = progress.learnedKeys.includes(q.key);
      if (filter === 'revise' && learned) return false;
      if (filter === 'learned' && !learned) return false;
      return !needle || q.text.toLowerCase().includes(needle) || q.speaker.toLowerCase().includes(needle);
    })
    .sort((a, b) => (sort === 'play' ? a.act - b.act || a.scene - b.scene : 0));

  const tools = [
    { label: 'Flashcards', note: 'My Quotes', href: '/flashcards', icon: <IoCopyOutline aria-hidden /> },
    { label: 'Quick Quiz', note: 'Saved Quotes', href: practiseHref, icon: <IoShuffle aria-hidden /> },
    { label: 'Use in an Essay', note: 'Practice', href: essaysHref, icon: <IoCreateOutline aria-hidden /> },
    { label: 'Explore More', note: 'All Quotes', href: exploreHref, icon: <IoStatsChart aria-hidden /> },
  ];

  return (
    <>
      <section className={cx(shared.card, styles.collection)} aria-labelledby="saved-heading">
        <div className={styles.collectionHead}>
          <IoBookmark aria-hidden className={styles.collectionIcon} />
          <div>
            <h2 id="saved-heading" className={styles.collectionTitle}>
              My Quote Collection
            </h2>
            <p className={shared.lead}>The quotations you have saved to revise.</p>
          </div>
        </div>
        <dl className={styles.stats}>
          <div className={styles.stat}>
            <dt>Quotes Saved</dt>
            <dd>
              <IoLayersOutline aria-hidden />
              {saved.length}
            </dd>
          </div>
          <div className={cx(styles.stat, styles.statRevise)}>
            <dt>Need Revising</dt>
            <dd>
              <IoRefresh aria-hidden />
              {counts.revise}
            </dd>
          </div>
          <div className={cx(styles.stat, styles.statLearned)}>
            <dt>Learned</dt>
            <dd>
              <IoCheckmarkCircle aria-hidden />
              {learnedCount}
            </dd>
          </div>
        </dl>
        <Link to={practiseHref} className={cx(shared.primary, styles.reviseAll)}>
          <IoPlayOutline aria-hidden />
          Revise My Quotes
        </Link>
      </section>

      <section className={shared.card} aria-label="Saved quotations">
        <div className={styles.savedFilters}>
          <label className={styles.search}>
            <IoSearch aria-hidden />
            <span className={styles.srOnly}>Search my quotes</span>
            <input
              type="search"
              value={query}
              placeholder="Search my quotes…"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {(['all', 'revise', 'learned'] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              className={cx(styles.filterChip, filter === f && styles.filterChipOn)}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {f === 'all' ? 'All' : f === 'revise' ? 'To Revise' : 'Learned'} ({counts[f]})
            </button>
          ))}
          <label className={styles.filterSelect}>
            <span className={styles.srOnly}>Sort</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as 'saved' | 'play')}>
              <option value="saved">Sort: Last Saved</option>
              <option value="play">Sort: Order in Play</option>
            </select>
          </label>
        </div>

        {saved.length === 0 ? (
          <div className={shared.empty}>
            <p>You have not saved any quotations yet.</p>
            <Link to={exploreHref} className={shared.button}>
              <IoBookmarkOutline aria-hidden />
              Find quotes to save
            </Link>
          </div>
        ) : shown.length === 0 ? (
          <p className={shared.empty}>No saved quotations match.</p>
        ) : (
          <ul className={styles.savedList}>
            {shown.map((quote) => {
              const learned = progress.learnedKeys.includes(quote.key);
              return (
                <li key={quote.key} className={styles.savedRow}>
                  <ArtImage src={quote.imageUrl} className={styles.savedArt} />
                  <div className={styles.savedMain}>
                    <p className={styles.quoteWho}>
                      <strong>{quote.speaker}</strong> | {quote.ref}
                    </p>
                    <p className={cx(shared.quote, styles.savedQuote)}>“{quote.text}”</p>
                  </div>
                  <ul className={cx(styles.tagList, styles.savedTags)} aria-label="Themes">
                    {quote.usefulFor.slice(0, 2).map((t) => (
                      <li key={t} className={styles.tag}>
                        {t}
                      </li>
                    ))}
                  </ul>
                  <div className={styles.savedActions}>
                    <button
                      type="button"
                      className={cx(styles.status, learned ? styles.statusLearned : styles.statusRevise)}
                      onClick={() => onChange(quote.key, { learned: !learned })}
                      aria-label={learned ? `Mark “${quote.text}” to revise` : `Mark “${quote.text}” as learned`}
                    >
                      {learned ? <IoCheckmarkCircle aria-hidden /> : <IoRefresh aria-hidden />}
                      {learned ? 'Learned' : 'Revise'}
                    </button>
                    <button
                      type="button"
                      className={styles.unsave}
                      onClick={() => onChange(quote.key, { saved: false })}
                      aria-label={`Remove “${quote.text}” from my quotes`}
                    >
                      <IoBookmark aria-hidden />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={cx(shared.card, styles.tools)} aria-labelledby="revision-tools">
        <h2 id="revision-tools" className={shared.title}>
          Revision Tools
        </h2>
        <ul className={styles.toolList}>
          {tools.map((tool) => (
            <li key={tool.label}>
              <Link to={tool.href} className={styles.tool}>
                {tool.icon}
                <span>
                  <strong>{tool.label}</strong>
                  <span className={styles.practiceText}>{tool.note}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
