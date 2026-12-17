import { useState } from 'react';
import { IoChatbubbleEllipsesOutline, IoCheckmarkCircle, IoLinkOutline } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import type { Quotation } from '../../types';
import { ArtImage } from '../ArtImage';
import shared from '../study/shared.module.css';
import { StudyIcon } from '../study/StudyIcon';
import styles from './Quotations.module.css';

type Props = {
  quotations: Quotation[];
  quoteKey: string | null;
  hrefFor: (quoteKey: string) => string;
};

/** Quote Power: one quotation read through several lenses, each with how to use it in an exam. */
export function QuotePower({ quotations, quoteKey, hrefFor }: Props) {
  const powerful = quotations.filter((q) => q.lenses.length > 0);
  const quote = powerful.find((q) => q.key === quoteKey) ?? powerful[0];
  const [lensKey, setLensKey] = useState<string | null>(null);

  if (!quote) return <p className={shared.empty}>Quote Power readings are on their way.</p>;
  const lens = quote.lenses.find((l) => l.key === lensKey) ?? quote.lenses[0];

  return (
    <div className={styles.powerLayout}>
      <nav className={cx(shared.card, styles.chooser)} aria-label="Choose a quote">
        <h2 className={styles.chooserTitle}>Choose a Quote</h2>
        <ul className={styles.chooserList}>
          {powerful.map((q) => {
            const active = q.key === quote.key;
            return (
              <li key={q.key}>
                <Link
                  to={hrefFor(q.key)}
                  className={cx(styles.chooserItem, active && styles.chooserItemOn)}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setLensKey(null)}
                >
                  “{q.text}”
                  {active ? <IoCheckmarkCircle aria-hidden /> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <section className={styles.powerMain} aria-labelledby="power-quote">
        <div className={styles.powerBanner}>
          {quote.imageUrl ? <ArtImage src={quote.imageUrl} className={styles.powerArt} /> : null}
          <div className={styles.powerScrim} aria-hidden />
          <div className={styles.scroll}>
            <h2 id="power-quote" className={styles.scrollQuote}>
              “{quote.text}”
            </h2>
            <p className={styles.scrollMeta}>
              {quote.ref} <span aria-hidden>|</span> {quote.speaker}
            </p>
          </div>
        </div>

        <div className={styles.lenses} role="tablist" aria-label="Ways to read this quote">
          {quote.lenses.map((l) => {
            const active = l.key === lens.key;
            return (
              <button
                key={l.key}
                type="button"
                role="tab"
                aria-selected={active}
                className={cx(styles.lens, active && styles.lensOn)}
                onClick={() => setLensKey(l.key)}
              >
                <StudyIcon icon={l.icon} className={styles.lensIcon} />
                {l.label}
              </button>
            );
          })}
        </div>

        <div className={cx(shared.card, styles.lensPanel)} role="tabpanel" aria-label={lens.label}>
          <div>
            <h3 className={styles.lensTitle}>
              <StudyIcon icon={lens.icon} />
              {lens.label}
            </h3>
            <p className={shared.body}>{lens.explanation}</p>
          </div>
          <div className={styles.examUse}>
            <h3 className={styles.lensTitle}>
              <IoChatbubbleEllipsesOutline aria-hidden />
              How to Use It in an Exam
            </h3>
            <p className={styles.examQuote}>“{lens.examUse}”</p>
          </div>
        </div>

        {quote.connections.length > 0 ? (
          <div className={styles.connections}>
            <h3 className={styles.connectionsTitle}>
              <IoLinkOutline aria-hidden />
              More Connections for This Quote
            </h3>
            <ul className={styles.tagList}>
              {quote.connections.map((c) => (
                <li key={c} className={styles.connection}>
                  <IoCheckmarkCircle aria-hidden />
                  {c}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
