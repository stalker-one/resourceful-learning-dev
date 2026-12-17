import { resolveAssetUrl } from '../../../utils/api';
import { groupOverviewBlocks, isOverviewBandHref } from '../overviewBands';
import { useTextWords } from '../content/wording';
import { useOverviewLinks } from '../hooks/useOverviewLinks';
import type { OverviewCard, OverviewContent } from '../overviewContent';
import type { EnglishHubArticle, EnglishHubBlock, EnglishHubSection } from '../types';
import { OverviewCharacters } from './OverviewCharacters';
import { OverviewContext } from './OverviewContext';
import { OverviewFaq } from './OverviewFaq';
import { OverviewGlance } from './OverviewGlance';
import { OverviewQuotes } from './OverviewQuotes';
import { OverviewThemes, themeCardFromBlock } from './OverviewThemes';
import { OverviewVideo } from './OverviewVideo';
import { SectionHero } from './SectionHero';
import { TimelineBlock } from './TimelineBlock';
import { emptyOverviewVideo } from '../types';
import styles from './OverviewBoard.module.css';

type Props = {
  article: EnglishHubArticle;
  section: EnglishHubSection;
  blocks: EnglishHubBlock[];
  content: OverviewContent | null;
};

function CardFromCopy({ item }: { item: OverviewCard }) {
  return (
    <li className={styles.card}>
      {item.meta ? <p className={styles.cardMeta}>{item.meta}</p> : null}
      <h3>{item.title}</h3>
      <p>{item.blurb}</p>
    </li>
  );
}


/** "ACT 1" → "Act 1". */
function titleCase(value: string): string {
  return value.toLowerCase().replace(/[a-z]/g, (c) => c.toUpperCase());
}

export function OverviewBoard({ article, section, blocks, content }: Props) {
  const words = useTextWords();
  const links = useOverviewLinks(article.slug);
  const grouped = groupOverviewBlocks(blocks);
  const plotBlocks = grouped.plot;
  const characterBlocks = grouped.characters;
  const themeBlocks = grouped.themes;
  const fallbackPlot = content?.plot ?? [];
  const fallbackCharacters = content?.characters ?? [];
  const fallbackThemes = content?.themes ?? [];

  // A plot row with no link of its own opens its act; "Coming soon" becomes "Explore Act 1" (#997).
  const linkPlot = (block: EnglishHubBlock, index: number): EnglishHubBlock => {
    if ([block.primaryHref, block.secondaryHref].some((h) => h && !isOverviewBandHref(h))) return block;
    const { href, label } = links.act(block, index);
    const soon = !block.primaryLabel.trim() || /coming soon/i.test(block.primaryLabel);
    const unit = label || (block.eyebrow ? titleCase(block.eyebrow) : words.Unit);
    return { ...block, primaryHref: href, primaryLabel: soon ? `Explore ${unit}` : block.primaryLabel };
  };
  const linkTheme = <T extends { title: string; href?: string }>(card: T): T =>
    card.href ? card : { ...card, href: links.themeHref(card.title) };

  return (
    <div className={styles.board}>
      <SectionHero section={section} article={article} />

      {content ? (
        <OverviewGlance title={article.title} glance={content.glance} />
      ) : null}

      {content && content.topQuotes.length > 0 ? (
        <OverviewQuotes title={article.title} quotes={content.topQuotes} />
      ) : null}

      <section className={styles.plot} aria-labelledby="overview-plot">
        <header
          className={
            content?.glance.plotBannerImageUrl ? styles.plotHead : styles.plotHeadPlain
          }
        >
          <div className={styles.plotHeadCopy}>
            <p className={styles.plotKicker}>01 | {section.pageEyebrow || 'Overview'}</p>
            <h2 id="overview-plot">{section.pageTitle || 'Plot summary'}</h2>
            {section.pageDescription ? <p>{section.pageDescription}</p> : null}
          </div>
          {content?.glance.plotBannerImageUrl ? (
            <img
              className={styles.plotHeadArt}
              src={resolveAssetUrl(content.glance.plotBannerImageUrl)}
              alt=""
            />
          ) : null}
        </header>
        {plotBlocks.length > 0 ? (
          <ol className={styles.timeline}>
            {plotBlocks.map((block, index) => (
              <TimelineBlock key={block.id} block={linkPlot(block, index)} isLast={index === plotBlocks.length - 1} />
            ))}
          </ol>
        ) : fallbackPlot.length > 0 ? (
          <ul className={styles.cards}>
            {fallbackPlot.map((item) => (
              <CardFromCopy key={item.title} item={item} />
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>Plot beats will appear here once they are published.</p>
        )}
      </section>

      {characterBlocks.length > 0 ? (
        <OverviewCharacters
          title={article.title}
          bannerImageUrl={content?.glance.charactersBannerImageUrl}
          bandTitle={content?.glance.charactersBandTitle}
          bandDescription={content?.glance.charactersBandDescription}
          characters={characterBlocks.map((block) => ({
            id: block.id,
            name: block.title,
            role: block.eyebrow,
            blurb: block.description,
            imageUrl: block.imageUrl,
          }))}
        />
      ) : fallbackCharacters.length > 0 ? (
        <OverviewCharacters
          title={article.title}
          bannerImageUrl={content?.glance.charactersBannerImageUrl}
          bandTitle={content?.glance.charactersBandTitle}
          bandDescription={content?.glance.charactersBandDescription}
          characters={fallbackCharacters.map((item) => ({
            id: item.title,
            name: item.title,
            role: item.meta,
            blurb: item.blurb,
          }))}
        />
      ) : (
        <section className={styles.band} aria-labelledby="overview-characters">
          <header className={styles.bandHead}>
            <p className={styles.kicker}>People</p>
            <h2 id="overview-characters">Main characters</h2>
          </header>
          <p className={styles.empty}>Characters will appear here once they are published.</p>
        </section>
      )}

      {themeBlocks.length > 0 ? (
        <OverviewThemes
          title={article.title}
          bannerImageUrl={content?.glance.themesBannerImageUrl}
          bandTitle={content?.glance.themesBandTitle}
          bandDescription={content?.glance.themesBandDescription}
          themes={themeBlocks.map((block) => linkTheme(themeCardFromBlock(block)))}
        />
      ) : fallbackThemes.length > 0 ? (
        <OverviewThemes
          title={article.title}
          bannerImageUrl={content?.glance.themesBannerImageUrl}
          bandTitle={content?.glance.themesBandTitle}
          bandDescription={content?.glance.themesBandDescription}
          themes={fallbackThemes.map((item) =>
            linkTheme({
              id: item.title,
              title: item.title,
              blurb: item.blurb,
            }),
          )}
        />
      ) : (
        <section className={styles.band} aria-labelledby="overview-themes">
          <header className={styles.bandHead}>
            <p className={styles.kicker}>Ideas</p>
            <h2 id="overview-themes">Key themes</h2>
          </header>
          <p className={styles.empty}>Themes will appear here once they are published.</p>
        </section>
      )}

      {content ? (
        <>
          <OverviewContext
            heading={content.context.heading}
            body={content.context.body}
            imageUrl={
              content.context.imageUrl
              || content.glance.contextImageUrl
              || article.quoteImageUrl
              || article.imageUrl
            }
          />
          <OverviewFaq title={article.title} faqs={content.faqs} />
        </>
      ) : null}

      <OverviewVideo video={article.overviewVideo || emptyOverviewVideo()} />
    </div>
  );
}
