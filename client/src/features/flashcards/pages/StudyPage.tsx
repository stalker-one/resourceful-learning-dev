import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  IoArrowBack,
  IoCheckmarkCircle,
  IoChevronBack,
  IoChevronForward,
  IoCloseCircle,
  IoFlame,
  IoHandLeftOutline,
  IoRefresh,
  IoMusicalNotes,
  IoMusicalNotesOutline,
  IoShuffle,
  IoStar,
  IoVolumeHigh,
  IoVolumeHighOutline,
} from 'react-icons/io5';
import { bandAttribute, isEarlyYears, keyStageBand } from '../../../core/keyStage/band';
import { stageAttribute, keyStageSlug } from '../../../core/keyStage/stage';
import { visualFromPayload, type VisualPayload } from '../../../core/visuals';
import { VisualFigure } from '../../../core/visuals/VisualFigure';
import { Button, ButtonLink, Card, SkeletonCard } from '../../../ui';
import { getFlashcardDeck, getSkillQuestSummary, reviewFlashcards } from '../../../utils/api.js';
import { getProfile, getStreak } from '../../../utils/profile';
import { cx } from '../../../ui/cx';
import { Celebration } from '../junior/Celebration';
import juniorStyles from '../junior/Junior.module.css';
import { useSound } from '../junior/sounds';
import { Scene } from '../../../ui/LearningScene/Scene';
import { AnswerTiles, type AnswerOption } from '../components/AnswerTiles';
import { shortKeyStage, yearsForKeyStage } from '../keyStageYears';
import { sceneImage } from '../sceneImage';
import { useReadAloud } from '../speech';
import { subjectTheme } from '../../../ui/subjectTheme';
import type { FlashcardCard, FlashcardDeckDetail, FlashcardReviewResult } from '../types';
import styles from '../Flashcards.module.css';

