import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IoArrowBackOutline,
  IoChevronForward,
  IoPencilOutline,
  IoSettingsOutline,
} from 'react-icons/io5';
import { Link, useNavigate } from 'react-router-dom';
import { useLearningBand } from '../../../core/keyStage/useLearningBand';
import { Button, EmptyState, Scene } from '../../../ui';
import { describeError, getSpinHistory, spinRoulette } from '../api';
import { Confetti } from '../components/Confetti';
import { KeepGoing } from '../components/KeepGoing';
import { ResultCard } from '../components/ResultCard';
import { Wheel } from '../components/Wheel';
import styles from '../components/Roulette.module.css';
import { useRouletteDraft } from '../hooks/useRouletteDraft';
import type { RouletteResult, SpinHistoryItem } from '../types';
import { landingRotation, prefersReducedMotion, segmentIndexFor } from '../wheel';

function today(value?: string): boolean {
  if (!value) return false;
  const date = new Date(value);
  const now = new Date();
  return date.toDateString() === now.toDateString();
}

export default function RouletteSpinPage() {
  const { draft, setDraft } = useRouletteDraft();
  const navigate = useNavigate();
  const [result, setResult] = useState<RouletteResult | null>(null);
  const [landed, setLanded] = useState(false);
  const [spinning, setSpinning] = useState(true);
  const [rotation, setRotation] = useState(0);
  const [history, setHistory] = useState<SpinHistoryItem[]>([]);
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const instant = prefersReducedMotion();
  const turns = useRef(0);
  const settle = useRef(0);

  const spin = useCallback(async () => {
    setError(null);
    setLanded(false);
    setSpinning(true);
    setResult(null);
    try {
      const payload = await spinRoulette(draft);
      setResult(payload);
      setDraft((current) => ({
        ...current,
        seenTopicIds: [...new Set([...current.seenTopicIds, payload.topicId])].slice(-40),
      }));
      const index = segmentIndexFor(draft.segments, payload);
      turns.current += 1;
      setRotation(landingRotation(index, Math.max(draft.segments.length, 1), turns.current));
      if (instant) {
        setLanded(true);
        setSpinning(false);
      } else {
        // Belt and braces: a missed `transitionend` must not leave the learner watching a wheel.
        window.clearTimeout(settle.current);
        settle.current = window.setTimeout(() => {
          setLanded(true);
          setSpinning(false);
        }, 3600);
      }
    } catch (err) {
      setError(describeError(err));
      setSpinning(false);
    }
  }, [draft, instant, setDraft]);

  // One spin per visit; "Spin again" asks for another without leaving the page.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (draft.segments.length === 0) {
      navigate('/roulette', { replace: true });
      return;
    }
    void spin();
  }, [draft.segments.length, navigate, spin]);

  useEffect(() => () => window.clearTimeout(settle.current), []);

  // History feeds "Keep going" — spins today, XP earned and what came up lately.
  const refreshHistory = useCallback(() => {
    getSpinHistory(6)
      .then((payload) => setHistory(payload.items))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!landed) return;
    refreshHistory();
  }, [landed, refreshHistory]);

  const { band, early, attrs } = useLearningBand({
    keyStage: draft.keyStage,
    gradeName: draft.yearGroup,
  });
  const spinsToday = history.filter((item) => today(item.createdAt)).length;
  const xpEarned = history
    .filter((item) => item.status === 'completed' && today(item.createdAt))
    .reduce((total, item) => total + item.minutes, 0);

  const status = landed && result
    ? `Landed on ${result.topic}, ${result.subjectName}. ${result.task.kind}.`
    : 'Spinning… let us see what you will revise.';

  return (
    <div className={styles.spinPage} {...attrs}>
      {/* The world the wheel turns in (#982) — the subject it landed on once it has, the one
          they built the wheel from until then. */}
      <Scene subject={result?.subjectName ?? draft.segments[0]?.subjectName} band={band} early={early} />

      <Confetti active={landed && !instant} />

      {/* The tool's name down one side, the wheel in the middle, the way back into it down the
          other — the arrangement the team's design asks for (#304). */}
      <section className={styles.stage}>
        <Link to="/tools" className={styles.backLink}>
          <IoArrowBackOutline aria-hidden />
          Back to Tools &amp; Games
        </Link>
        <div className={styles.stageIntro}>
          <h1 className={styles.stageTitle}>Revision Roulette</h1>
          <p className={styles.stageLede}>
            Spin the wheel and let us pick a topic for you.
            <br />
            A fun way to revise across your subjects.
          </p>
        </div>

        <div className={styles.wheelStage}>
          <Wheel
            segments={draft.segments}
            rotation={rotation}
            instant={instant}
            onLanded={() => {
              setLanded(true);
              setSpinning(false);
            }}
          />
          <p className={styles.liveStatus} aria-live="polite">{status}</p>
          <button
            type="button"
            className={styles.spinWheelBtn}
            disabled={spinning}
            onClick={() => void spin()}
          >
            {spinning ? <span className={styles.spinner} aria-hidden /> : null}
            {spinning ? 'Spinning…' : 'Spin the Wheel'}
          </button>
          <p className={styles.stageHint}>Let&apos;s see what you&apos;ll revise!</p>
        </div>

        <div className={styles.stageAside}>
          <button
            type="button"
            className={styles.customise}
            onClick={() => navigate('/roulette/build')}
          >
            <span className={styles.customiseIcon} aria-hidden><IoSettingsOutline /></span>
            <span className={styles.customiseText}>
              <strong>Customise wheel</strong>
              <span>Choose subjects or change topics</span>
            </span>
            <IoChevronForward aria-hidden />
          </button>
        </div>
      </section>

      <div className={styles.spinBody}>
        {error && (
          <EmptyState
            tone="error"
            title={error.title}
            description={error.message}
            action={<Button variant="secondary" onClick={() => navigate('/roulette/build')}>Edit wheel</Button>}
            secondaryAction={<Button onClick={() => void spin()}>Try again</Button>}
          />
        )}

        {landed && result && (
          <>
            <ResultCard
              result={result}
              spinning={spinning}
              onSpinAgain={() => void spin()}
              onCompleted={refreshHistory}
            />
            <KeepGoing
              spinsToday={Math.max(spinsToday, turns.current)}
              xpEarned={xpEarned}
              recent={history.slice(0, 3)}
            />
          </>
        )}

        {!landed && !error && (
          <p className={styles.stageFoot}>
            <Link className={styles.editWheel} to="/roulette/build">
              <IoPencilOutline aria-hidden />
              Edit wheel
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
