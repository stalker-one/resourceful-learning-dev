import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { authMe, getQuiz, submitQuizAttempt } from '../../../utils/api.js';
import { useSubjectClaim } from '../../../core/features';
import { quizBackLocation, scrollToTop } from '../../../utils/navigation.js';
import { shuffledIndices } from '../../../utils/quizShuffle.js';
import { useConfetti } from './useConfetti';

export function useQuiz() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  // A quiz only names its subject once it is loaded, and the guard above needs it (#562).
  const claimSubject = useSubjectClaim();
  const [quiz, setQuiz] = useState<any>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const [choiceOrder, setChoiceOrder] = useState<number[][]>([]);
  const [displayChoices, setDisplayChoices] = useState<any[][]>([]);
  const [submittedOrder, setSubmittedOrder] = useState<number[][] | null>(null);
  const [review, setReview] = useState<any[]>([]);
  const [showAllReview, setShowAllReview] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [attemptLive, setAttemptLive] = useState(false);
  const startedAtRef = useRef<number>(Date.now());
  const confettiRef = useRef<HTMLCanvasElement>(null);
  const routeState = (location.state as {
    gradeName?: string;
    keyStage?: string;
    keyStageId?: string;
  } | null) || null;
  const gradeName = String(routeState?.gradeName || '');
  const keyStage = String(routeState?.keyStage || routeState?.keyStageId || '');

  const goBack = () => {
    navigate(quizBackLocation(location));
  };

  /** Leave the intro screen and start the attempt clock. */
  const beginAttempt = () => {
    startedAtRef.current = Date.now();
    setElapsed(0);
    setAttemptLive(true);
  };

  /**
   * Fetch (or re-fetch) the quiz so the server opens a live session.
   * Required after a finished attempt ? Try again used to only clear local state, so Finish
   * hit a closed session and showed Submit failed (#767).
   */
  const loadQuiz = useCallback(async () => {
    if (!id) return null;
    setLoading(true);
    setError('');
    try {
      const q = await getQuiz(id);
      setQuiz(q);
      claimSubject(q?.subject || '');
      setAttemptLive(false);
      setElapsed(0);
      setResult(null);
      setReview([]);
      setShowAllReview(false);
      setCelebrate(false);
      setSubmittedOrder(null);
      scrollToTop('auto');
      return q;
    } catch (err) {
      // As on a topic: a subject the plan does not cover becomes the upgrade page, not a
      // "failed to load" on a quiz that is working perfectly well (#562).
      if ((err as { code?: string })?.code === 'PLAN_REQUIRED') {
        claimSubject((err as { details?: { subject?: string } })?.details?.subject || 'locked');
      } else {
        setError('Failed to load quiz');
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, [claimSubject, id]);

  useEffect(() => {
    scrollToTop('auto');
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      const me = await authMe().catch(() => ({ loggedIn: false }));
      if (!me?.loggedIn) {
        const next = location.pathname + (location.search || '');
        navigate(`/login?next=${encodeURIComponent(next)}`, { replace: true });
        return;
      }
      if (!cancelled) await loadQuiz();
    };
    init();
    return () => { cancelled = true; };
    // loadQuiz is recreated when claimSubject changes; only re-fetch when the quiz id / route does.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- #767
  }, [id, navigate, location.pathname, location.search]);

  const choose = (qi: number, ci: number) => {
    const next = answers.slice();
    next[qi] = ci;
    setAnswers(next);
  };

  const dismissCelebrate = () => {
    setCelebrate(false);
  };

  const goTo = (index: number) => {
    const last = Math.max(0, (quiz?.questions || []).length - 1);
    setCurrentIndex(Math.max(0, Math.min(last, index)));
  };

  const goNext = () => goTo(currentIndex + 1);
  const goPrev = () => goTo(currentIndex - 1);

  const retry = async () => {
    await loadQuiz();
  };

  useEffect(() => {
    if (result || !quiz || !attemptLive) return undefined;
    const tick = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(tick);
  }, [result, quiz, attemptLive]);

  const submit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (AC) {
        if (!audioCtxRef.current) audioCtxRef.current = new AC();
        await audioCtxRef.current?.resume().catch(() => null);
      }
      const qs = quiz?.questions || [];
      const orderSnapshot = choiceOrder.map((ord) => [...ord]);
      const mapped = qs.map((q: any, qi: number) => {
        const sel = answers[qi];
        if (sel === null || sel === undefined) return null;
        const ord = orderSnapshot[qi] || (q.choices || []).map((_: unknown, i: number) => i);
        return ord[sel];
      });
      const resp = await submitQuizAttempt(id, mapped);
      setSubmittedOrder(orderSnapshot);
      setResult(resp.attempt);
      setReview(Array.isArray(resp.review) ? resp.review : []);
      setShowAllReview(false);
      try {
        window.dispatchEvent(new CustomEvent('quiz:attempt-submitted', {
          detail: { quizId: id, scorePct: resp.attempt?.scorePct },
        }));
      } catch { /* ignore */ }
    } catch (err) {
      // Session already closed (e.g. prior submit succeeded on the server) ? open a fresh one
      // so Finish is not stuck until a hard refresh (#767).
      if ((err as { code?: string })?.code === 'QUIZ_SESSION_EXPIRED') {
        setError('That attempt was already submitted. Loading a fresh quiz?');
        await loadQuiz();
      } else {
        setError('Submit failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const playCompletionSound = (passed: boolean) => {
    if (!passed) return;
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    if (!gainRef.current) {
      gainRef.current = ctx.createGain();
      gainRef.current.connect(ctx.destination);
    }
    gainRef.current.gain.value = 0.06;
    const tone = (f: number, t: number, d: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      osc.connect(gainRef.current as GainNode);
      const start = ctx.currentTime + t;
      osc.start(start);
      osc.stop(start + d);
    };
    tone(523.25, 0.0, 0.25);
    tone(659.25, 0.12, 0.3);
  };

  useEffect(() => {
    if (!result) return;
    scrollToTop('smooth');
    playCompletionSound(!!result.passed);
    if (result.passed) {
      setCelebrate(true);
      const timer = setTimeout(() => setCelebrate(false), 3500);
      return () => clearTimeout(timer);
    }
  }, [result]);

  useConfetti(celebrate, confettiRef);

  useEffect(() => {
    if (!quiz) return;
    const qs = quiz.questions || [];
    const orders: number[][] = [];
    const displays: any[][] = [];
    qs.forEach((q: any) => {
      const choices = q.choices || [];
      const order = shuffledIndices(choices.length);
      orders.push(order);
      displays.push(order.map((i: number) => choices[i]));
    });
    setChoiceOrder(orders);
    setDisplayChoices(displays);
    setSubmittedOrder(null);
    setAnswers(new Array(qs.length).fill(null));
    setReview([]);
    setResult(null);
    setCelebrate(false);
    setShowAllReview(false);
    setCurrentIndex(0);
  }, [quiz]);

  const remark = useMemo(() => {
    const pct = result?.scorePct ?? 0;
    if (pct >= 90) return 'Champion';
    if (pct >= 70) return 'Getting Stronger';
    if (pct >= 1) return 'Learning';
    return 'Not Yet Started';
  }, [result]);

  const total = useMemo(() => (quiz?.questions || []).length, [quiz]);
  const answered = useMemo(() => (answers || []).filter((a) => a !== null).length, [answers]);
  const progressPct = useMemo(() => {
    if (!total) return 0;
    const raw = Math.round((answered / total) * 100);
    return Math.max(0, Math.min(100, raw));
  }, [answered, total]);

  return {
    id,
    quiz,
    answers,
    result,
    error,
    loading,
    celebrate,
    confettiRef,
    choiceOrder,
    displayChoices,
    submittedOrder,
    review,
    showAllReview,
    setShowAllReview,
    currentIndex,
    elapsed,
    submitting,
    gradeName,
    keyStage,
    goTo,
    goNext,
    goPrev,
    retry,
    goBack,
    beginAttempt,
    attemptLive,
    choose,
    dismissCelebrate,
    submit,
    remark,
    total,
    answered,
    progressPct,
  };
}
