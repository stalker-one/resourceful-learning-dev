import { useEffect, useMemo, useState } from 'react';
import { IoAddOutline, IoSearchOutline } from 'react-icons/io5';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { bandAttribute, keyStageBand } from '../../../core/keyStage/band';
import { isEarlyYears } from '../../../core/keyStage/band';
import { createFetchLoader, type CurriculumOption } from '../../../core/curriculum';
import { Button, Card, Input, Select } from '../../../ui';
import { ToolBanner } from '../../../ui/ToolBanner';
import { getProfile } from '../../../utils/profile.js';
import { exploreFlashcards, generateFlashcardDeck, listFlashcardDecks } from '../../../utils/api.js';
import type { FlashcardDeckSummary, ShelfDeck } from '../types';
import { DeckCard } from '../components/DeckCard';
import cardStyles from '../components/DeckCard.module.css';
import { DeckCardSkeleton } from '../components/FlashcardsSkeleton';
import styles from '../Flashcards.module.css';
import pageStyles from './AllFlashcardsPage.module.css';

/**
 * Every deck, with the filters (#1053).
 *
 * Both shelves on the landing page have a "View all" and until now neither had anywhere to go —
 * the buttons shipped in #1051 and #1052 against a route that did not exist, so they 404'd.
 *
 * **Two ways in, one page.** From My Flashcards it lists the learner's own decks and is called
 * "My Flashcards". From an Explore key-stage row it lists that key stage from the library and is
 * called "KS2 Flashcards". Only the title and the source change; everything below is the same.
 *
 * The key stage arrives in the query string rather than in route state so the page survives a
 * refresh and can be linked to — a learner who bookmarks "KS3 Flashcards" should get it back.
 */

/** The Resource Hub mirror, as every new tool reads the curriculum (#1013). */
const curriculum = createFetchLoader();

const SORTS = [
  { value: 'due', label: 'Ready now first' },
  { value: 'az', label: 'A to Z' },
  { value: 'cards', label: 'Most cards' },
] as const;

type Sort = (typeof SORTS)[number]['value'];

/*
 * The hub's code, and the word a learner uses for it (#1096).
 *
 * This was a flat list with 'GCSE' in it, which matched no key stage the hub has — they are KS1
 * to KS5, and GCSE is the *year group* inside KS4. Picking it returned nothing, every time.
 */
const KEY_STAGES = [
  { code: 'KS1', label: 'KS1' },
  { code: 'KS2', label: 'KS2' },
  { code: 'KS3', label: 'KS3' },
  { code: 'KS4', label: 'GCSE' },
  { code: 'KS5', label: 'A Level' },
];

/** What a card on this page shows, whichever source it came from. */
type Row = {
  key: string;
  title: string;
  subject: string;
  unit: string;
  keyStage: string;
  yearGroup: string;
  cards: number;
  known: number;
  due: number;
  titleImage?: string | null;
  /** Their own deck opens straight away; a library deck has to be made theirs first. */
  deckId?: string;
  topicId?: number;
};

function fromOwn(deck: FlashcardDeckSummary): Row {
  return {
    key: deck.id,
    title: deck.title,
    subject: deck.subject,
    unit: deck.unit,
    keyStage: deck.keyStage ?? '',
    yearGroup: deck.yearGroup ?? '',
    cards: deck.cards,
    known: deck.known,
    due: deck.due,
    titleImage: deck.titleImage,
    deckId: deck.id,
  };
}

function fromShelf(deck: ShelfDeck): Row {
  return {
    key: `${deck.topicId}-${deck.yearGroup}`,
    title: deck.topic,
    subject: deck.subject,
    unit: deck.unit,
    keyStage: deck.keyStage,
    yearGroup: deck.yearGroup,
    cards: deck.cards,
    known: 0,
    due: deck.cards,
    titleImage: deck.titleImage,
    topicId: deck.topicId,
  };
}

