import { Skeleton, SkeletonGroup } from '../../../ui';
import styles from '../Flashcards.module.css';

/**
 * The flashcards library while it is loading (#1007).
 *
 * Two waits used to look like two different kinds of broken. The deck grid filled with flat grey
 * boxes that said nothing about what was coming, and the route chunk fell through to the global
 * loader — a bar on an empty screen with the footer riding up underneath it.
 *
 * Both are this now. It is shaped like the page it stands in for, so what arrives lands where the
 * placeholder was instead of assembling itself in front of the reader: the filter row, the
 * section heading, and a grid of deck-shaped cards with the art panel, the subject tag, the
 * title, the meta lines and the button all occupying the space they will occupy for real.
 *
 * One `SkeletonGroup` wraps the lot, so a screen reader hears "Loading" once rather than once per
 * placeholder.
 */

/** As many as a full page holds. Fewer and the footer rides up; more and it scrolls for nothing. */
const CARDS = 6;

/** One deck card's worth of placeholder, in the order the real card stacks them. */
export function DeckCardSkeleton() {
  return (
    <div className={styles.deckSkeletonCard} aria-hidden>
      {/*
        The shape of the real card (#1051): short art panel, two lines of title, one meta line,
        a progress bar and the action. The point of a placeholder is that what arrives lands
        where it was — after the card was redesigned this was still the old tall one, and a page
        of eight jumped as they loaded.
      */}
      <Skeleton variant="block" className={styles.deckSkeletonArt} />
      <div className={styles.deckSkeletonBody}>
        <Skeleton variant="title" width="92%" height="0.82rem" />
        <Skeleton variant="title" width="64%" height="0.82rem" />
        <Skeleton width="78%" height="0.68rem" />
        <Skeleton variant="block" width="100%" height="0.4rem" className={styles.deckSkeletonPill} />
        <Skeleton variant="block" width="100%" height="1.5rem" className={styles.deckSkeletonPill} />
      </div>
    </div>
  );
}

export function FlashcardsSkeleton({ label = 'Loading your decks' }: { label?: string }) {
  return (
    <SkeletonGroup label={label} className={styles.pageSkeleton}>
      {/* The filter row: search box, then the three narrow pickers beside it. */}
      <div className={styles.skeletonFilters}>
        <Skeleton variant="block" height="2.75rem" className={styles.skeletonSearch} />
        <Skeleton variant="block" width="8rem" height="2.75rem" />
        <Skeleton variant="block" width="8rem" height="2.75rem" />
        <Skeleton variant="block" width="8rem" height="2.75rem" />
      </div>

      <div className={styles.skeletonHeadRow}>
        <Skeleton variant="title" width="13rem" height="1.6rem" />
        <Skeleton variant="block" width="10rem" height="2.25rem" />
      </div>

      <div className={styles.decks}>
        {Array.from({ length: CARDS }, (_, index) => (
          <DeckCardSkeleton key={index} />
        ))}
      </div>
    </SkeletonGroup>
  );
}

export default FlashcardsSkeleton;
