import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IoAddOutline,
  IoArrowForward,
  IoBarChartOutline,
  IoCheckmarkCircleOutline,
  IoFlashOutline,
  IoLayersOutline,
  IoSchoolOutline,
} from 'react-icons/io5';
import { bandAttribute, isEarlyYears, keyStageBand } from '../../../core/keyStage/band';
import { Button, Card } from '../../../ui';
import { ToolBanner } from '../../../ui/ToolBanner';
import { ToolBenefits, type ToolBenefit } from '../../../ui/ToolBanner/ToolBenefits';
import { generateFlashcardDeck, listFlashcardDecks } from '../../../utils/api.js';
import { getProfile } from '../../../utils/profile';
import type { FlashcardDeckSummary, ShelfDeck } from '../types';
import { DeckCard } from '../components/DeckCard';
import cardStyles from '../components/DeckCard.module.css';
import { ExploreRows } from '../components/ExploreRows';
import { DeckCardSkeleton } from '../components/FlashcardsSkeleton';
import styles from '../Flashcards.module.css';

/** Why somebody would open this, as the strip under the banner. */
const BENEFITS: ToolBenefit[] = [
  { icon: IoFlashOutline, title: 'Quick revision', text: 'A few minutes is enough' },
  { icon: IoSchoolOutline, title: 'Curriculum aligned', text: 'Built around what you are taught' },
  { icon: IoBarChartOutline, title: 'Track progress', text: 'Earn XP as you learn' },
  { icon: IoCheckmarkCircleOutline, title: 'Better results', text: 'Misses return sooner' },
];



/** How many deck-shaped placeholders the page holds while it waits. */
const SKELETONS = 8;

/** "KS2 · Year 4 · 12 cards": where the deck sits and how long it is. */
/** How many decks a shelf shows before "View All" is the answer (#1051). One row of eight. */
const SHELF_MAX = 8;

/**
 * How much of a deck is known, as a percentage (#1051).
 *
 * `known / cards`, which is what the study screen records and what a learner is actually moving
 * — the shelf used to show "12 ready now", a count of what is waiting, which goes *up* as they
 * fall behind.
 */
function percentKnown(deck: FlashcardDeckSummary): number {
  return deck.cards > 0 ? Math.round((deck.known / deck.cards) * 100) : 0;
}

function deckLine(deck: FlashcardDeckSummary): string {
  return [deck.keyStage, deck.yearGroup, `${deck.cards} cards`].filter(Boolean).join(' · ');
}


/**
 * The decks on offer (#129).
 *
 * Sorted by what is waiting rather than alphabetically: somebody opening this tool wants the
 * cards they are due to see, and a list in title order buries them under whatever starts with A.
 *
 * The whole page carries `data-band`, so the stylesheet decides once whether this learner gets
 * the colourful treatment or the quiet one. Nothing below reads the band again.
 */
