import { useEffect, useState, type ReactNode } from 'react';
import { IoCompassOutline } from 'react-icons/io5';
import { exploreFlashcards } from '../../../utils/api.js';
import type { ShelfDeck } from '../types';
import { DeckCard } from './DeckCard';
import cardStyles from './DeckCard.module.css';
import styles from '../Flashcards.module.css';
import { DeckCardSkeleton } from './FlashcardsSkeleton';

/**
 * Explore: the decks already written and waiting (#1009).
 *
 * 18,786 cards went into the pool in #1002 and nothing could reach them — the list above shows
 * the decks a learner has already made, so a new account saw an empty page in front of a full
 * library. This is the library.
 *
 * Opening one is not a generation. The topic already has cards, so the usual make-a-deck request
 * answers from the pool: instant, and free.
 *
 * Shuffled by the server rather than sorted here, because 1,622 topics in alphabetical order is
 * the same twenty every time and the twenty that start with A are not the twenty worth showing.
 */

export type ExploreShelfProps = {
  /** The learner's key stage. Ignored by the server for a teacher or parent. */
  keyStage?: string;
  /**
   * Controls for the right of the heading — the level and subject strips (#1052).
   *
   * Passed in rather than built here: the shelf fetches and draws decks, and what a page wants
   * to filter by is the page's business. It also keeps this component usable on a screen that
   * wants no filters at all.
   */
  filters?: ReactNode;
  subject?: string;
  /** True when this viewer browses for somebody else: changes the words, not the shelf. */
  forOthers?: boolean;
  onOpen: (deck: ShelfDeck) => void;
  /** The topic currently being opened, so one card can say so without the others changing. */
  opening?: number | null;
};


export function ExploreShelf({ keyStage, subject, forOthers, onOpen, opening, filters }: ExploreShelfProps) {
  const [decks, setDecks] = useState<ShelfDeck[] | null>(null);

  useEffect(() => {
    let live = true;
    setDecks(null);
    exploreFlashcards({ keyStage, subject })
      .then((data: { decks?: ShelfDeck[] }) => {
        if (live) setDecks(data?.decks ?? []);
      })
      // A shelf that cannot be read is a shelf with nothing on it. The learner's own decks above
      // are a separate request and must not be taken down with it.
      .catch(() => {
        if (live) setDecks([]);
      });
    return () => {
      live = false;
    };
  }, [keyStage, subject]);

  // Nothing seeded for this filter: say nothing rather than show an empty shelf with a heading.
  if (decks !== null && decks.length === 0) return null;

  return (
    <section className={styles.explore} aria-labelledby="explore-heading">
      {/*
        The same header as the My Flashcards shelf above it (#1052): mark, name, one line saying
        what it is, and its controls hard right. The two shelves sit on the same page and were
        built at different times, so one had an icon inline with its heading and a lead paragraph
        under the whole thing while the other had the mark-and-blurb pair.
      */}
      <div className={styles.shelfHead}>
        <div className={styles.shelfIntro}>
          <span className={styles.shelfMark} aria-hidden>
            <IoCompassOutline />
          </span>
          <span>
            <h2 className={styles.shelfTitle} id="explore-heading">
              Explore flashcards
            </h2>
            <p className={styles.shelfBlurb}>
              {forOthers
                ? 'Decks already written across the whole curriculum. Open one and it is yours.'
                : 'Decks already written for your year. Open one and it is yours — no waiting.'}
            </p>
          </span>
        </div>
        {filters ? <div className={styles.shelfActions}>{filters}</div> : null}
      </div>

      {decks === null ? (
        <div className={styles.decks} aria-busy="true" aria-label="Loading the shelf">
          {Array.from({ length: 4 }, (_, index) => (
            <DeckCardSkeleton key={index} />
          ))}
        </div>
      ) : (
        <div className={cardStyles.grid} role="list" aria-label="Flashcards to explore">
          {decks.map((deck) => (
            <div key={`${deck.topicId}-${deck.yearGroup}`} role="listitem">
              {/*
                The shared card (#1052), so every deck on the page has the same geometry.

                This shelf drew its own: no line clamp on the title, a unit line of whatever
                length the unit happened to be, and a "Ready to play" chip wherever the content
                left it. The result was a row where the title ran one to three lines and the
                "Open deck" button sat at a different height on every card.

                The chip is gone with it. Every deck on this shelf is ready to play — a label
                that is true of all of them is not telling anybody anything, and it was the
                thing pushing the button around.
              */}
              <DeckCard
                title={deck.topic}
                subject={deck.subject}
                meta={[deck.keyStage, deck.yearGroup, `${deck.cards} cards`].filter(Boolean).join(' · ')}
                motifSeed={`${deck.topic} ${deck.unit}`}
                shadeSeed={deck.topic || String(deck.topicId)}
                image={deck.titleImage}
                action={opening === deck.topicId ? 'Opening…' : 'Open deck'}
                busy={opening === deck.topicId}
                onOpen={() => onOpen(deck)}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default ExploreShelf;
