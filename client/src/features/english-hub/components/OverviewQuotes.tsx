import { useState } from 'react';
import { IoBookmarkOutline, IoCheckmark, IoEyeOffOutline, IoEyeOutline } from 'react-icons/io5';
import { resolveAssetUrl } from '../../../utils/api';
import type { OverviewQuote } from '../overviewContent';
import { quoteCitation } from '../overviewContent';
import styles from './OverviewQuotes.module.css';

type Props = {
  title: string;
  quotes: OverviewQuote[];
};

export function OverviewQuotes({ title, quotes }: Props) {
  const [open, setOpen] = useState(0);
  const [hidden, setHidden] = useState<Record<number, boolean>>({});
  const [saved, setSaved] = useState<Record<number, boolean>>({});

  const save = async (index: number, quote: OverviewQuote) => {
    const line = `“${quote.text}” — ${quoteCitation(quote)}`;
    try {
      await navigator.clipboard?.writeText(line);
    } catch {
      /* clipboard can be blocked in older browsers; the button still confirms */
    }
    setSaved((current) => ({ ...current, [index]: true }));
    window.setTimeout(() => {
      setSaved((current) => ({ ...current, [index]: false }));
    }, 1600);
  };

  return (
    <section className={styles.wrap} aria-labelledby="overview-quotes">
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>GCSE English Literature</p>
          <h2 id="overview-quotes" className={styles.title}>
            Top {quotes.length} quotes you must know for AO2
          </h2>
          <p className={styles.lead}>
            Five exam-essential quotations for {title}. Memorise the wording exactly — precise
            quotation is the foundation of grade 7+ analysis.
          </p>
        </div>
        <aside className={styles.note} aria-hidden>
          <p>Words reveal what actions try to hide.</p>
        </aside>
      </header>

      <ol className={styles.list}>
        {quotes.map((quote, index) => {
          const expanded = open === index;
          const masked = Boolean(hidden[index]);
          return (
            <li key={quote.text} className={expanded ? styles.itemOpen : styles.item}>
              <div className={styles.itemHead}>
                <button
                  type="button"
                  className={styles.itemToggle}
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? -1 : index)}
                >
                  <span className={styles.num}>{String(index + 1).padStart(2, '0')}</span>
                  <span className={styles.itemCopy}>
                    <span className={styles.theme}>{quote.theme || 'Key quotation'}</span>
                    <span className={styles.line}>{masked ? 'Quote hidden — test yourself first.' : `“${quote.text}”`}</span>
                    <span className={styles.cite}>{quoteCitation(quote)}</span>
                  </span>
                </button>
                <div className={styles.actions}>
                  <button type="button" className={styles.ghost} onClick={() => void save(index, quote)}>
                    {saved[index] ? <IoCheckmark aria-hidden /> : <IoBookmarkOutline aria-hidden />}
                    {saved[index] ? 'Saved' : 'Save quote'}
                  </button>
                  <button
                    type="button"
                    className={styles.ghost}
                    onClick={() => setHidden((current) => ({ ...current, [index]: !current[index] }))}
                  >
                    {masked ? <IoEyeOutline aria-hidden /> : <IoEyeOffOutline aria-hidden />}
                    {masked ? 'Reveal quote' : 'Test my memory'}
                  </button>
                </div>
              </div>

              {expanded && (
                <div className={styles.study}>
                  {quote.image ? (
                    <img className={styles.art} src={resolveAssetUrl(quote.image)} alt="" />
                  ) : (
                    <div className={styles.art} aria-hidden />
                  )}
                  <div className={styles.panels}>
                    {quote.meaning ? (
                      <article className={styles.panel}>
                        <h3>Quick meaning</h3>
                        <p>{quote.meaning}</p>
                      </article>
                    ) : null}
                    {quote.analysis ? (
                      <article className={styles.panel}>
                        <h3>AO2 analysis</h3>
                        <p>{quote.analysis}</p>
                      </article>
                    ) : null}
                    {quote.why ? (
                      <article className={styles.panel}>
                        <h3>Why it matters</h3>
                        <p>{quote.why}</p>
                      </article>
                    ) : null}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
