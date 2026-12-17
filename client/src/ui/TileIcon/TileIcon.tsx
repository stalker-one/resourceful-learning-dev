import type { ReactNode } from 'react';
import { cx } from '../cx';
import type { Tone } from '../subjectTone';
import styles from './TileIcon.module.css';

/**
 * A coloured mark on an option tile (#190, moved into the kit for #981).
 *
 * The shared `SegmentedChoice` paints every icon in the primary colour, which is right for a form
 * and wrong for a page of choices: the design gives each option its own colour so a teacher can
 * tell Foundation from Challenge, or a short set from a big one, without reading. The colour is
 * the meaning.
 *
 * It lived in `worksheet-builder/components` while one tool used it. Three do now — the builder,
 * Flashcards and Test Me — and a feature may not import another feature (`CLAUDE.md` rule 4), so
 * it has moved here rather than being copied twice.
 *
 * Decoration: the tile's own label says what the option is, so the mark is hidden from readers.
 */
export function TileIcon({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx(styles.tileIcon, className)} data-tone={tone} aria-hidden>
      {children}
    </span>
  );
}
