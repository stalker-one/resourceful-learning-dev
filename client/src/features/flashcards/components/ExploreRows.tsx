import { useEffect, useMemo, useState } from 'react';
import { IoArrowForward, IoCompassOutline } from 'react-icons/io5';
import { useNavigate } from 'react-router-dom';
import { cx } from '../../../ui/cx';
import { exploreFlashcards } from '../../../utils/api.js';
import type { ShelfDeck } from '../types';
import { DeckCard } from './DeckCard';
import cardStyles from './DeckCard.module.css';
import { DeckCardSkeleton } from './FlashcardsSkeleton';
import styles from '../Flashcards.module.css';
import rowStyles from './ExploreRows.module.css';

/**
 * The library, a row per key stage (#1052).
 *
 * **Everybody sees every key stage.** This is deliberate and worth writing down, because the
 * shelf it replaces did the opposite: it asked for one key stage — the learner's — and rendered
 * *nothing at all* when that came back empty. A parent, a teacher and a school admin have no key
 * stage of their own, so all three were shown a blank page where the library should be.
 *
 * The shelf is a library, not a timetable. A Year 3 child who wants to look at GCSE biology may;
 * the level filter is how they narrow it, not a wall.
 *
 * **One request per row**, in parallel, rather than one big one. The catalogue shuffles what it
 * returns, so a single request for forty decks gives no guarantee that every key stage is in
 * them — ask for eight of each and every row is full or honestly empty.
 */

/*
 * The rows, in the order a learner climbs them.
 *
 * `key` is the hub's code and is what we query; `label` is what a learner calls it. They are not
 * the same word, and treating them as one is why the GCSE row never appeared (#1096) \u2014 the hub's
 * key stages are KS1 to KS5 and there is no `GCSE` among them, so asking for one matched nothing
 * and the row was dropped as empty every time.
 *
 * GCSE is the KS4 year group; A Level is KS5. The labels stay as learners know them.
 */
const LEVELS = [
  { key: 'KS1', label: 'KS1', mark: '\u2b50' },
  { key: 'KS2', label: 'KS2', mark: '\ud83d\udcd7' },
  { key: 'KS3', label: 'KS3', mark: '\ud83d\udcd8' },
  { key: 'KS4', label: 'GCSE', mark: '\ud83c\udf93' },
  { key: 'KS5', label: 'A Level', mark: '\ud83c\udfaf' },
] as const;

/**
 * What a row holds before "View all" is the better answer.
 *
 * Six, not eight: the key stage's own tile takes a column, so eight decks beside it wrapped
 * onto a second row and the band stopped reading as one row.
 */
const PER_ROW = 6;

const SUBJECTS = ['Biology', 'Chemistry', 'Physics', 'Maths', 'English'] as const;

type Row = { key: string; label: string; mark: string; decks: ShelfDeck[] };

export type ExploreRowsProps = {
  opening: number | null;
  onOpen: (deck: ShelfDeck) => void;
};

export function ExploreRows({ opening, onOpen }: ExploreRowsProps) {
  const navigate = useNavigate();
  const [level, setLevel] = useState('');
  const [subject, setSubject] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);

  const wanted = useMemo(() => (level ? LEVELS.filter((l) => l.key === level) : LEVELS), [level]);

  useEffect(() => {
    let live = true;
    setRows(null);
    Promise.all(
      wanted.map((entry) =>
        exploreFlashcards({ keyStage: entry.key, subject: subject || undefined, limit: PER_ROW })
          .then((data: { decks?: ShelfDeck[] }) => ({ ...entry, decks: data?.decks ?? [] }))
          // One row that will not load is one empty row, not a dead page.
          .catch(() => ({ ...entry, decks: [] as ShelfDeck[] })),
      ),
    ).then((result) => {
      if (live) setRows(result);
    });
    return () => {
      live = false;
    };
  }, [wanted, subject]);

  const filled = (rows ?? []).filter((row) => row.decks.length > 0);

  return (
    <section className={styles.explore} aria-labelledby="explore-heading">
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
              Decks already written across the whole curriculum. Open one and it is yours.
            </p>
          </span>
        </div>

        {/*
          The two strips sit to the right of the name and its line, one above the other (#1052).
          Under the heading they ran the full width of the page and read as a third row of the
          header rather than as its controls.
        */}
        <div className={rowStyles.filters}>
        <div className={rowStyles.strip} role="group" aria-label="Filter by level">
          <button
            type="button"
            className={cx(rowStyles.pill, !level && rowStyles.pillOn)}
            aria-pressed={!level}
            onClick={() => setLevel('')}
          >
            All levels
          </button>
          {LEVELS.map((entry) => (
            <button
              key={entry.key}
              type="button"
              className={cx(rowStyles.pill, level === entry.key && rowStyles.pillOn)}
              aria-pressed={level === entry.key}
              onClick={() => setLevel(entry.key)}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className={rowStyles.strip} role="group" aria-label="Filter by subject">
          <button
            type="button"
            className={cx(rowStyles.pill, !subject && rowStyles.pillOn)}
            aria-pressed={!subject}
            onClick={() => setSubject('')}
          >
            All subjects
          </button>
          {SUBJECTS.map((name) => (
            <button
              key={name}
              type="button"
              className={cx(rowStyles.pill, subject === name && rowStyles.pillOn)}
              aria-pressed={subject === name}
              onClick={() => setSubject(name)}
            >
              {name}
            </button>
          ))}
        </div>
        </div>
      </div>

      {rows === null ? (
        <div className={cardStyles.grid} aria-busy="true" aria-label="Loading the shelf">
          {Array.from({ length: PER_ROW }, (_, index) => (
            <DeckCardSkeleton key={index} />
          ))}
        </div>
      ) : filled.length === 0 ? (
        <p className={rowStyles.empty}>Nothing written for that filter yet. Try another level.</p>
      ) : (
        filled.map((row) => (
          <div key={row.key} className={rowStyles.row}>
            {/*
              The key stage leads its own row as a card (#1052), rather than as a heading above
              it with the "View all" floating off to the right. Same height as the decks beside
              it, its own colour, and the way into the rest of that key stage inside it — so the
              row reads as one band instead of a label and a detached button.
            */}
            <div className={cx(rowStyles.levelCard, rowStyles[`level-${row.key.toLowerCase()}`])}>
              <span className={rowStyles.levelMark} aria-hidden>
                {row.mark}
              </span>
              {/*
                A heading, not a span. The row is a named section of the library, and when the
                tile replaced the old row header the name stopped being one — so the page lost a
                level of structure that a screen reader navigates by.
              */}
              <h3 className={rowStyles.levelName}>{row.label}</h3>
              <span className={rowStyles.levelCount}>
                {row.decks.length} {row.decks.length === 1 ? 'deck' : 'decks'}
              </span>
              <button
                type="button"
                className={rowStyles.viewAll}
                onClick={() => navigate(`/flashcards/all?keyStage=${encodeURIComponent(row.key)}`)}
              >
                View all <IoArrowForward aria-hidden />
              </button>
            </div>

            <div className={rowStyles.rowDecks} role="list" aria-label={`${row.label} flashcards`}>
              {row.decks.map((deck) => (
                <div key={`${deck.topicId}-${deck.yearGroup}`} role="listitem">
                  <DeckCard
                    title={deck.topic}
                    subject={deck.subject}
                    meta={[deck.keyStage, deck.yearGroup, `${deck.cards} cards`]
                      .filter(Boolean)
                      .join(' · ')}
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
          </div>
        ))
      )}
    </section>
  );
}

export default ExploreRows;
