import { cx } from '../../../ui';
import { TopicMotif } from '../../../ui/motifPaths';
import { resolveAssetUrl } from '../../../utils/api.js';
import { motifFor } from '../../../ui/topicMotif';
import styles from './WorksheetCover.module.css';

/**
 * The little picture of a worksheet that stands in for it in a list (#236).
 *
 * It is drawn, not fetched: a list of twenty worksheets cannot render twenty real pages, and a
 * stored screenshot would be one more thing to generate, keep and invalidate. So the cover is a
 * miniature of the sheet's own furniture — the key stage's colour band, a few ruled lines — with
 * the **topic's** mark in the band (#973).
 *
 * The mark used to be the title's first letter, which is why "Vectors and Translations" was a
 * purple **V** and so was "Volume of prisms": a letter says nothing about a worksheet that its
 * title is not already saying beside it. The motif comes from the shared `ui/topicMotif`, the
 * same one the flashcard decks use, so a topic looks like itself wherever it appears.
 *
 * Everything here is decorative: the row's own link and text carry the meaning, so the cover is
 * hidden from screen readers rather than repeating the title beside it.
 */

/** The accent each key stage prints with, matching the engine's tokens (#192). */
const STAGE_TONE: Record<string, string> = {
  EYFS: 'eyfs',
  KS1: 'ks1',
  KS2: 'ks2',
  KS3: 'ks3',
  KS4: 'ks4',
  KS5: 'ks5',
};

export type WorksheetCoverProps = {
  title?: string | null;
  keyStage?: string | null;
  /** The topic the sheet was generated for, when the list knows it — it picks the motif. */
  topic?: string | null;
  /** The subject, as a fallback when the title and topic say nothing recognisable. */
  subject?: string | null;
  /**
   * The cover the pipeline generated for this topic (#984). When there is one it *is* the
   * thumbnail; the drawn page and its motif are what a sheet gets before one exists, and what
   * every sheet made before this keeps.
   */
  image?: string | null;
  /** A sheet that is still being made, or failed, should not look like a finished one. */
  muted?: boolean;
  className?: string;
};

export function WorksheetCover({
  title,
  keyStage,
  topic,
  subject,
  image,
  muted = false,
  className,
}: WorksheetCoverProps) {
  const tone = STAGE_TONE[String(keyStage ?? '').toUpperCase()] ?? 'ks3';
  const motif = motifFor(`${title ?? ''} ${topic ?? ''}`, subject);

  if (image) {
    return (
      <span
        aria-hidden="true"
        data-motif={motif}
        className={cx(styles.cover, styles.photo, styles[`tone-${tone}`], muted && styles.muted, className)}
      >
        <img className={styles.image} src={resolveAssetUrl(image)} alt="" loading="lazy" />
        {keyStage && <span className={cx(styles.stage, styles.stageOnImage)}>{keyStage}</span>}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      data-motif={motif}
      className={cx(styles.cover, styles[`tone-${tone}`], muted && styles.muted, className)}
    >
      <span className={styles.band}>
        <TopicMotif motif={motif} className={styles.motif} />
      </span>
      <span className={styles.lines}>
        <span className={styles.line} />
        <span className={cx(styles.line, styles.short)} />
        <span className={styles.line} />
        <span className={cx(styles.line, styles.shorter)} />
      </span>
      {keyStage && <span className={styles.stage}>{keyStage}</span>}
    </span>
  );
}