export default function AllFlashcardsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const fromKeyStage = params.get('keyStage') ?? '';

  const [rows, setRows] = useState<Row[] | null>(null);
  const [opening, setOpening] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('');
  const [year, setYear] = useState('');
  const [sort, setSort] = useState<Sort>('due');
  const [years, setYears] = useState<CurriculumOption<string>[]>([]);

  /*
   * The years this key stage actually has (#1096). Asked of the hub rather than hard-coded,
   * because it already knows that KS2 is Years 3-6 and that KS4 is called GCSE — and because a
   * list written here would drift the first time the curriculum changed.
   */
  useEffect(() => {
    if (!fromKeyStage) {
      setYears([]);
      return undefined;
    }
    const controller = new AbortController();
    curriculum
      .listYears(fromKeyStage, controller.signal)
      .then((rows) => setYears(Array.isArray(rows) ? rows : []))
      .catch(() => setYears([]));
    return () => controller.abort();
  }, [fromKeyStage]);

  /* A year from one key stage means nothing in another. */
  useEffect(() => {
    setYear('');
  }, [fromKeyStage]);

  const { band, early } = useMemo(() => {
    const profile = (getProfile() || {}) as { keyStage?: string; yearGroupName?: string };
    const hint = { keyStage: profile.keyStage, gradeName: profile.yearGroupName };
    return { band: keyStageBand(hint), early: isEarlyYears(hint) };
  }, []);

  useEffect(() => {
    let live = true;
    setRows(null);
    const request = fromKeyStage
      ? exploreFlashcards({
          keyStage: fromKeyStage,
          yearGroup: year || undefined,
          limit: 48,
        }).then((data: { decks?: ShelfDeck[] }) =>
          (data?.decks ?? []).map(fromShelf),
        )
      : listFlashcardDecks().then((data: { decks?: FlashcardDeckSummary[] }) =>
          (data?.decks ?? []).map(fromOwn),
        );
    request
      .then((result) => {
        if (live) setRows(result);
      })
      .catch(() => {
        if (live) setRows([]);
      });
    return () => {
      live = false;
    };
    // The year narrows the library request, so a change to it refetches (#1096).
  }, [fromKeyStage, year]);

  const subjects = useMemo(
    () => [...new Set((rows ?? []).map((row) => row.subject).filter(Boolean))].sort(),
    [rows],
  );

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const order: Record<Sort, (a: Row, b: Row) => number> = {
      due: (a, b) => b.due - a.due || a.title.localeCompare(b.title),
      az: (a, b) => a.title.localeCompare(b.title),
      cards: (a, b) => b.cards - a.cards || a.title.localeCompare(b.title),
    };
    return [...(rows ?? [])]
      .filter((row) => !subject || row.subject.toLowerCase() === subject.toLowerCase())
      .filter(
        (row) =>
          !needle ||
          row.title.toLowerCase().includes(needle) ||
          row.subject.toLowerCase().includes(needle) ||
          row.unit.toLowerCase().includes(needle),
      )
      .sort(order[sort]);
  }, [rows, search, subject, sort]);

  /** A library deck is not theirs until it is opened, which is what makes it. */
  async function open(row: Row) {
    if (row.deckId) {
      navigate(`/flashcards/${row.deckId}`);
      return;
    }
    if (row.topicId === undefined || opening !== null) return;
    setOpening(row.topicId);
    try {
      const made = await generateFlashcardDeck({
        topicId: row.topicId,
        keyStage: row.keyStage,
        yearGroup: row.yearGroup,
        count: row.cards > 0 ? Math.min(row.cards, 20) : 12,
        difficulty: 'mixed',
        style: 'mixed',
      });
      const id = made?.deck?.id;
      if (id) navigate(`/flashcards/${id}`);
      else setOpening(null);
    } catch {
      setOpening(null);
    }
  }

  /*
   * Titled with the learner's word, not the hub's code (#1096).
   *
   * The key stage arrives in the URL as `KS4`, so this read "KS4 Flashcards" to somebody who had
   * just clicked a row labelled GCSE. The page should be called what they pressed.
   */
  const stageLabel = KEY_STAGES.find((stage) => stage.code === fromKeyStage)?.label ?? fromKeyStage;
  const title = fromKeyStage ? `${stageLabel} Flashcards` : 'My Flashcards';

  return (
    <div className={styles.page} {...bandAttribute(band)} data-early={early ? 'true' : undefined}>
      {/* The same banner as the landing page, so this reads as the same tool (#1053). */}
      <ToolBanner
        className={styles.toolBanner}
        backTo="/flashcards"
        eyebrow="Your learning toolkit"
        title="Flash"
        accent="cards"
        subtitle={
          fromKeyStage
            ? `Every deck written for ${stageLabel}. Open one and it is yours.`
            : 'Every deck you have made or opened, in one place.'
        }
        image="/images/tools/flashcard-banner-ltst.png"
        clearCopy
      />

      <div className={styles.shelfHead}>
        <div className={styles.shelfIntro}>
          <span>
            <h2 className={styles.shelfTitle}>{title}</h2>
            <p className={styles.shelfBlurb}>
              {rows === null
                ? 'Looking…'
                : `${shown.length} ${shown.length === 1 ? 'deck' : 'decks'}`}
            </p>
          </span>
        </div>
        <div className={styles.shelfActions}>
          <Button onClick={() => navigate('/flashcards/new')}>
            <IoAddOutline aria-hidden /> Create Flashcards
          </Button>
        </div>
      </div>

      <div className={pageStyles.layout}>
        {/*
          The filters down the side, which is where they moved to when the landing shelves lost
          them (#1051). A key stage arriving from an Explore row starts applied and can be
          changed — it is where the learner landed, not a cage.
        */}
        <aside className={pageStyles.filters} aria-label="Filter decks">
          <label className={pageStyles.field}>
            <span className={pageStyles.label}>Search</span>
            <span className={pageStyles.search}>
              <IoSearchOutline aria-hidden />
              <Input
                label="Search decks"
                labelHidden
                value={search}
                placeholder="Find a deck…"
                onChange={(event) => setSearch(event.target.value)}
              />
            </span>
          </label>

          <Select
            label="Key stage"
            value={fromKeyStage}
            onChange={(event) => {
              const next = event.target.value;
              setParams(next ? { keyStage: next } : {}, { replace: true });
            }}
            options={[
              { value: '', label: 'My decks' },
              ...KEY_STAGES.map((stage) => ({ value: stage.code, label: stage.label })),
            ]}
          />

          {/*
            The year, under the key stage (#1096).

            Its options follow the key stage rather than listing every year in the school — the
            hub knows which years sit under KS2, so asking it is both shorter and correct. Only
            shown once a key stage is chosen: there is no year to pick among a learner's own
            decks, and a dead select is worse than no select.
          */}
          {fromKeyStage ? (
            <Select
              label="Year group"
              value={year}
              onChange={(event) => setYear(event.target.value)}
              options={[
                { value: '', label: 'All years' },
                ...years.map((row) => ({ value: row.name, label: row.name })),
              ]}
            />
          ) : null}

          <Select
            label="Subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            options={[
              { value: '', label: 'All subjects' },
              ...subjects.map((name) => ({ value: name, label: name })),
            ]}
          />

          <Select
            label="Sort"
            value={sort}
            onChange={(event) => setSort(event.target.value as Sort)}
            options={SORTS.map((option) => ({ value: option.value, label: option.label }))}
          />
        </aside>

        <div className={pageStyles.results}>
          {rows === null ? (
            <div className={cardStyles.grid} aria-busy="true" aria-label="Loading decks">
              {Array.from({ length: 8 }, (_, index) => (
                <DeckCardSkeleton key={index} />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <Card className={pageStyles.empty}>
              <p>Nothing matches that. Try a different subject, or clear the search.</p>
            </Card>
          ) : (
            <div className={cardStyles.grid} role="list" aria-label="All flashcards">
              {shown.map((row) => (
                <div key={row.key} role="listitem">
                  <DeckCard
                    title={row.title}
                    subject={row.subject}
                    meta={[row.keyStage, row.yearGroup, `${row.cards} cards`].filter(Boolean).join(' · ')}
                    motifSeed={`${row.title} ${row.unit}`}
                    shadeSeed={row.title || row.key}
                    image={row.titleImage}
                    percent={row.deckId ? Math.round((row.known / Math.max(1, row.cards)) * 100) : null}
                    action={opening === row.topicId ? 'Opening…' : row.deckId ? 'Study deck' : 'Open deck'}
                    busy={opening === row.topicId}
                    onOpen={() => open(row)}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
