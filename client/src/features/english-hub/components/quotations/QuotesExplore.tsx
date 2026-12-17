import { useMemo, useState } from 'react';
import {
  IoBookOutline,
  IoBookmark,
  IoBookmarkOutline,
  IoBulbOutline,
  IoCheckmarkCircle,
  IoChevronDown,
  IoChevronForward,
  IoFlash,
  IoLinkOutline,
  IoLocateOutline,
  IoPlayOutline,
  IoSearch,
  IoSparklesOutline,
  IoTrophy,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import type { Quotation, QuotationsResponse } from '../../types';
import { ArtImage } from '../ArtImage';
import shared from '../study/shared.module.css';
import { StudyIcon } from '../study/StudyIcon';
import styles from './Quotations.module.css';
import { useTextWords } from '../../content/wording';

type Props = {
  data: QuotationsResponse;
  onChange: (quoteKey: string, next: { saved?: boolean; learned?: boolean }) => void;
  powerHref: (quoteKey: string) => string;
  practiseHref: string;
};

function matches(quote: Quotation, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [quote.text, quote.speaker, quote.ref, ...quote.usefulFor].some((part) => part.toLowerCase().includes(q));
}

/** Explore Quotes: every quotation, searchable and filterable (Essential narrows it), one open at a time. */
export function QuotesExplore({ data, onChange, powerHref, practiseHref }: Props) {
  const words = useTextWords();
  const { quotations, filters, progress } = data;
  const [query, setQuery] = useState('');
  // Every quote shows at first; the Essential chip narrows the list to the must-learn set.
  const [essentialOnly, setEssentialOnly] = useState(false);
  const [character, setCharacter] = useState('');
  const [theme, setTheme] = useState('');
  const [act, setAct] = useState('');
  const [openKey, setOpenKey] = useState<string | null>(quotations[0]?.key ?? null);

  const essential = quotations.filter((q) => q.essential);
  const learned = essential.filter((q) => progress.learnedKeys.includes(q.key)).length;
  const acts = useMemo(() => [...new Set(quotations.map((q) => q.act))].sort((a, b) => a - b), [quotations]);

  const shown = quotations.filter(
    (q) =>
      (!essentialOnly || q.essential) &&
      (!character || q.characterKey === character) &&
      (!theme || q.themeKeys.includes(theme)) &&
      (!act || String(q.act) === act) &&
      matches(q, query),
  );
  const powerQuote = quotations.find((q) => q.lenses.length > 0);

  return (
    <div className={styles.split}>
      <section className={shared.card} aria-labelledby="quotes-start">
        <div className={styles.startHead}>
          <div>
            <h2 id="quotes-start" className={shared.title}>
              <IoTrophy aria-hidden className={styles.gold} />
              {essentialOnly ? `Start With These ${essential.length} Quotes` : `All ${quotations.length} Quotes`}
            </h2>
            <p className={shared.lead}>
              Carefully selected quotations that cover the key characters, themes and ideas.
            </p>
          </div>
          <div className={styles.learned}>
            <span>
              {learned} / {essential.length} Learned
            </span>
            <progress
              className={styles.bar}
              max={essential.length || 1}
              value={learned}
              aria-label={`${learned} of ${essential.length} quotations learned`}
            />
          </div>
        </div>

        <div className={styles.filters}>
          <label className={styles.search}>
            <IoSearch aria-hidden />
            <span className={styles.srOnly}>Search quotations</span>
            <input
              type="search"
              value={query}
              placeholder="Search quotations, characters or themes…"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button
            type="button"
            className={cx(styles.filterChip, essentialOnly && styles.filterChipOn)}
            aria-pressed={essentialOnly}
            onClick={() => setEssentialOnly((v) => !v)}
          >
            Essential {essential.length}
          </button>
          <FilterSelect label="By Character" value={character} onChange={setCharacter} options={filters.characters} />
          <FilterSelect label="By Theme" value={theme} onChange={setTheme} options={filters.themes} />
          <FilterSelect
            label={`By ${words.Unit}`}
            value={act}
            onChange={setAct}
            options={acts.map((a) => ({ key: String(a), label: `${words.Unit} ${a}` }))}
          />
        </div>

        {shown.length === 0 ? (
          <p className={shared.empty}>No quotations match those filters.</p>
        ) : (
          <ol className={styles.quoteList}>
            {shown.map((quote) => {
              const open = quote.key === openKey;
              const saved = progress.savedKeys.includes(quote.key);
              const isLearned = progress.learnedKeys.includes(quote.key);
              const number = quotations.indexOf(quote) + 1;
              return (
                <li key={quote.key} className={cx(styles.quoteItem, open && styles.quoteItemOpen)}>
                  <button
                    type="button"
                    className={styles.quoteRow}
                    aria-expanded={open}
                    onClick={() => setOpenKey(open ? null : quote.key)}
                  >
                    <span className={styles.quoteNumber}>{String(number).padStart(2, '0')}</span>
                    <span className={styles.quoteWho}>
                      <strong>{quote.speaker}</strong> | {quote.ref}
                    </span>
                    <span className={cx(shared.quote, styles.quoteLine)}>“{quote.text}”</span>
                    <span className={styles.quoteTags} aria-hidden>
                      {quote.usefulFor.slice(0, 2).map((t) => (
                        <span key={t} className={styles.tag}>
                          {t}
                        </span>
                      ))}
                    </span>
                    {isLearned ? <IoCheckmarkCircle aria-label="Learned" className={styles.learnedTick} /> : null}
                    <IoChevronDown aria-hidden className={styles.chev} />
                  </button>

                  {open ? (
                    <div className={styles.quoteDetail}>
                      <ArtImage src={quote.imageUrl} className={styles.quoteArt} />
                      <div className={styles.quoteMain}>
                        <p className={styles.bigQuote}>“{quote.text}”</p>
                        <div className={styles.explain}>
                          <div>
                            <h3 className={styles.explainTitle}>
                              <IoBookOutline aria-hidden />
                              In Simple English
                            </h3>
                            <p>{quote.simple}</p>
                          </div>
                          <div>
                            <h3 className={styles.explainTitle}>
                              <IoLocateOutline aria-hidden />
                              Why It’s Important
                            </h3>
                            <p>{quote.why}</p>
                          </div>
                          <div>
                            <h3 className={styles.explainTitle}>
                              <IoLinkOutline aria-hidden />
                              Useful For
                            </h3>
                            <ul className={styles.tagList}>
                              {quote.usefulFor.map((t) => (
                                <li key={t} className={styles.tag}>
                                  {t}
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                        <div className={styles.actions}>
                          {quote.lenses.length > 0 ? (
                            <Link to={powerHref(quote.key)} className={shared.primary}>
                              <IoSparklesOutline aria-hidden />
                              Explore Analysis
                            </Link>
                          ) : null}
                          <Link to={practiseHref} className={shared.button}>
                            <IoPlayOutline aria-hidden />
                            Practise Quote
                          </Link>
                          <button
                            type="button"
                            className={shared.button}
                            aria-pressed={saved}
                            onClick={() => onChange(quote.key, { saved: !saved })}
                          >
                            {saved ? <IoBookmark aria-hidden /> : <IoBookmarkOutline aria-hidden />}
                            {saved ? 'Saved' : 'Save'}
                          </button>
                          <button
                            type="button"
                            className={shared.button}
                            aria-pressed={isLearned}
                            onClick={() => onChange(quote.key, { learned: !isLearned })}
                          >
                            <IoCheckmarkCircle aria-hidden />
                            {isLearned ? 'Learned' : 'Mark as Learned'}
                          </button>
                          {quote.lenses.length > 0 ? (
                            <Link to={powerHref(quote.key)} className={styles.powerBadge}>
                              <IoFlash aria-hidden />
                              Quote Power: {quote.lenses.length} Connections
                              <IoChevronForward aria-hidden />
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <aside className={styles.aside}>
        {powerQuote ? (
          <section className={shared.card} aria-labelledby="quote-power-teaser">
            <h2 id="quote-power-teaser" className={shared.title}>
              <IoFlash aria-hidden className={styles.gold} />
              Quote Power
            </h2>
            <p className={shared.lead}>See how one quotation can link to multiple exam questions.</p>
            <p className={styles.teaserQuote}>“{powerQuote.text}”</p>
            <ul className={styles.lensLinks}>
              {powerQuote.lenses.map((lens) => (
                <li key={lens.key}>
                  <Link to={powerHref(powerQuote.key)} className={styles.lensLink}>
                    <StudyIcon icon={lens.icon} />
                    {lens.label}
                    <IoChevronForward aria-hidden className={styles.lensGo} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {data.tip ? (
          <section className={cx(shared.card, styles.tip)} aria-labelledby="quote-tip">
            <h2 id="quote-tip" className={shared.title}>
              <IoBulbOutline aria-hidden className={styles.gold} />
              Revision Tip
            </h2>
            <p className={shared.body}>{data.tip}</p>
          </section>
        ) : null}
      </aside>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { key: string; label: string }[];
}) {
  return (
    <label className={cx(styles.filterSelect, value && styles.filterChipOn)}>
      <span className={styles.srOnly}>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{label}</option>
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </select>
      <IoChevronDown aria-hidden />
    </label>
  );
}
