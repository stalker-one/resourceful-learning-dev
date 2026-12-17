import { cx } from '../../../ui/cx';
import type { OverviewGlance as GlanceCopy } from '../overviewContent';
import styles from './OverviewGlance.module.css';

const EXPLORE = [
  { href: '#overview-plot', label: 'Plot' },
  { href: '#overview-characters', label: 'Characters' },
  { href: '#overview-themes', label: 'Themes' },
  { href: '#overview-context', label: 'Context' },
  { href: '#overview-quotes', label: 'Quotations' },
] as const;

type Props = {
  title: string;
  glance: GlanceCopy;
  /** Emphasise one region in admin live previews. */
  highlight?: 'about' | 'facts' | 'themes' | 'exam' | 'tip' | null;
};

export function KeyFactsBox({ glance }: { glance: GlanceCopy }) {
  return (
    <aside className={styles.facts} aria-label="Key facts">
      <h2 className={styles.factsTitle}>Key facts</h2>
      <dl>
        <div>
          <dt>Genre</dt>
          <dd>{glance.genre || '—'}</dd>
        </div>
        <div>
          <dt>Year</dt>
          <dd>{glance.year || '—'}</dd>
        </div>
        <div>
          <dt>Main characters</dt>
          <dd>{glance.characters || '—'}</dd>
        </div>
      </dl>
      <blockquote className={styles.signature}>
        “{glance.signatureQuote || 'Signature quote'}”
      </blockquote>
    </aside>
  );
}

export function RevisionTipBox({ tip }: { tip: string }) {
  return (
    <aside className={styles.tip} aria-label="Revision tip">
      <h2 className={styles.factsTitle}>Revision tip</h2>
      <p>{tip || 'Your revision tip appears here.'}</p>
    </aside>
  );
}

export function OverviewGlance({ title, glance, highlight = null }: Props) {
  return (
    <section className={styles.wrap} aria-labelledby="overview-glance">
      <div className={styles.grid}>
        <article
          className={cx(styles.block, styles.about, highlight === 'about' && styles.highlight)}
        >
          <p className={styles.num}>01</p>
          <div>
            <h2 id="overview-glance" className={styles.heading}>What is {title} about?</h2>
            <p className={styles.body}>{glance.about || glance.intro}</p>
          </div>
        </article>

        <div className={cx(highlight === 'facts' && styles.highlight)}>
          <KeyFactsBox glance={glance} />
        </div>
      </div>

      <article className={cx(styles.block, styles.themesCard, highlight === 'themes' && styles.highlight)}>
        <p className={styles.num}>02</p>
        <div>
          <h2 className={styles.heading}>Key themes and ideas</h2>
          <p className={styles.body}>
            The big ideas examiners expect you to track from the first prophecy to the last battle.
          </p>
          <ul className={styles.themes}>
            {glance.themes.map((theme) => (
              <li key={theme}>{theme}</li>
            ))}
          </ul>
        </div>
      </article>

      <div className={styles.grid}>
        <article className={cx(styles.block, styles.exam, highlight === 'exam' && styles.highlight)}>
          <p className={styles.num}>03</p>
          <div>
            <h2 className={styles.heading}>Why it is important for your exams</h2>
            <p className={styles.body}>{glance.examWhy}</p>
          </div>
        </article>
        <div className={cx(highlight === 'tip' && styles.highlight)}>
          <RevisionTipBox tip={glance.revisionTip} />
        </div>
      </div>

      <article className={cx(styles.block, styles.exploreCard)}>
        <p className={styles.num}>04</p>
        <div>
          <h2 className={styles.heading}>Explore each area in depth</h2>
          <p className={styles.body}>Jump to the part of the overview you need next.</p>
          <div className={styles.explore}>
            {EXPLORE.map((item) => (
              <a key={item.href} className={styles.exploreLink} href={item.href}>
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </article>
    </section>
  );
}
