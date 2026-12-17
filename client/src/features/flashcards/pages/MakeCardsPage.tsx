import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IoBookOutline,
  IoBrushOutline,
  IoCheckmark,
  IoCheckmarkCircleOutline,
  IoCheckmarkDoneOutline,
  IoLayersOutline,
  IoSparklesOutline,
} from 'react-icons/io5';
import type { CurriculumLabels, CurriculumValue } from '../../../core/curriculum';
import { useSubjectLock } from '../../../core/features';
import { bandAttribute, keyStageBand } from '../../../core/keyStage/band';
import { Button, Card, cx } from '../../../ui';
import { ToolBanner } from '../../../ui/ToolBanner';
import { generateFlashcardDeck } from '../../../utils/api.js';
import { getProfile } from '../../../utils/profile';
import { TopicPicker } from '../../../ui/TopicPicker';
import { HowManyCards, suggestedFor } from '../components/HowManyCards';
import styles from '../MakeCards.module.css';

/*
 * One screen (#1020).
 *
 * Three questions on three screens became two, and is now one. A stepper over a single step is a
 * progress bar with one state, so that goes too, and with it the query parameter that remembered
 * where you were.
 */

/**
 * What the generator is doing while the learner waits.
 *
 * A cold topic is written synchronously, which takes several seconds — long enough that a button
 * reading "Writing your cards…" looks like a page that has stopped. Naming the stage is the
 * difference between waiting and wondering.
 */
/*
 * Four steps, in the reference's words (#1092).
 *
 * It was five, and the fifth — "Almost there" — named no work. A step a learner cannot picture
 * is a step that tells them nothing, and "almost there" is the one claim here that would be a
 * guess: these advance on a timer, so the screen must never imply it knows how close the answer
 * is.
 */
const STAGES = [
  { key: 'plan', label: 'Plan the deck', icon: <IoBookOutline />, detail: 'Reading what this topic covers in the year you chose.' },
  { key: 'write', label: 'Write the cards', icon: <IoBrushOutline />, detail: 'A question on the front, the answer on the back.' },
  { key: 'pictures', label: 'Add pictures', icon: <IoLayersOutline />, detail: 'Adding pictures where they help explain an idea.' },
  { key: 'check', label: 'Check the cards', icon: <IoCheckmarkDoneOutline />, detail: 'Dropping any that answer themselves or read too old.' },
];

/**
 * The generating screen, in the Worksheet Builder's shape (#981).
 *
 * Named steps with ticks, not one line of changing text: a learner waiting ten seconds wants to
 * know the thing is working and roughly how far along it is. The steps advance on a timer rather
 * than on server events — a deck is one request, and the engine reports nothing until it answers —
 * so the bar travels rather than filling. A bar claiming 60% would be a lie told to a child; a
 * list of what is being done is true whichever step it is really on.
 */
function Writing({
  keyStage,
  subject,
  band,
}: {
  keyStage?: string;
  subject?: string;
  band: string;
}) {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(
      () => setStage((current) => Math.min(current + 1, STAGES.length - 1)),
      2800,
    );
    return () => window.clearInterval(timer);
  }, []);

  const now = STAGES[stage]!;

  return (
    <Card className={styles.stepCard}>
      <div className={styles.makingHead}>
        <span className={styles.makingIcon} aria-hidden>
          <IoSparklesOutline />
        </span>
        <div>
          <h2 className={styles.stepTitle}>
            {band === 'playful' ? 'Making your flashcards' : 'Creating your flashcards'}
          </h2>
          {/*
            Name the deck being written (#1092). It said "A deck for {topic}" — the topic is
            optional, so on a whole-unit deck that read "A deck for your topic", which names
            nothing. The key stage and the subject are always there.
          */}
          <p className={styles.stepBlurb}>
            {[keyStage, subject].filter(Boolean).length
              ? `Your ${[keyStage, subject].filter(Boolean).join(' ')} deck is taking shape.`
              : 'Your deck is taking shape.'}
          </p>
        </div>
      </div>

      <ol className={styles.steps}>
        {STAGES.map((step, index) => {
          const done = index < stage;
          const current = index === stage;
          return (
            <li
              key={step.key}
              className={cx(styles.step, done && styles.stepDone, current && styles.stepNow)}
              aria-current={current ? 'step' : undefined}
            >
              <span className={styles.stepMark} aria-hidden>
                {done ? <IoCheckmark /> : step.icon}
              </span>
              <span className={styles.stepLabel}>{step.label}</span>
            </li>
          );
        })}
      </ol>

      <div className={styles.progress} role="status" aria-live="polite">
        <div className={styles.progressTrack}>
          <div className={styles.progressFill} />
        </div>
        <p className={styles.progressStage}>
          <strong>{now.label}</strong>
          <span className={styles.progressDetail}>{now.detail}</span>
        </p>
      </div>
    </Card>
  );
}

