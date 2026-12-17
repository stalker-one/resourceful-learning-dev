import { IoArrowForward, IoBookOutline, IoBulbOutline, IoLocateOutline } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import type { Character } from '../../types';
import { ArtImage } from '../ArtImage';
import shared from '../study/shared.module.css';
import styles from './QuotesTab.module.css';

type Props = {
  character: Character;
  fullTextHref: (sceneKey: string, mode?: 'analyse') => string;
  /** Exam Practice tab, where the Quick Check lives; `null` when there is no quiz. */
  practiseHref: string | null;
};

export function QuotesTab({ character, fullTextHref, practiseHref }: Props) {
  const { quotes, name } = character;
  if (quotes.length === 0) return <p className={shared.empty}>{name}’s key quotations arrive with the AI import.</p>;

  return (
    <div className={styles.stack}>
      <section className={shared.card} aria-labelledby="quotes-heading">
        <h2 id="quotes-heading" className={shared.title}>
          <span className={styles.glyph} aria-hidden>
            “
          </span>
          {quotes.length} Key Quotations
        </h2>
        <p className={shared.lead}>The lines to learn about {name}, where they come from and what they show.</p>

        <ol className={styles.cards}>
          {quotes.map((quote, i) => (
            <li key={quote.text} className={styles.card}>
              <div className={styles.art}>
                <ArtImage src={quote.imageUrl} />
                <span className={styles.number} aria-hidden>
                  {i + 1}
                </span>
              </div>
              <blockquote className={`${shared.quote} ${styles.quote}`}>“{quote.text}”</blockquote>
              <dl className={styles.facts}>
                <div className={styles.fact}>
                  <dt>
                    <IoBookOutline aria-hidden />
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
                    Reveals:
                  </dt>
                  <dd>{quote.reveals}</dd>
                </div>
              </dl>
              <ul className={styles.tags} aria-label="Themes">
                {quote.tags.map((tag) => (
                  <li key={tag} className={styles.tag}>
                    {tag}
                  </li>
                ))}
              </ul>
              <Link className={`${shared.button} ${styles.explore}`} to={fullTextHref(quote.sceneKey, 'analyse')}>
                Explore Analysis
                <IoArrowForward aria-hidden />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      {practiseHref ? (
        <section className={`${shared.card} ${styles.practise}`} aria-label="Practise">
          <IoLocateOutline aria-hidden className={styles.practiseIcon} />
          <p className={styles.practiseText}>
            <strong>Know them by heart?</strong> Test yourself in the {name} Quick Check.
          </p>
          <Link className={shared.primary} to={practiseHref}>
            Go to Exam Practice
            <IoArrowForward aria-hidden />
          </Link>
        </section>
      ) : null}
    </div>
  );
}
