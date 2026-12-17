import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLearningBand } from '../../../core/keyStage/useLearningBand';
import { Button } from '../../../ui/Button/Button';
import { Scene } from '../../../ui/LearningScene/Scene';
import { EmptyState } from '../../../ui/EmptyState/EmptyState';
import { ProgressBar } from '../../../ui/ProgressBar/ProgressBar';
import { SkeletonCard } from '../../../ui/Skeleton/Skeleton';
import { describeError, getSession, submitAnswer } from '../api';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { QuestionCard } from '../components/QuestionCard';
import { Timer } from '../components/Timer';
import styles from '../components/TestMe.module.css';
import { TIMER_SECONDS, type MarkResult, type TestSession } from '../types';

/** `?timer=off` runs untimed; `?timer=90` sets the countdown. */
function timerFrom(value: string | null): number {
  if (value === 'off' || value === '0') return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : TIMER_SECONDS;
}

export default function TestMeRunnerPage() {
  const { sessionId = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const timerSeconds = timerFrom(params.get('timer'));
  const [session, setSession] = useState<TestSession | null>(null);
  const [index, setIndex] = useState(0);
  const [value, setValue] = useState('');
  const [mark, setMark] = useState<MarkResult | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const [timerKey, setTimerKey] = useState(0);
  const askedAt = useRef(Date.now());

  useEffect(() => {
    getSession(sessionId)
      .then((loaded) => {
        setSession(loaded);
        // A test picked up later carries on at the first unanswered question.
        const answered = new Set(loaded.answered ?? []);
        const next = loaded.questions.findIndex((question) => !answered.has(question.id));
        setIndex(next === -1 ? loaded.questions.length - 1 : next);
      })
      .catch((err) => setError(describeError(err)));
  }, [sessionId]);

  const question = session?.questions[index];
  const total = session?.questions.length ?? 0;
  // What they are being tested on decides the screen; their own year is the fallback.
  const { band, early, attrs } = useLearningBand({
    keyStage: session?.labels?.keyStage,
    gradeName: session?.labels?.yearGroup,
  });

  const send = useCallback(async (answer: string) => {
    if (!question || mark || sending) return;
    setSending(true);
    try {
      const elapsed = Math.round((Date.now() - askedAt.current) / 1000);
      setMark(await submitAnswer(sessionId, question.id, answer, elapsed));
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSending(false);
    }
  }, [mark, question, sending, sessionId]);

  const next = () => {
    if (!session) return;
    if (index + 1 >= session.questions.length) {
      navigate(`/test-me/${sessionId}/results`, { replace: true });
      return;
    }
    setIndex((current) => current + 1);
    setValue('');
    setMark(null);
    setTimerKey((current) => current + 1);
    askedAt.current = Date.now();
  };

  if (error) {
    return (
      <div className={styles.runner}>
        <EmptyState
          tone="error"
          title={error.title}
          description={error.message}
          action={<Button variant="secondary" onClick={() => navigate('/test-me')}>Back to Test Me</Button>}
        />
      </div>
    );
  }

  if (!session || !question) {
    return (
      <div className={styles.runner}>
        <SkeletonCard />
      </div>
    );
  }

  const last = index + 1 >= total;
  const topic = session.labels?.topic;

  return (
    <div className={styles.runner} {...attrs}>
      {/* The world this screen sits in (#982): the same sky, hills and subject props the
          flashcards deck gets — drawn, decorative, and behind everything. */}
      <Scene subject={session?.labels?.subject} band={band} early={early} />

      {/* Topic once in the head; difficulty on the card; Submit sits with the question (#477). */}
      <div className={styles.runnerColumn}>
        <header className={styles.runnerHead}>
          <div>
            {session.labels?.subject && (
              <p className={styles.runnerEyebrow}>{session.labels.subject}</p>
            )}
            <h1 className={styles.runnerTitle}>{topic || 'Your test'}</h1>
          </div>
        </header>

        <div className={styles.bar}>
          <ProgressBar
            className={styles.progress}
            value={((index + (mark ? 1 : 0)) / total) * 100}
            label={`Question ${index + 1} of ${total}`}
            valueText={`${index + 1}/${total}`}
            showValue
          />
          {timerSeconds > 0 && (
            <Timer
              key={timerKey}
              seconds={timerSeconds}
              running={!mark}
              onExpire={() => void send(value)}
            />
          )}
        </div>

        <section className={styles.stage} aria-label={`Question ${index + 1}`}>
          <QuestionCard
            question={question}
            index={index}
            value={value}
            subject={session.labels?.subject}
            keyStage={session.curriculum?.keyStage}
            disabled={Boolean(mark) || sending}
            onChange={setValue}
            onSubmit={() => void send(value)}
          />

          {mark && <FeedbackBanner result={mark} latex={question.latex} />}

          <div className={styles.nav}>
            {mark ? (
              <Button size="lg" onClick={next}>{last ? 'See results' : 'Next question'}</Button>
            ) : (
              <Button size="lg" loading={sending} disabled={!value.trim()} onClick={() => void send(value)}>
                Submit
              </Button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