export default function FlashcardsPage() {
  const navigate = useNavigate();
  const [decks, setDecks] = useState<FlashcardDeckSummary[] | null>(null);
  const [error, setError] = useState('');

  const { band, early } = useMemo(() => {
    const profile = (getProfile() || {}) as { keyStage?: string; yearGroupName?: string };
    const hint = { keyStage: profile.keyStage, gradeName: profile.yearGroupName };
    // KS1/KS2 get the biggest, most colourful cards (#968).
    return { band: keyStageBand(hint), early: isEarlyYears(hint) };
  }, []);

  useEffect(() => {
    let cancelled = false;
    listFlashcardDecks()
      .then((body: { decks?: FlashcardDeckSummary[] }) => {
        if (cancelled) return;
        setDecks(Array.isArray(body?.decks) ? body.decks : []);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'We could not load your decks just now.');
        setDecks([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /*
   * Opening a shelf deck (#1009).
   *
   * Not a special path: it is the same request the make-cards form sends. The topic already has
   * a pool, so the engine answers from it — no model call, no cost, and back in a moment rather
   * than in several seconds.
   */
  const [opening, setOpening] = useState<number | null>(null);

  async function openFromShelf(deck: ShelfDeck) {
    if (opening !== null) return;
    setOpening(deck.topicId);
    try {
      const made = await generateFlashcardDeck({
        topicId: deck.topicId,
        keyStage: deck.keyStage,
        yearGroup: deck.yearGroup,
        count: deck.cards > 0 ? Math.min(deck.cards, 20) : 12,
        difficulty: 'mixed',
        style: 'mixed',
      });
      const id = made?.deck?.id;
      if (id) navigate(`/flashcards/${id}`);
      else setOpening(null);
    } catch {
      // The shelf stays as it was; a deck that will not open is not a reason to lose the page.
      setOpening(null);
    }
  }

  /*
   * Ready-now first, then by title (#1051).
   *
   * The shelf used to be filterable and sortable; both moved to the View All page. What is left
   * is the order somebody opening this tool wants — the cards they are due — with a stable
   * tiebreak so the row does not reshuffle between visits.
   */
  const shown = useMemo(
    () => [...(decks ?? [])].sort((a, b) => b.due - a.due || a.title.localeCompare(b.title)),
    [decks],
  );

  const loading = decks === null;

  return (
    <div className={styles.page} {...bandAttribute(band)} data-early={early ? 'true' : undefined}>
      <ToolBanner
        className={styles.toolBanner}
        backTo="/tools"
        eyebrow="Your learning toolkit"
        title="Flash"
        accent="cards"
        subtitle={
          band === 'playful'
            ? 'Flip a card, see if you knew it, and the tricky ones come back for another go.'
            : 'Self-marked recall. Cards you miss return immediately; cards you know space out.'
        }
        image="/images/tools/flashcard-banner-ltst.png"
        clearCopy
        footer={<ToolBenefits items={BENEFITS} />}
      />



      {/*
        The shelf's own header (#1051): what it is, what it is for, and the two ways out of it.

        The subject chips and the sort select used to live here. They have moved to the View All
        page (#1053) — this shelf shows the first eight decks, and narrowing a list of eight is
        not a thing anybody needs to do.
      */}
      <div className={styles.shelfHead}>
        <div className={styles.shelfIntro}>
          <span className={styles.shelfMark} aria-hidden>
            <IoLayersOutline />
          </span>
          <span>
            <h2 className={styles.shelfTitle}>My Flashcards</h2>
            <p className={styles.shelfBlurb}>Continue revising or pick a deck to study.</p>
          </span>
        </div>
        <div className={styles.shelfActions}>
          <Button variant="secondary" onClick={() => navigate('/flashcards/all')}>
            View All <IoArrowForward aria-hidden />
          </Button>
          <Button onClick={() => navigate('/flashcards/new')}>
            <IoAddOutline aria-hidden /> Create Flashcards
          </Button>
        </div>
      </div>

      {loading ? (
        // Deck-shaped, deck-sized and as many as a full page holds, so what arrives lands where
        // the placeholder was instead of pushing the footer down the screen (#1007).
        <div className={cardStyles.grid} aria-busy="true" aria-label="Loading your decks">
          {Array.from({ length: SKELETONS }, (_, i) => (
            <DeckCardSkeleton key={i} />
          ))}
        </div>
      ) : error ? (
        <Card>
          <p role="alert" className="text-slate-700">
            {error}
          </p>
        </Card>
      ) : shown.length === 0 ? (
        <Card>
          <div className={styles.empty}>
            <IoLayersOutline className="text-3xl text-slate-400" aria-hidden />
            {decks?.length ? (
              <>
                <p className="font-semibold text-slate-800">No decks for that yet</p>
                <p className="text-sm text-slate-600">
                  Try a different word or filter, or make the deck: we write it from the curriculum.
                </p>
                <Button onClick={() => navigate('/flashcards/new')}>
                  <IoAddOutline aria-hidden /> Make new cards
                </Button>
              </>
            ) : (
              <>
                <p className="font-semibold text-slate-800">No cards yet</p>
                <p className="text-sm text-slate-600">
                  Pick a topic from your curriculum and we will write the deck for you. Your
                  school&apos;s own published decks appear here too.
                </p>
                <Button onClick={() => navigate('/flashcards/new')}>
                  <IoAddOutline aria-hidden /> Make my first deck
                </Button>
              </>
            )}
          </div>
        </Card>
      ) : (
        <div className={cardStyles.grid} role="list" aria-label="Your decks">
          {shown.slice(0, SHELF_MAX).map((deck) => (
            <div key={deck.id} role="listitem">
              <DeckCard
                title={deck.title}
                subject={deck.subject}
                meta={deckLine(deck)}
                motifSeed={`${deck.title} ${deck.unit}`}
                shadeSeed={deck.title || deck.id}
                image={deck.titleImage}
                percent={percentKnown(deck)}
                action={early ? "Let's play" : 'Study deck'}
                onOpen={() => navigate(`/flashcards/${deck.id}`)}
              />
            </div>
          ))}
        </div>
      )}

      {/*
        The library (#1009). Below the learner's own decks, because "what I have made" is the
        question they came with and "what exists" is the one they did not know to ask.
      */}
      <ExploreRows opening={opening} onOpen={openFromShelf} />
    </div>
  );
}
