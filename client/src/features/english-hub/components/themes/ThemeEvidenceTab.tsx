import {
  IoArrowForward,
  IoBookOutline,
  IoBulbOutline,
  IoChatbubbleEllipsesOutline,
  IoGlobeOutline,
  IoLayersOutline,
  IoLinkOutline,
  IoLocateOutline,
  IoPencilOutline,
  IoPeopleOutline,
  IoSearchOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { isLiveSection } from '../../liveSections';
import type { Theme } from '../../types';
import { ArtImage } from '../ArtImage';
import shared from '../study/shared.module.css';
import type { ThemeLinks } from './Themes';
import styles from './ThemeEvidenceTab.module.css';

const COUNT_WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

export function ThemeEvidenceTab({ theme, links }: { theme: Theme; links: ThemeLinks }) {
  const { evidence, title } = theme;
  const { quotes } = evidence;
  const lower = title.toLowerCase();
  const quotationsLive = isLiveSection('quotations');
  const hasConnections = evidence.characters.length > 0 || evidence.relatedThemes.length > 0 || Boolean(evidence.context);

  if (quotes.length === 0 && !hasConnections) {
    return <p className={shared.empty}>Key evidence for {title} arrives with the AI import.</p>;
  }

  return (
    <div className={styles.stack}>
      {quotes.length > 0 ? (
        <section className={shared.card} aria-labelledby="theme-quotes-heading">
          <div className={styles.head}>
            <h2 id="theme-quotes-heading" className={shared.title}>
              <IoChatbubbleEllipsesOutline aria-hidden />
              {COUNT_WORDS[quotes.length] ?? quotes.length} Essential Quotations
            </h2>
            <p className={styles.headLead}>
              Key quotations, meanings, methods and why they matter for the theme of {lower}.
            </p>
          </div>
          <ol className={styles.quotes}>
            {quotes.map((quote, i) => (
              <li key={quote.text} className={styles.quote}>
                <div className={styles.art}>
                  <ArtImage src={quote.imageUrl} />
                  <span className={styles.stage}>
                    <span className={styles.stageNumber}>{i + 1}</span>
                    {quote.stage}
                  </span>
                </div>
                <blockquote className={styles.text}>“{quote.text}”</blockquote>
                <p className={styles.ref}>
                  <IoBookOutline aria-hidden />
                  {quote.sceneLabel}
                  {quote.speaker ? (
                    <>
                      <span aria-hidden className={styles.dot}>
                        |
                      </span>
                      {quote.speaker}
                    </>
                  ) : null}
                </p>
                <dl className={styles.rows}>
                  <div className={styles.row}>
                    <dt>
                      <IoBulbOutline aria-hidden />
                      Meaning
                    </dt>
                    <dd>{quote.meaning}</dd>
                  </div>
                  <div className={styles.row}>
                    <dt>
                      <IoPencilOutline aria-hidden />
                      Method
                    </dt>
                    <dd>{quote.method}</dd>
                  </div>
                  <div className={styles.row}>
                    <dt>
                      <IoLocateOutline aria-hidden />
                      Why It Matters
                    </dt>
                    <dd>{quote.whyItMatters}</dd>
                  </div>
                </dl>
                <Link to={links.scene(quote.sceneKey, 'analyse')} className={styles.analyse}>
                  Explore Analysis
                  <span className={styles.srOnly}>: {quote.sceneLabel}</span>
                  <IoArrowForward aria-hidden />
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {hasConnections ? (
        <section className={`${shared.card} ${styles.connections}`} aria-labelledby="theme-connections-heading">
          <div className={styles.connLead}>
            <h2 id="theme-connections-heading" className={shared.title}>
              <IoLinkOutline aria-hidden />
              Connections
            </h2>
            <p className={shared.lead}>See how {lower} links to characters, other themes and context.</p>
          </div>

          {evidence.characters.length > 0 ? (
            <div className={styles.conn}>
              <h3 className={styles.connTitle}>
                <IoPeopleOutline aria-hidden />
                Characters
              </h3>
              <ul className={styles.people}>
                {evidence.characters.map((c) => (
                  <li key={c.characterKey}>
                    <Link to={links.character(c.characterKey)} className={styles.person}>
                      <span className={styles.avatar}>
                        <ArtImage src={c.imageUrl} />
                      </span>
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
              {evidence.charactersNote ? <p className={styles.connText}>{evidence.charactersNote}</p> : null}
            </div>
          ) : null}

          {evidence.relatedThemes.length > 0 ? (
            <div className={styles.conn}>
              <h3 className={styles.connTitle}>
                <IoLayersOutline aria-hidden />
                Related Themes
              </h3>
              <ul className={styles.related}>
                {evidence.relatedThemes.map((t) => (
                  <li key={t.themeKey}>
                    <Link to={links.theme(t.themeKey)} className={styles.relatedLink}>
                      {t.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {evidence.context ? (
            <div className={styles.conn}>
              <h3 className={styles.connTitle}>
                <IoGlobeOutline aria-hidden />
                Context
              </h3>
              <p className={styles.connText}>{evidence.context}</p>
            </div>
          ) : null}

          <div className={`${styles.conn} ${styles.more}`}>
            <h3 className={styles.connTitle}>
              <IoSearchOutline aria-hidden />
              Need More Evidence?
            </h3>
            <p className={styles.connText}>Explore a full list of quotations for the theme of {lower}.</p>
            {quotationsLive ? (
              <Link to={links.section('quotations')} className={shared.primary}>
                View All {title} Quotes
                <IoArrowForward aria-hidden />
              </Link>
            ) : (
              <p className={styles.soon}>Key Quotations page coming soon</p>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
