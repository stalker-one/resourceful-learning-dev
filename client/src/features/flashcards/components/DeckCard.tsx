import { IoArrowForward } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { CoverArt } from '../../../ui/CoverArt';
import { motifFor, motifShade } from '../../../ui/topicMotif';
import { resolveAssetUrl } from '../../../utils/api.js';
import styles from './DeckCard.module.css';

/**
 * One deck on a shelf (#1051).
 *
 * Shared by all three shelves — the learner's own, Explore, and the View All page — because the
 * three had drifted into three near-copies of the same markup, and the next change to a card
 * would have had to be made three times.
 *
 * **It takes what a card shows, not a deck.** The learner's decks and the Explore shelf carry
 * different shapes: one has an id and a progress count, the other a hub topic id and neither.
 * Asking for the fields a card draws, rather than for a type, keeps the union out of the
 * component and lets each shelf say what it means.
 */
export type DeckCardProps = {
  title: string;
  subject: string;
  /** "KS2 · Year 4 · 20 cards": where it sits and how long it is. */
  meta: string;
  /** What the picture is picked from — the topic, so two maths decks do not match (#973). */
  motifSeed: string;
  /**
   * What the *shade* is picked from, when it should differ from the motif's seed.
   *
   * They are separate because two decks in the same unit share a motif seed on purpose — both
   * are about fractions — but must not then share a shade, or the row goes flat. Defaults to
   * the motif's seed, which is right whenever the seed is already deck-unique.
   */
  shadeSeed?: string;
  /** The cover the pipeline drew, when there is one. */
  image?: string | null;
  /**
   * How much of it is known, 0-100, or `null` for a deck not started.
   *
   * `null` rather than `0`: a deck at zero per cent and a deck nobody has opened look the same
   * on a bar, and only one of them is worth drawing a bar for.
   */
  percent?: number | null;
  /** The words on the button. "Let's play" for the youngest, "Study deck" for everyone else. */
  action: string;
  busy?: boolean;
  onOpen: () => void;
};

/**
 * The subject's colour family.
 *
 * Returns the *hashed* class, not the name: these live in a CSS module, so `'tone-blue'` is not
 * the class in the document and a card wearing it gets no `--tone` at all — which is exactly how
 * the first cut of this shipped a shelf of grey cards with the gradient unresolved.
 */
export function toneFor(subject: string | undefined): string | undefined {
  const name = (subject || '').toLowerCase();
  if (/biolog|nature|living/.test(name)) return styles['tone-teal'];
  if (/chemist/.test(name)) return styles['tone-violet'];
  if (/physic/.test(name)) return styles['tone-amber'];
  if (/science/.test(name)) return styles['tone-green'];
  if (/math|number/.test(name)) return styles['tone-blue'];
  if (/english|liter|phonic|read|writ|spell|language/.test(name)) return styles['tone-rose'];
  return styles['tone-blue'];
}

export function DeckCard({
  title,
  subject,
  meta,
  motifSeed,
  shadeSeed,
  image,
  percent,
  action,
  busy,
  onOpen,
}: DeckCardProps) {
  const motif = motifFor(motifSeed, subject);
  const shade = motifShade(shadeSeed ?? motifSeed);
  const tone = toneFor(subject);

  return (
    <button type="button" className={cx(styles.card, tone)} onClick={onOpen} disabled={busy}>
      {/*
        The art carries the subject's colour as a gradient rather than a flat tint (#1051): a
        page of flat pale panels read as washed out, and the gradient is what makes a maths deck
        look like a maths deck from across the room.
      */}
      <span className={styles.art} data-shade={shade} data-motif={motif} aria-hidden>
        {image ? (
          <img className={styles.image} src={resolveAssetUrl(image)} alt="" loading="lazy" />
        ) : (
          <CoverArt motif={motif} shade={shade} compact />
        )}
        {/*
          The subject sits on the picture, not under it. Under it, it was one more line of text
          competing with the title; on it, it is a label on a coloured block and reads at a
          glance — which is the only way it is read on a card this size.
        */}
        {subject ? <span className={styles.subject}>{subject}</span> : null}
      </span>

      <span className={styles.body}>
        <span className={styles.title}>{title}</span>
        <span className={styles.meta}>{meta}</span>

        {/*
          Progress as a bar and a number (#1051). It used to be "12 ready now" — a count of what
          is waiting, which is not the thing a learner is tracking. This is how much of the deck
          they know, which is what they came to move.
        */}
        {typeof percent === 'number' ? (
          <span className={styles.progress}>
            <span className={styles.bar}>
              <span className={styles.fill} style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
            </span>
            <span className={styles.percent}>{percent}%</span>
          </span>
        ) : null}

        <span className={styles.action}>
          {action} <IoArrowForward aria-hidden />
        </span>
      </span>
    </button>
  );
}