/** A fresh random order of `n` card positions. */
function shuffled(n: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

type Answer = { cardId: string; known: boolean };

/**
 * One deck, one card at a time (#129).
 *
 * The rules this screen keeps:
 *
 * - **Grading is only possible once the answer has been seen.** Marking "I knew that" against a
 *   face-down card is how a learner fools the schedule and then wonders why nothing sticks.
 * - **The whole sitting is sent at the end**, not a request per card. Twenty cards on a phone
 *   should not be twenty round trips, and the result screen needs the total anyway.
 * - **Keyboard throughout**: space flips, 1 and 2 grade. Somebody drilling thirty cards should
 *   never have to reach for a mouse.
 */
/**
 * The card's outer element (#1022).
 *
 * A card you turn over is a button. A card with answer tiles is not — the tiles are the controls,
 * and a button inside a button is invalid markup that a keyboard cannot use. Same classes, same
 * look, different element.
 */
/**
 * The subject, faintly, in two corners of a card face (#1058).
 *
 * The card was a white box with words in the middle of it while the scene behind it was full of
 * the subject — microscopes, petri dishes, DNA — so it read as a blank sheet laid over a nice
 * picture. The front had one mark at 12% in one corner; the back had none at all.
 *
 * Decoration only: `aria-hidden`, never between a learner and the words, and positioned rather
 * than in flow so it cannot change the card's height — the card sizes to its content (#1056) and
 * anything in flow here would push it.
 */
function FaceMarks({ Icon, tone }: { Icon: ComponentType; tone: string }) {
  return (
    <>
      <span className={cx(styles.watermark, styles[`tone-${tone}`])} aria-hidden>
        <Icon />
      </span>
      <span className={cx(styles.watermarkTop, styles[`tone-${tone}`])} aria-hidden>
        <Icon />
      </span>
    </>
  );
}

function CardShell({
  className,
  onFlip,
  label,
  children,
}: {
  className: string;
  onFlip?: () => void;
  label: string;
  children: React.ReactNode;
}) {
  if (!onFlip) return <div className={className}>{children}</div>;
  return (
    <button type="button" className={className} onClick={onFlip} aria-label={label}>
      {children}
    </button>
  );
}

export default function StudyPage() {
  const { deckId = '' } = useParams();
  const [detail, setDetail] = useState<FlashcardDeckDetail | null>(null);
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  /*
   * Which answer tile they pressed, on a card that has them (#1022). `null` until they do.
   *
   * Picking one is this card's version of turning it over: the answer appears and the grade is
   * taken from what they chose. A six-year-old marking themselves honestly is a lot to ask.
   */
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [result, setResult] = useState<FlashcardReviewResult | null>(null);
  const [saving, setSaving] = useState(false);
  const startedAt = useRef(Date.now());

  const [order, setOrder] = useState<number[] | null>(null);
  // Bumped for each known card, so the star that pops is a new element each time (#968).
  const [pops, setPops] = useState(0);

  const { band, early, hint } = useMemo(() => {
    const profile = (getProfile() || {}) as { keyStage?: string; yearGroupName?: string };
    const hint = { keyStage: profile.keyStage, gradeName: profile.yearGroupName };
    // KS1 and KS2 get stars, confetti and sounds on top of the playful look (#968).
    // Only the band and the hint. How much decoration, which scene and how large the question
    // is set all follow the **deck's** key stage, not the learner's — see `deckStage` below.
    return { band: keyStageBand(hint), early: isEarlyYears(hint), stage: keyStageSlug(hint), hint };
  }, []);
  const sound = useSound(early);
  /*
   * Reading the card out loud (#986).
   *
   * Deliberately *not* behind the junior sound toggle, which I had first planned. That mute is
   * for the ding, the tap and the fanfare — decoration. This is a child pressing a button
   * because they cannot read the card, and taking it away from them for turning the jingles
   * off would be the wrong trade every time.
   */
  const readAloud = useReadAloud();

  /*
   * The streak and the XP the mock-up puts in the header (#972).
   *
   * Only for KS1 and KS2. The site nav carries both on every page, so repeating them is a
   * duplicate — but this screen is the one a seven-year-old plays, and "my streak is 3" is the
   * reason they came back today. An exam year gets neither: they can read the nav.
   */
  const streak = useMemo(() => Number((getStreak() as { count?: number })?.count ?? 0), []);
  const [xp, setXp] = useState<number | null>(null);
  useEffect(() => {
    if (!early) return undefined;
    let cancelled = false;
    (getSkillQuestSummary() as Promise<{ totalPoints?: number }>)
      .then((summary) => {
        if (!cancelled) setXp(Number(summary?.totalPoints || 0));
      })
      // No XP is not worth an error on a screen somebody is revising on.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [early]);

  useEffect(() => {
    let cancelled = false;
    getFlashcardDeck(deckId)
      .then((body: FlashcardDeckDetail) => {
        if (cancelled) return;
        setDetail(body);
        startedAt.current = Date.now();
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'We could not open that deck.');
      });
    return () => {
      cancelled = true;
    };
  }, [deckId]);

  const cards: FlashcardCard[] = useMemo(() => {
    const all = detail?.cards ?? [];
    return order && order.length === all.length ? order.map((i) => all[i]!) : all;
  }, [detail, order]);
  const card = cards[index];
  /** The tiles this card carries, if any. An ordinary card has none and keeps its flip. */
  const tiles = (card?.options ?? []) as AnswerOption[];
  const finished = Boolean(detail) && index >= cards.length;

  const send = useCallback(
    async (all: Answer[]) => {
      setSaving(true);
      try {
        const minutes = Math.max(0, Math.round((Date.now() - startedAt.current) / 60_000));
        const body = (await reviewFlashcards(deckId, { results: all, minutes })) as FlashcardReviewResult;
        setResult(body);
      } catch (err) {
        // The sitting still happened as far as the learner is concerned — tell them the score we
        // counted rather than throwing the whole thing away over a failed write.
        setResult({ reviewed: all.length, known: all.filter((a) => a.known).length, xp: 0 });
        setError(err instanceof Error ? err.message : 'Your progress may not have saved.');
      } finally {
        setSaving(false);
      }
    },
    [deckId],
  );

  const grade = useCallback(
    (known: boolean) => {
      if (!card || !flipped) return;
      const all = [...answers, { cardId: card.id, known }];
      sound.play(known ? 'known' : 'again');
      if (known && early) setPops((n) => n + 1);
      setAnswers(all);
      setFlipped(false);
      setPicked(null);
      setIndex((n) => n + 1);
      if (all.length === cards.length) void send(all);
    },
    [answers, card, cards.length, early, flipped, send, sound],
  );

  // The flip and the end of the deck have their sounds too; only for KS1/KS2, and never when muted.
  const { play } = sound;
  useEffect(() => {
    if (flipped) play('flip');
  }, [flipped, play]);
  const answered = answers.length;
  useEffect(() => {
    if (finished && answered > 0) play('finish');
  }, [finished, answered, play]);

  const restart = (nextOrder: number[] | null) => {
    setOrder(nextOrder);
    setAnswers([]);
    setIndex(0);
    setFlipped(false);
      setPicked(null);
    setResult(null);
    setError('');
    setPops(0);
    startedAt.current = Date.now();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (finished || !card) return;
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        setFlipped((f) => !f);
        return;
      }
      if (!flipped) return;
      if (event.key === '1') grade(false);
      if (event.key === '2') grade(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, finished, flipped, grade]);

  if (error && !detail) {
    return (
      <div className={styles.page} {...bandAttribute(band)} {...stageAttribute(hint)}>
        <Card>
          <p role="alert">{error}</p>
          <ButtonLink to="/flashcards" variant="secondary">
            Back to decks
          </ButtonLink>
        </Card>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className={styles.page} {...bandAttribute(band)} {...stageAttribute(hint)}>
        <SkeletonCard />
      </div>
    );
  }

  /*
   * The **deck's** key stage decides how this screen is sized and which scene it loads (#1029),
   * not the learner's own. The badge already said KS2 over a KS1 profile's screen, and the type
   * was being set for the reader rather than for the cards in front of them — a Year 4 deck
   * opened by a Year 1 account was Year 1 sized. Their own stage stands in when the deck does
   * not say.
   */
  const deckHint = {
    keyStage: detail.deck.keyStage || hint.keyStage,
    gradeName: detail.deck.yearGroup || hint.gradeName,
  };
  const deckStage = keyStageSlug(deckHint);

  /*
   * Above the finished branch, because that screen wants them too (#1058): it carries the
   * deck's tone and its header now, not just the card screen.
   */
  const theme = subjectTheme(detail.deck.subject);
  const SubjectIcon = theme.Icon;
  const stars = answers.filter((a) => a.known).length;

  const subjectName = detail.deck.subject || 'Revision';
  const stageShort = shortKeyStage(detail.deck.keyStage);
  const stageYears = yearsForKeyStage(detail.deck.keyStage);

  if (finished) {
    const known = result?.known ?? answers.filter((a) => a.known).length;
    return (
      /*
       * The **deck's** key stage, not the learner's (#1056).
       *
       * Everything sized per key stage on this screen keys off this attribute, and this screen
       * was still reading the profile — so a Year 2 account finishing a KS3 deck got the KS1
       * box around a KS3 result. The card screen was fixed in #1029; this one was missed.
       */
      <div
        className={styles.page}
        {...bandAttribute(band)}
        {...stageAttribute(deckHint)}
        /*
         * `data-tone` was on the card screen and not on this one (#1058).
         *
         * Every themed colour on this page reads `--fc-theme`, which is set by that attribute —
         * so without it the whole finished screen fell back to the generic purple while the
         * deck behind it had been chemistry pink the whole way through. It is the same deck;
         * it should be the same colour.
         */
        data-tone={theme.tone}
      >
        <Scene
          subject={detail.deck.subject}
          band={band}
          early={early}
          image={sceneImage(deckStage, detail.deck.subject)}
        />
        {/*
          The same header as every card before it (#1058). The finished screen had none — no way
          back except the browser, and nothing saying which deck had just been finished.
        */}
        <header className={styles.studyBar}>
          <Link to="/flashcards" className={styles.backRound} aria-label="Back to decks">
            <IoArrowBack aria-hidden />
          </Link>

          <span className={styles.subjectChip}>
            <SubjectIcon aria-hidden />
            <span>{subjectName} Flashcards</span>
          </span>

          {stageShort ? (
            <span className={styles.stageBadge}>
              <strong>{stageShort}</strong>
              {stageYears ? <span className={styles.stageYears}>{stageYears}</span> : null}
            </span>
          ) : null}
        </header>

        <div className={styles.done}>
          {early ? <Celebration stars={known} total={answers.length} /> : null}

          {/*
            Three endings, one per band (#1091) — the same three treatments the scene, the type
            sizes and the XP pills already use. A six-year-old gets a star and "You did it!";
            somebody revising for a GCSE gets a tick and "Revision complete". The words get
            quieter as the learner gets older, which is the premise of this whole screen.

            Icons rather than emoji: the rest of this feature draws with `react-icons`, they take
            the subject's colour, and they keep the source ASCII.
          */}
          {/*
            Keyed on the **deck's** key stage, not `band`/`early` (#1091).

            Those two are computed from the learner's own profile at mount, so a Year 2 account
            finishing a GCSE deck was still being told "You did it!" with a star. Everything
            per-stage on this screen follows the deck — see `deckStage` above — and the words it
            chooses to end on are no different. A test caught this before it shipped.
          */}
          {/*
            An emoji, not a line icon (#1102).

            The flat monochrome glyph was the one cold thing on a screen whose whole job is to
            feel like an ending. These carry their own colour, which is the point of them.
          */}
          <span className={cx(styles.doneMark, styles[`tone-${theme.tone}`])} aria-hidden>
            {deckStage === 'ks1' ? '🌟' : deckStage === 'ks2' ? '🎉' : '✅'}
          </span>

          {/* The unit, not the deck title: it is what these cards actually covered. */}
          {detail.deck.unit ? <p className={styles.doneUnit}>{detail.deck.unit}</p> : null}

          <p className={styles.doneTitle}>
            {deckStage === 'ks1'
              ? 'You did it!'
              : deckStage === 'ks2'
                ? 'Great work!'
                : 'Revision complete'}
          </p>

          <p className={styles.score}>
            {known} / {answers.length}
          </p>

          <p className={styles.doneLine}>
            {known === answers.length
              ? `All ${answers.length} ${answers.length === 1 ? 'card' : 'cards'} correct`
              : `${known} of ${answers.length} correct — the rest come back sooner`}
          </p>

          {/*
            Something to look at (#1102).

            A clean sweep is the moment worth marking, so it gets a row of its own — and only
            then. A badge that appears whatever the score congratulates a learner for nothing and
            stops meaning anything by the second deck.
          */}
          {known === answers.length ? (
            <p className={styles.doneBadge}>
              <span aria-hidden>{deckStage === 'ks1' ? '🏅' : deckStage === 'ks2' ? '🔥' : '📈'}</span>
              {deckStage === 'ks1'
                ? 'Every card right'
                : deckStage === 'ks2'
                  ? 'Full marks — clean sweep'
                  : 'Clean sweep. This unit is ready.'}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-amber-700">
              {error}
            </p>
          ) : null}
          <div className={styles.grade}>
            <Button
              type="button"
              variant="secondary"
              leadingIcon={<IoRefresh aria-hidden />}
              onClick={() => restart(order)}
            >
              Go again
            </Button>
            <ButtonLink to="/flashcards">Back to decks</ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  /*
   * The explanation under the answer (#1037).
   *
   * `detail` is what the engine now writes for this moment. Every card in the seeded pool
   * predates the field, so `hint` stands in where there is one — it was written to help a
   * learner who is stuck, which is close enough to be worth showing rather than leaving the
   * answer side as one word on an empty field.
   */
  const bullets = (card?.detail ?? []).map((line) => line.trim()).filter(Boolean);
  /*
   * A card from the seeded pool has no bullets — it was written before the field existed — so
   * its `hint` stands in as a single point. Better than an answer alone on an empty field, and
   * it was written to help a learner who is stuck, which is the same moment.
   */
  const explanation = bullets.length ? bullets : [(card?.hint ?? '').trim()].filter(Boolean);

  /*
   * The picture beside the answer, best first (#1037).
   *
   * The card's own emoji is what the model chose *for this answer* — a cake for fractions of a
   * cake — so it beats the right tile's emoji, and both beat the subject emblem, which is the
   * same calculator on every maths card and tells a learner nothing.
   */
  const answerEmoji = (card?.icon ?? '').trim() || tiles.find((tile) => tile.correct)?.icon?.trim() || '';

  /* Read aloud takes the explanation with it: it is part of the answer now, not decoration. */
  const spoken = flipped ? [card?.answer, ...explanation].filter(Boolean).join('. ') : card?.question;

  return (
    /*
     * `data-tone` themes the whole screen, not just the icon (#986). The mock-ups are not a white
     * card with a coloured badge on it — the card's border, the Question pill, the progress pips
     * and the Knew it button are all the subject's colour, and that is what makes a maths deck
     * and a science deck feel like different places rather than the same page relabelled.
     */
    // `data-stage` as well as the band (#1029). It was on the loading, error and finished
    // screens but not on this one — the only screen with a card on it — so the key-stage type
    // sizes never applied to the question they were written for.
    <div
      className={styles.page}
      {...bandAttribute(band)}
      {...stageAttribute(deckHint)}
      data-early={early ? 'true' : undefined}
      data-tone={theme.tone}
    >
      {/*
        The world the deck is studied in (#972, #982): sky, hills and the subject's own props at
        KS1 to Year 7, a faded emblem at KS3, a tint at GCSE. Drawn, decorative, behind everything.
      */}
      <Scene
          subject={detail.deck.subject}
          band={band}
          early={early}
          image={sceneImage(deckStage, detail.deck.subject)}
        />

      {/* The header the mock-ups draw: where you came from, what this is, and how you are doing. */}
      <header className={styles.studyBar}>
        <Link to="/flashcards" className={styles.backRound} aria-label="Back to decks">
          <IoArrowBack aria-hidden />
        </Link>

        <span className={styles.subjectChip}>
          <SubjectIcon aria-hidden />
          <span>{subjectName} Flashcards</span>
        </span>

        {stageShort ? (
          <span className={styles.stageBadge}>
            <strong>{stageShort}</strong>
            {stageYears ? <span className={styles.stageYears}>{stageYears}</span> : null}
          </span>
        ) : null}

        {/*
          Everything below sits on a **second row** (#1029). The bar was the back arrow, the
          subject, the key stage, two tallies and three round buttons on one line, which is five
          groups competing for one line at every width.
        */}
        <div className={styles.studyBarSecond}>
        {/*
          XP and the streak, as the mock-ups put them. Primary only (#1029): this was gated on
          the band, and KS3 is still the "playful" band, so a Year 8 got XP pills over her
          revision. An exam year already has both in the site nav anyway.
        */}
        {deckStage === 'ks1' || deckStage === 'ks2' ? (
          <div className={styles.tallies}>
            <span className={styles.tally}>
              <IoStar aria-hidden className={styles.spark} />
              XP: {xp ?? 0}
            </span>
            <span className={styles.tally}>
              <IoFlame aria-hidden className={styles.flame} />
              Streak: {streak}
            </span>
          </div>
        ) : null}

        <div className={styles.studyActions}>
          {early ? (
            <span key={stars} className={cx(juniorStyles.starCount, stars > 0 && juniorStyles.bump)} aria-label={`${stars} ${stars === 1 ? 'star' : 'stars'}`}>
              <span aria-hidden className={juniorStyles.starIcon}>
                ⭐
              </span>
              {stars}
            </span>
          ) : null}
          {/*
            Read Aloud, on the speaker (#1037). It used to be a wide button under the card, which
            is space the card wants and a long way from everything else that acts on the card.
            Every key stage gets it, not only the youngest — a GCSE learner revising vocabulary
            wants to hear it too.
          */}
          {readAloud.supported ? (
            <button
              type="button"
              className={cx(styles.iconAction, readAloud.speaking && styles.iconActionOn)}
              aria-pressed={readAloud.speaking}
              aria-label={readAloud.speaking ? 'Stop reading' : 'Read this card aloud'}
              title="Read aloud"
              onClick={() => (readAloud.speaking ? readAloud.stop() : readAloud.speak(spoken ?? ''))}
            >
              {readAloud.speaking ? <IoVolumeHigh aria-hidden /> : <IoVolumeHighOutline aria-hidden />}
            </button>
          ) : null}
          {/*
            The sound-effects mute keeps its job and loses its speaker: two speakers side by side,
            one meaning "speak this" and one meaning "stop the bleeps", is a coin toss.
          */}
          {early ? (
            <button
              type="button"
              className={juniorStyles.soundToggle}
              aria-pressed={!sound.muted}
              aria-label={sound.muted ? 'Turn sound effects on' : 'Turn sound effects off'}
              title={sound.muted ? 'Sound effects off' : 'Sound effects on'}
              onClick={() => sound.setMuted(!sound.muted)}
            >
              {sound.muted ? <IoMusicalNotesOutline aria-hidden /> : <IoMusicalNotes aria-hidden />}
            </button>
          ) : null}
          <button
            type="button"
            className={styles.iconAction}
            aria-label="Shuffle the deck and restart"
            title="Shuffle"
            disabled={cards.length < 2}
            onClick={() => restart(shuffled(detail.cards.length))}
          >
            <IoShuffle aria-hidden />
          </button>
        </div>
        </div>
      </header>

      {/*
        One pip per card, filled as they go (#986). A bar says "about two thirds"; ten pips say
        "four of ten, six to go" — which is the question a child actually has, and the reason the
        count is spelled out beside it rather than left to be read off the bar.
      */}
      <div className={styles.progressRow}>
        <span className={styles.progressLabel}>
          Card {index + 1} of {cards.length}
        </span>
        <ol className={styles.pips} aria-hidden>
          {cards.map((pip, position) => (
            <li key={pip.id} className={cx(styles.pip, position <= index && styles.pipOn)} />
          ))}
        </ol>
      </div>

      <div className={styles.stage}>
        {early && pops > 0 ? (
          <span key={pops} className={juniorStyles.starPop} aria-hidden>
            ⭐
          </span>
        ) : null}

        <button
          type="button"
          className={cx(styles.step, styles.stepBack)}
          aria-label="Previous card"
          disabled={index === 0}
          onClick={() => {
            setIndex((i) => Math.max(0, i - 1));
            setFlipped(false);
      setPicked(null);
          }}
        >
          <IoChevronBack aria-hidden />
        </button>

        <CardShell
          className={`${styles.card} ${flipped ? styles.flipped : ''}`}
          /*
            Never a button now (#1037). The grading lives on the back of the card, and a flip
            card keeps *both* faces in the DOM at all times — so a card that was a button would
            have those two buttons inside it whether or not it is currently turned over, which
            is not something a browser or a screen reader can make sense of.
            `CardShell` renders a plain `div` when it has nothing to click. Turning the card over
            is the explicit button on the front, or Space.
          */
          onFlip={undefined}
          label={flipped ? 'Show the question' : 'Show the answer'}
        >
          <div className={styles.inner}>
            <div className={styles.face}>
              <span className={styles.faceLabel}>Question</span>
              {/*
                A long question steps down a size rather than overflowing (#1029). 72 characters
                is about where a KS1 card stops fitting in one screenful of very large type.
              */}
              <span className={styles.faceText} data-long={(card?.question?.length ?? 0) > 72 ? 'true' : undefined}>
                {card?.question}
              </span>
              {/*
                The picture the card was written with, drawn from its numbers (#911). A card
                asking "how many stars?" has no answer without it, which is why the engine
                refuses to write one it cannot draw — this is where the stars appear.
              */}
              <VisualFigure
                visual={visualFromPayload(card?.visual as VisualPayload | null)}
                playful={band === 'playful'}
                className={styles.cardVisual}
              />
              {card?.hint && !tiles.length ? (
                <span className={styles.cardHint}>{card.hint}</span>
              ) : null}
              {tiles.length ? (
                <AnswerTiles
                  options={tiles}
                  picked={picked}
                  playful={band === 'playful'}
                  onPick={(index) => {
                    setPicked(index);
                    setFlipped(true);
                  }}
                />
              ) : (
                <button type="button" className={styles.reveal} onClick={() => setFlipped(true)}>
                  <IoHandLeftOutline aria-hidden /> Show the answer
                </button>
              )}
              <FaceMarks Icon={SubjectIcon} tone={theme.tone} />
            </div>
            {/*
              The answer side, which used to be the word "Answer" and one more word on an empty
              white field (#1037). It now carries the three things a learner wants at the moment
              they turn a card over: what it was, why it was, and the decision.

              The picture is on the left and the words on the right, on every card (#1112) —
              see the note in the stylesheet for why it no longer alternates. It is first in the
              DOM as well as first on screen, so a screen reader and the eye meet the card in the
              same order.
            */}
            <div className={`${styles.face} ${styles.back}`}>
              {/*
                The picture beside the answer. The card's own drawing where it has one — the same
                numbers the front was drawn from — otherwise the right tile's emoji, otherwise the
                subject's emblem. Decorative in every case: everything it says, the words say.
              */}
              <div className={styles.answerFigure} aria-hidden>
                {answerEmoji ? (
                  <span className={styles.answerEmoji}>{answerEmoji}</span>
                ) : card?.visual ? (
                  <VisualFigure
                    visual={visualFromPayload(card.visual as VisualPayload | null)}
                    playful={band === 'playful'}
                    className={styles.answerVisual}
                  />
                ) : (
                  <span className={cx(styles.answerEmblem, styles[`tone-${theme.tone}`])}>
                    <SubjectIcon />
                  </span>
                )}
              </div>

              <div className={styles.answerBody}>
                <span className={`${styles.faceLabel} ${styles.faceLabelBack}`}>Answer</span>
                <span
                  className={styles.faceText}
                  data-long={(card?.answer?.length ?? 0) > 72 ? 'true' : undefined}
                >
                  {card?.answer}
                </span>
                {/*
                  Bullets, not a paragraph (#1037). The first version of this shipped as prose
                  and read as a wall of text on a card a seven-year-old had just turned over.
                */}
                {explanation.length ? (
                  <ul className={styles.answerDetail}>
                    {explanation.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                ) : null}
              </div>


              {/*
                Grading, on the card (#1037). It was a row under the card, which is both the
                space the card wanted and the wrong place: the decision is made looking at the
                answer, so the buttons belong beside it.
              */}
              <div className={styles.gradeOnCard}>
                <button
                  type="button"
                  className={`${styles.gradeButton} ${styles.again}`}
                  disabled={!flipped || saving}
                  onClick={() => grade(false)}
                >
                  <span className={styles.gradeMark} aria-hidden>
                    <IoCloseCircle />
                  </span>
                  Didn&rsquo;t know
                </button>
                <button
                  type="button"
                  className={`${styles.gradeButton} ${styles.gotIt}`}
                  disabled={!flipped || saving}
                  onClick={() => grade(true)}
                >
                  <span className={styles.gradeMark} aria-hidden>
                    <IoCheckmarkCircle />
                  </span>
                  {band === 'playful' ? 'Knew it!' : 'Knew it'}
                </button>
              </div>

              <FaceMarks Icon={SubjectIcon} tone={theme.tone} />
            </div>
          </div>
        </CardShell>

        <button
          type="button"
          className={cx(styles.step, styles.stepNext)}
          aria-label="Next card"
          disabled={index >= cards.length - 1}
          onClick={() => {
            setIndex((i) => Math.min(cards.length - 1, i + 1));
            setFlipped(false);
      setPicked(null);
          }}
        >
          <IoChevronForward aria-hidden />
        </button>

        {/*
          Nothing below the card any more (#1037). Read Aloud has moved onto the header's
          speaker and the two grade buttons onto the back of the card, which is where the
          decision is actually made — and the height they were using has gone to the card.
        */}
      </div>
    </div>
  );
}