/**
 * Choosing what to make cards about (#129, #937, #971).
 *
 * The same shape as Worksheet Builder and Test Me, on purpose: a learner picks their place in the
 * curriculum and the tool writes for it. It asks in three steps rather than one long scroll —
 * topic, then what kind of cards, then a look at the choices — because the screen asked for the
 * same amount as the builder and felt twice the size without the stepper to say where you were.
 *
 * The curriculum is the **Resource Hub's**, through the shared `CurriculumPicker` (#937), so the
 * years, subjects and topics are the ones every other tool lists. The server looks the names up in
 * the mirror and sends the engine those — see `curriculum.ts` there.
 */
export default function MakeCardsPage() {
  const navigate = useNavigate();
  // One Subject is bought for a subject, so the others are not choices here (#562).
  const subjectLock = useSubjectLock();
  const [curriculum, setCurriculum] = useState<CurriculumValue>({});
  const [labels, setLabels] = useState<CurriculumLabels>({});
  /*
   * Still sent, no longer asked (#1008). The engine takes both and the defaults are what almost
   * everybody wanted anyway; dropping them from the request instead would have been a change to
   * what gets written, not just to what gets asked.
   */
  const style = 'mixed';
  const difficulty = 'mixed';
  const profile = useMemo(
    () => (getProfile() || {}) as { keyStage?: string; yearGroupName?: string },
    [],
  );
  const band = keyStageBand({ keyStage: profile.keyStage, gradeName: profile.yearGroupName });

  /*
   * Opens on the size we would suggest, not on a fixed twelve: a chip reading "suggested 8 cards"
   * above a selected 12 was the form disagreeing with itself.
   *
   * The suggestion follows the year the learner **picked**, not the year on their profile. A
   * teacher making cards for Year 2 should be offered a Year 2 sized deck, and this form knows
   * which year the deck is for the moment the topic is chosen.
   */
  const [count, setCount] = useState('12');
  // Once they choose a size themselves, nothing moves it again.
  const [sizeChosen, setSizeChosen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /*
   * A step refused for something unanswered goes on the picker; the card below keeps what it is
   * for, which is the engine failing to write the cards (#981).
   */
  const [fieldError, setFieldError] = useState('');




  /*
   * Enough to write a deck: a key stage and a **unit**. The topic is optional (#1020) — without
   * one the cards cover the whole unit, which is what somebody who wants "fractions" meant.
   */
  const ready = Boolean(curriculum.keyStage && (curriculum.unitId || curriculum.topicId));

  /** The band of the deck being made — the picked year if there is one, else the learner's own. */
  const deckBand = keyStageBand({
    keyStage: curriculum.keyStage ?? profile.keyStage,
    gradeName: labels.yearGroup ?? profile.yearGroupName,
  });

  useEffect(() => {
    if (sizeChosen) return;
    setCount(suggestedFor(deckBand === 'playful'));
  }, [deckBand, sizeChosen]);

  async function make() {
    if (!ready) {
      setFieldError('Choose a unit to carry on.');
      return;
    }
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const body = {
        // Only when there is one: without it the engine writes for the whole unit (#1020).
        ...(curriculum.topicId ? { topicId: curriculum.topicId } : {}),
        unitId: curriculum.unitId,
        keyStage: curriculum.keyStage,
        yearGroup: curriculum.yearGroup,
        count: Number.parseInt(count, 10),
        difficulty,
        style,
      };
      const result = await generateFlashcardDeck(body);
      navigate(`/flashcards/${result?.deck?.id}`);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'We could not write those cards just now. Try again.',
      );
      setBusy(false);
    }
  }

  /** What the learner has chosen so far, for the rail beside the form. */
  const choices: { term: string; value: string }[] = [
    { term: 'Year', value: [labels.keyStage, labels.yearGroup].filter(Boolean).join(' · ') || '—' },
    { term: 'Subject', value: labels.subject || '—' },
    { term: 'Unit', value: labels.unit || '—' },
    { term: 'Topic', value: labels.topic || (labels.unit ? 'The whole unit' : '—') },
    { term: 'How many', value: `${count} cards` },
  ];

  return (
    <div className={styles.page} {...bandAttribute(band)}>
      <ToolBanner
        className={styles.toolBanner}
        backTo="/flashcards"
        backLabel="Back to Flashcards"
        eyebrow="Flashcards"
        title="Make my"
        accent="cards"
        subtitle="Pick a topic and we will write the deck."
        image="/images/tools/flashcard-banner-ltst.png"
        clearCopy
      />

      <div className={styles.layout}>
        <div className={styles.main}>
          {busy ? (
            <Writing keyStage={labels.keyStage} subject={labels.subject} band={band} />
          ) : (
            <Card className={styles.stepCard}>
              <div className={styles.stepHead}>
                {/*
                  Say what the thing is, not what it is asking (#1055). "What are the cards
                  about?" asked a question the three panels under it already answer.
                */}
                <h2 className={styles.stepTitle}>Create flashcards</h2>
                <p className={styles.stepBlurb}>Choose what the cards cover, then how many.</p>
              </div>

              <TopicPicker
                value={curriculum}
                labels={labels}
                disabled={busy}
                locked={subjectLock.locked}
                lockedHint={subjectLock.lockedHint}
                error={fieldError}
                learnerDefaults={{ keyStage: profile.keyStage, yearGroup: profile.yearGroupName }}
                onChange={(nextValue, nextLabels) => {
                  setFieldError('');
                  setCurriculum(nextValue);
                  setLabels(nextLabels);
                }}
              />

              <hr className={styles.divide} />

              <HowManyCards
                value={count}
                onChange={(next) => {
                  setSizeChosen(true);
                  setCount(next);
                }}
                yearLabel={labels.yearGroup || profile.yearGroupName}
                early={deckBand === 'playful'}
                disabled={busy}
              />
            </Card>
          )}

          {error && (
            <Card className={styles.errorBox}>
              <p role="alert" className={styles.errorMessage}>
                {error}
              </p>
            </Card>
          )}

          {!busy && (
            <div className={styles.nav}>
              {/* One screen, one button. It stays enabled and says why when it cannot run, so
                  the learner is told rather than left pressing a dead control (#981). */}
              <Button className={styles.cta} leadingIcon={<IoSparklesOutline />} onClick={make}>
                Make my cards
              </Button>
            </div>
          )}
        </div>

        <div className={styles.rail}>
          <Card className={styles.railCard}>
            <h2 className={styles.railTitle}>Your deck</h2>
            <dl className={styles.review}>
              {choices.map((choice) => (
                <div key={choice.term} className={styles.reviewRow}>
                  <dt>{choice.term}</dt>
                  <dd>{choice.value}</dd>
                </div>
              ))}
            </dl>
            <p className={styles.hint}>
              {ready
                ? `Cards for ${labels.topic || labels.unit}. Written once and kept, so coming back is instant.`
                : 'Choose a unit to get started.'}
            </p>
          </Card>

          <Card className={styles.railCard}>
            <h2 className={styles.railTitle}>What you get</h2>
            <ul className={styles.promises}>
              <li>
                <IoCheckmarkCircleOutline aria-hidden /> Written for the year you picked
              </li>
              <li>
                <IoCheckmarkCircleOutline aria-hidden /> Pictures drawn where a card needs one
              </li>
              <li>
                <IoCheckmarkCircleOutline aria-hidden /> The ones you miss come back sooner
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
