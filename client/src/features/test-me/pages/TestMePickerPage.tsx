import { useEffect, useState } from 'react';
import {
  IoArrowForwardOutline,
  IoFlashOutline,
  IoLeafOutline,
  IoLocateOutline,
  IoSparklesOutline,
  IoStarOutline,
  IoTimerOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '../../../ui/Badge/Badge';
import { cx } from '../../../ui/cx';
import { Button } from '../../../ui/Button/Button';
import { Card } from '../../../ui/Card/Card';
import { TopicPicker } from '../../../ui/TopicPicker';
import { EmptyState } from '../../../ui/EmptyState/EmptyState';
import { ReassuranceCard } from '../../../ui/ReassuranceCard/ReassuranceCard';
import { Scene } from '../../../ui/LearningScene/Scene';
import { SegmentedChoice } from '../../../ui/SegmentedChoice/SegmentedChoice';
import { SkeletonText } from '../../../ui/Skeleton/Skeleton';
import { Toggle } from '../../../ui/Toggle/Toggle';
import { ToolBanner } from '../../../ui/ToolBanner';
import { useSubjectLock } from '../../../core/features';
import { useSession } from '../../../core/session';
import { useLearningBand } from '../../../core/keyStage/useLearningBand';
import { getProfile } from '../../../utils/profile';
import { describeError, getHistory, getWeakTopics, startSession } from '../api';
import styles from '../components/TestMe.module.css';
import { type HistoryItem, type PickerState, type WeakTopic } from '../types';
import { missingForATest, pickerFromUrl } from '../pickerFromUrl';
import { TileIcon } from '../components/TileIcon';


const COUNTS = [
  {
    value: '5' as const,
    label: 'Quick',
    description: '5 questions · About 3 minutes',
    tone: 'amber' as const,
    icon: <TileIcon tone="amber"><IoFlashOutline /></TileIcon>,
  },
  {
    value: '10' as const,
    label: 'Full',
    description: '10 questions · About 6 minutes',
    tone: 'rose' as const,
    icon: <TileIcon tone="rose"><IoLocateOutline /></TileIcon>,
  },
];

/** The same green / blue / amber the Worksheet Builder uses, so difficulty reads the same way. */
const DIFFICULTIES = [
  {
    value: 'foundation' as const,
    label: 'Easy',
    description: 'Build confidence',
    tone: 'green' as const,
    icon: <TileIcon tone="green"><IoLeafOutline /></TileIcon>,
  },
  {
    value: 'mixed' as const,
    label: 'Medium',
    description: 'The usual level',
    tone: 'blue' as const,
    icon: <TileIcon tone="blue"><IoStarOutline /></TileIcon>,
  },
  {
    value: 'higher' as const,
    label: 'Hard',
    description: 'Stretch yourself',
    tone: 'amber' as const,
    icon: <TileIcon tone="amber"><IoTrophyOutline /></TileIcon>,
  },
];

/** A numbered step, the way the client's design heads each card. */
function StepHeading({ number, title }: { number: number; title: string }) {
  return (
    <span className={styles.stepHeading}>
      <span className={cx(styles.stepNumber, number === 2 && styles.stepNumberTwo)} aria-hidden>
        {number}
      </span>
      {title}
    </span>
  );
}

export default function TestMePickerPage() {
  // One Subject is bought for a subject, so the others are not choices here (#562).
  const subjectLock = useSubjectLock();
  const navigate = useNavigate();
  const { user } = useSession();
  const learnerId = user?.id;
  const [params] = useSearchParams();
  // A results page can send the learner back into weakness mode, and Revision Roulette sends the
  // topic it landed on (#269). Either way the picker opens on what was asked for.
  const profile = (getProfile() || {}) as { keyStage?: string; yearGroupName?: string };
  const [picker, setPicker] = useState<PickerState>(() =>
    // The roulette leaves out anything it has nothing for, and it can spin without a year group.
    // The learner's own profile fills those gaps, or a test cannot be asked for at all (#282).
    pickerFromUrl(params, { keyStage: profile.keyStage, yearGroup: profile.yearGroupName }),
  );
  // Derived, not remembered: the note belongs to the spun topic, so choosing a different one
  // takes it away without anything having to clear a flag.
  const spun = Number(params.get('topicId')) || null;
  const fromSpin = spun !== null && picker.curriculum.topicId === spun;
  const [weak, setWeak] = useState<WeakTopic[] | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  /*
   * "A test needs a year and a subject" belongs on the picker, not in a card under the Start
   * button (#981). The card keeps what it is for: the engine failing, and the weak-areas mode
   * having nothing to offer yet — neither of which is a field anybody can fill in.
   */
  const [fieldError, setFieldError] = useState('');
  // The subject they have picked decides the world; their own year is the fallback while
  // the picker is still empty.
  const { band, early, attrs } = useLearningBand({
    keyStage: picker.labels?.keyStage,
    gradeName: picker.labels?.yearGroup,
  });

  useEffect(() => {
    setPicker(pickerFromUrl(params, { keyStage: profile.keyStage, yearGroup: profile.yearGroupName }));
    setError(null);
    setWeak(null);
    setHistory([]);
    getWeakTopics()
      .then((response) => setWeak(response.items))
      .catch(() => setWeak([]));
    getHistory(3)
      .then((response) => setHistory(response.items.filter((item) => item.status === 'complete')))
      .catch(() => setHistory([]));
  }, [learnerId]);

  // Everything a test needs, not just a topic: a request short of the rest used to reach the
  // engine and come back as a bare 422 the learner could do nothing with (#282).
  const missing = missingForATest(picker);
  const ready = picker.mode === 'weaknesses'
    ? (weak?.length ?? 0) > 0
    : missing.length === 0;

  const start = async () => {
    setError(null);
    setFieldError('');
    if (!ready) {
      if (picker.mode === 'weaknesses') {
        setError({
          title: 'Nothing to test yet',
          message: 'Answer a few questions first and your weak spots will show up here.',
        });
      } else {
        setFieldError(`A test needs ${missing.join(', ')}.`);
      }
      return;
    }
    setStarting(true);
    try {
      const session = await startSession(picker);
      navigate(`/test-me/${session.id}${picker.timed ? '' : '?timer=off'}`);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className={styles.page} {...attrs}>
      {/* The world this screen sits in (#982): the same sky, hills and subject props the
          flashcards deck gets — drawn, decorative, and behind everything. */}
      <Scene subject={picker.labels?.subject} band={band} early={early} />

      {/* Pictured banner with clear left panel for type (#477). */}
      <ToolBanner
        className={styles.pickerBanner}
        backTo="/tools"
        title={(
          <>
            Test Me in
            {' '}
            <span className={styles.titleNumber}>5</span>
          </>
        )}
        subtitle="Five quick questions, marked as you go. Pick a topic or let us help you find your weak spots."
        image="/images/tools/test-me-5-new-bnr.png"
        clearCopy
      />

      <div className={styles.layout}>
        <div className={styles.main}>
          <Card padding="lg" className={styles.stepCard}>
            {/*
              One question, asked the way the other tools ask it (#1106).

              This used to open on "What shall we test?" — a mode toggle, a weak-spots shortcut, a
              row of recently used topics and a search box, all before the first dropdown. Four
              ways to say the same thing, stacked. It is the three columns now: key stage and
              year, subject, then unit and topic.
            */}
            {picker.mode === 'topic' ? (
              <>
                {fromSpin && (
                  <p className={styles.fromSpin}>
                    <Badge tone="violet">From your spin</Badge>
                    {' '}Revision Roulette picked this topic. Change it below if you would rather
                    something else.
                  </p>
                )}
                <TopicPicker
                  value={picker.curriculum}
                  labels={picker.labels}
                  locked={subjectLock.locked}
                  lockedHint={subjectLock.lockedHint}
                  error={fieldError}
                  learnerDefaults={{ keyStage: profile.keyStage, yearGroup: profile.yearGroupName }}
                  onChange={(curriculum, labels) => {
                    setFieldError('');
                    setPicker((current) => ({ ...current, curriculum, labels }));
                  }}
                />
              </>
            ) : (
              /*
               * Weak spots, reached only by `?mode=weaknesses` now that the chooser is gone.
               * The results page links here that way (#269), so the mode still has to work —
               * dropping it would have turned a working link into a silent topic test.
               */
              <>
                <p className={styles.fromSpin}>
                  <Badge tone="violet">Your weak spots</Badge>
                  {' '}These questions come from the topics you keep getting wrong.
                </p>
                {weak === null ? (
                  <SkeletonText lines={3} />
                ) : weak.length === 0 ? (
                  <EmptyState
                    title="No weak spots yet"
                    description="Answer a few questions and the topics you keep missing will collect here."
                    action={(
                      <Button
                        variant="secondary"
                        onClick={() => setPicker((current) => ({ ...current, mode: 'topic' }))}
                      >
                        Choose a topic instead
                      </Button>
                    )}
                  />
                ) : (
                  <ul className={styles.weakList}>
                    {weak.map((topic) => (
                      <li key={topic.topicId} className={styles.weakItem}>
                        <span className={styles.weakName}>
                          {topic.topicName || `Topic ${topic.topicId}`}
                        </span>
                        <Badge tone={topic.accuracy < 0.4 ? 'danger' : 'warn'}>
                          {`${Math.round(topic.accuracy * 100)}% right`}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </Card>

          <Card padding="lg" className={styles.stepCard}>
            <SegmentedChoice
              label={<StepHeading number={2} title="Choose your test" />}
              hint="Select how many questions you'd like. You can add a timer if you want."
              options={COUNTS}
              value={String(picker.count)}
              columns={2}
              onChange={(value) => setPicker((current) => ({ ...current, count: Number(value) }))}
            />
            <SegmentedChoice
              label="Difficulty level"
              hint="Choose how hard the questions should be."
              options={DIFFICULTIES}
              value={picker.difficulty}
              columns={3}
              onChange={(difficulty) => setPicker((current) => ({ ...current, difficulty }))}
            />
            <div className={styles.timerRow}>
              <TileIcon tone="violet"><IoTimerOutline /></TileIcon>
              <Toggle
                className={styles.timerToggle}
                label="Countdown on each question"
                hint="A minute per question. Whatever is in the box when time runs out is submitted."
                checked={picker.timed}
                onChange={(timed) => setPicker((current) => ({ ...current, timed }))}
              />
            </div>
          </Card>

          {error && (
            <EmptyState tone="error" title={error.title} description={error.message} />
          )}

          <div className={styles.actions}>
            <Button
              size="lg"
              className={styles.cta}
              leadingIcon={starting ? undefined : <IoSparklesOutline />}
              trailingIcon={starting ? undefined : <IoArrowForwardOutline />}
              loading={starting}
              onClick={() => void start()}
            >
              {starting ? 'Writing your questions…' : 'Start the test'}
            </Button>
          </div>
        </div>

        <aside className={styles.rail}>
          <ReassuranceCard
            className={styles.tipsCard}
            icon={<IoTrophyOutline />}
            title="Quick practice, real progress"
            description="No waiting for a score at the end."
            points={[
              'Questions come from the Resourceful Learning curriculum',
              'Every answer is checked and explained',
              'Helps you find and fix your weak spots',
            ]}
            tagline={<span className={styles.enough}>Five minutes is enough!</span>}
          />

          {history.length > 0 && (
            <Card padding="md" className={styles.historyCard}>
              <h2 className={styles.railTitle}>Your last tests</h2>
              <ul className={styles.historyList}>
                {history.map((item) => (
                  <li key={item.id}>
                    <Link to={`/test-me/${item.id}/results`} className={styles.historyLink}>
                      <span className={styles.historyTopic}>
                        {item.topic || (item.mode === 'weaknesses' ? 'Weak spots' : 'Test')}
                      </span>
                      <Badge tone={item.score === item.total ? 'success' : 'neutral'}>
                        {`${item.score}/${item.total}`}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
