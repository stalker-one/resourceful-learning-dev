import { IoArrowForward, IoBookOutline, IoBulbOutline, IoLocateOutline, IoLocationOutline, IoStar } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import type { Act } from '../../types';
import { ArtImage } from '../ArtImage';
import styles from './ActQuotes.module.css';

type Props = {
  act: Act;
  fullTextHref: (sceneKey: string, mode?: 'analyse') => string;
  /** Scrolls to the Quick Check; hidden when the act has no quiz yet. */
  onPractise: (() => void) | null;
};

export function ActQuotes({ act, fullTextHref, onPractise }: Props) {
  const n = act.quotes.length;
  if (n === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="quotes-heading">
      <header className={styles.head}>
        <span className={styles.glyph} aria-hidden>
          “
        </span>
        <div>
          <h2 id="quotes-heading" className={styles.heading}>
            {n} {n === 1 ? 'Quote' : 'Quotes'} to Remember
          </h2>
          <p className={styles.lead}>Key quotations from {act.label} to learn, explain and use in essays.</p>
        </div>
      </header>

      <ol className={styles.cards}>
        {act.quotes.map((quote, i) => (
          <li key={quote.text} className={styles.card}>
            <div className={styles.picture}>
              <ArtImage src={quote.imageUrl} />
              <span className={styles.number} aria-hidden>
                {i + 1}
              </span>
            </div>
            <blockquote className={styles.quote}>“{quote.text}”</blockquote>
            <dl className={styles.facts}>
              <div className={styles.fact}>
                <dt>
                  <IoBookOutline aria-hidden />
                  Speaker:
                </dt>
                <dd>{quote.speaker}</dd>
              </div>
              <div className={styles.fact}>
                <dt>
                  <IoLocationOutline aria-hidden />
                  <span className={styles.srOnly}>Where:</span>
                </dt>
                <dd className={styles.where}>{quote.sceneLabel}</dd>
              </div>
              <div className={styles.fact}>
                <dt>
                  <IoBulbOutline aria-hidden />
                  Meaning:
                </dt>
                <dd>{quote.meaning}</dd>
              </div>
              <div className={styles.fact}>
                <dt>
                  <IoLocateOutline aria-hidden />
                  Useful for:
                </dt>
                <dd>{quote.usefulFor.join(', ')}</dd>
              </div>
            </dl>
            <Link className={styles.explore} to={fullTextHref(quote.sceneKey, 'analyse')}>
              Explore Analysis
              <IoArrowForward aria-hidden />
            </Link>
          </li>
        ))}
      </ol>

      <div className={styles.foot}>
        {onPractise ? (
          <button type="button" className={styles.practise} onClick={onPractise}>
            <span className={styles.practiseGlyph} aria-hidden>
              “
            </span>
            Practise These Quotes
          </button>
        ) : null}
        {act.quoteTip ? (
          <p className={styles.tip}>
            <span className={styles.tipBadge}>
              <IoStar aria-hidden />
              Quote Tip
            </span>
            <span className={styles.tipText}>{act.quoteTip}</span>
          </p>
        ) : null}
      </div>
    </section>
  );
}
