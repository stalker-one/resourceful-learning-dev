import { useEffect, useMemo, useRef, useState } from 'react';
import { authMe, getSkillQuestTopicDetail, getMyLastQuizAttempt, reportStudySeconds } from '../../../utils/api.js';
import {
  rememberLastActivity,
  ensureTopicEngagementParts,
  getTopicEngagement,
  addTopicPartSeconds,
  markTopicPartComplete,
  unmarkTopicPartComplete,
} from '../../../utils/profile.js';
import { currentPath, quizNavigationState, scrollToTop } from '../../../utils/navigation.js';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useSubjectClaim } from '../../../core/features';
import { buildSkillQuestReturnPath, classifyResourceUrl, dedupeByUrl, inferTopicResourceKind } from '../utils';
import {
  isPartSatisfied,
  isTopicEngagementComplete,
  requiredTopicParts,
  type TopicPart,
  topicQuizGateMessage,
} from '../../../core/skill-quest/topicEngagement';

export function useTopicSkillQuest() {
  const { id } = useParams();
  // The guard above cannot know the subject of a lesson until the lesson is loaded (#562).
  const claimSubject = useSubjectClaim();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [topic, setTopic] = useState<any>(null);
  const [quizStatus, setQuizStatus] = useState<any>({ attempt: null, status: 'not_started' });
  const [preview, setPreview] = useState<any>(null);
  const [slideFullscreen, setSlideFullscreen] = useState<any>(null);
  // `?section=video` opens a part straight away: the Learning Assistant links to them (#1254).
  const [activeSection, setActiveSection] = useState(
    () => new URLSearchParams(location.search).get('section') || 'details',
  );
  const [engagementRecord, setEngagementRecord] = useState<any>(null);
  useEffect(() => {
    const section = new URLSearchParams(location.search).get('section');
    if (section) setActiveSection(section);
  }, [location.search]);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      setError('');
      try {
        const me = await authMe().catch(() => ({ loggedIn: false }));
        if (!me?.loggedIn) {
          const next = location.pathname + (location.search || '');
          navigate(`/login?next=${encodeURIComponent(next)}`, { replace: true });
          return;
        }
        const detail = await getSkillQuestTopicDetail(id);
        setTopic(detail);
        claimSubject(detail?.subjectKey || detail?.subject || '');
        try {
          rememberLastActivity({
            gradeId: detail?.grade?.id || detail?.gradeId,
            subjectId: detail?.subjectId || '',
            subjectKey: detail?.subjectKey || detail?.subject || '',
            unitId: detail?.unit?.id || detail?.unitId,
            unitName: detail?.unit?.name,
            topicId: detail?.id,
            topicName: detail?.name,
            route: location.pathname,
          });
        } catch { /* keep going if last-activity write fails */ }
      } catch (err) {
        // A plan refusal is not a broken page: the subject it names turns the guard above into
        // the upgrade page, which is the answer the learner can act on.
        if ((err as { code?: string })?.code === 'PLAN_REQUIRED') {
          claimSubject((err as { details?: { subject?: string } })?.details?.subject || 'locked');
        } else {
          setError('Failed to load topic');
        }
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [claimSubject, id, location.pathname, location.search, location.key, navigate]);

  useEffect(() => {
    const quizId = topic?.quiz?.id;
    if (!quizId || loading) {
      if (!loading && topic && !quizId) {
        setQuizStatus({ attempt: null, status: 'not_started' });
      }
      return undefined;
    }
    let cancelled = false;
    const refresh = async () => {
      try {
        const last = await getMyLastQuizAttempt(quizId);
        if (!cancelled) setQuizStatus(last || { attempt: null, status: 'not_started' });
      } catch {
        if (!cancelled) setQuizStatus({ attempt: null, status: 'not_started' });
      }
    };
    refresh();
    const onQuizAttempt = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.quizId && String(detail.quizId) !== String(quizId)) return;
      refresh();
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('quiz:attempt-submitted', onQuizAttempt);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      window.removeEventListener('quiz:attempt-submitted', onQuizAttempt);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [topic?.quiz?.id, loading, location.key]);

  useEffect(() => {
    if (!loading && topic) scrollToTop('auto');
  }, [id, loading, topic]);

  useEffect(() => {
    scrollToTop('auto');
  }, [activeSection]);

  const goBackToSkillQuest = () => {
    const st = (location.state || {}) as Record<string, string>;
    const gradeId = st.gradeId || topic?.grade?.id || topic?.gradeId || '';
    const yearName = st.gradeName || topic?.grade?.name || topic?.gradeName || '';
    navigate(buildSkillQuestReturnPath({
      returnTo: typeof st.returnTo === 'string' ? st.returnTo : '',
      gradeId,
      keyStageId: st.keyStageId || '',
      subjectId: st.subjectId || topic?.subjectId || '',
      unitId: st.unitId || topic?.unit?.id || topic?.unitId || '',
      yearName,
    }));
  };

  const goToTopicQuiz = () => {
    if (!topic?.quiz?.id) return;
    const st = (location.state || {}) as Record<string, string>;
    const gradeId = st.gradeId || topic?.grade?.id || topic?.gradeId || '';
    const subjectId = st.subjectId || topic?.subjectId || '';
    const unitId = st.unitId || topic?.unit?.id || topic?.unitId || '';
    const keyStageId = st.keyStageId || '';
    const gradeName = st.gradeName || topic?.grade?.name || topic?.gradeName || '';
    const boardReturnTo = buildSkillQuestReturnPath({
      returnTo: typeof st.returnTo === 'string' ? st.returnTo : '/skill-quest',
      gradeId,
      keyStageId,
      subjectId,
      unitId,
      yearName: gradeName,
    });
    navigate(`/quiz/${topic.quiz.id}`, {
      state: quizNavigationState(currentPath(location), {
        gradeId,
        keyStageId,
        subjectId,
        unitId,
        gradeName,
        title: topic.quiz.title || `${topic.name} quiz`,
        boardReturnTo,
      }),
    });
  };

  const topicMaterials = useMemo(() => {
    if (!topic) {
      return { videos: [] as any[], worksheets: [] as any[], slides: [] as any[], answers: [] as any[], other: [] as any[] };
    }
    const videos: any[] = [];
    const worksheets: any[] = [];
    const slides: any[] = [];
    const answers: any[] = [];
    const other: any[] = [];

    const pushKind = (kind: string, item: any) => {
      if (!item?.url) return;
      const entry = { title: item.title || topic.name, url: item.url };
      if (kind === 'video') videos.push(entry);
      else if (kind === 'worksheet') worksheets.push(entry);
      else if (kind === 'slides') slides.push(entry);
      else if (kind === 'answers') answers.push(entry);
      else other.push({ ...entry, category: kind });
    };

    if (topic.videoUrl) pushKind('video', { title: topic.name, url: topic.videoUrl });
    (Array.isArray(topic.resources?.videos) ? topic.resources.videos : []).forEach((v: any) => {
      pushKind('video', { title: v?.title || topic.name, url: v?.url });
    });
    (Array.isArray(topic.resources?.worksheets) ? topic.resources.worksheets : []).forEach((w: any) => {
      pushKind('worksheet', { title: w?.title || topic.name, url: w?.url });
    });

    (Array.isArray(topic.extraResources) ? topic.extraResources : []).forEach((r: any) => {
      const kind = inferTopicResourceKind(r);
      pushKind(kind, { title: r.title, url: r.url });
    });

    return {
      videos: dedupeByUrl(videos),
      worksheets: dedupeByUrl(worksheets),
      slides: dedupeByUrl(slides),
      answers: dedupeByUrl(answers),
      other: dedupeByUrl(other),
    };
  }, [topic]);

  const videoBlocks = topicMaterials.videos;
  const worksheetBlocks = topicMaterials.worksheets;
  const answersBlocks = topicMaterials.answers;
  const primarySlide = useMemo(() => (topicMaterials.slides.length > 0 ? topicMaterials.slides[0] : null), [topicMaterials.slides]);
  const mainVideo = useMemo(() => (videoBlocks.length ? videoBlocks[0] : null), [videoBlocks]);
  const extraVideos = useMemo(() => (videoBlocks.length <= 1 ? [] : videoBlocks.slice(1)), [videoBlocks]);
  const extraResourcesClean = useMemo(() => topicMaterials.other.map((r: any) => ({
    title: r.title,
    url: r.url,
    category: r.category || 'other',
    normalized: classifyResourceUrl(r.url).normalized,
  })), [topicMaterials.other]);
  const groupedExtras = useMemo(() => {
    const groups: Record<string, any[]> = {
      slides: [], video: [], worksheet: [], answers: [], past_paper: [], other: [],
    };
    extraResourcesClean.forEach((r: any) => { groups[r.category]?.push(r); });
    return groups;
  }, [extraResourcesClean]);
  const hasSlides = topicMaterials.slides.length > 0;
  const hasVideos = topicMaterials.videos.length > 0;
  const hasWorksheets = topicMaterials.worksheets.length > 0;
  const resourceFlags = useMemo(() => ({
    hasVideos,
    hasSlides,
    hasWorksheets,
  }), [hasVideos, hasSlides, hasWorksheets]);

  useEffect(() => {
    if (!topic?.id) return;
    const parts = requiredTopicParts(resourceFlags);
    const stored = ensureTopicEngagementParts(topic.id, parts);
    setEngagementRecord(stored || getTopicEngagement(topic.id));
  }, [topic?.id, resourceFlags]);

  useEffect(() => {
    const refresh = () => {
      if (!topic?.id) return;
      setEngagementRecord(getTopicEngagement(topic.id));
    };
    window.addEventListener('profile:topic-engagement', refresh);
    return () => window.removeEventListener('profile:topic-engagement', refresh);
  }, [topic?.id]);

  const lessonEngagementComplete = useMemo(
    () => isTopicEngagementComplete(engagementRecord, resourceFlags),
    [engagementRecord, resourceFlags],
  );

  const canStartQuiz = useMemo(
    () => !!topic?.quiz?.id && lessonEngagementComplete,
    [topic, lessonEngagementComplete],
  );

  const quizGateMessage = useMemo(() => {
    if (!topic?.quiz?.id) return '';
    if (lessonEngagementComplete) return '';
    return topicQuizGateMessage(engagementRecord, resourceFlags);
  }, [topic, lessonEngagementComplete, engagementRecord, resourceFlags]);

  const activeEngagementPart = useMemo((): TopicPart | null => {
    if (activeSection === 'video') return 'video';
    if (activeSection === 'slides') return 'slides';
    if (activeSection === 'worksheet') return 'worksheet';
    return null;
  }, [activeSection]);

  const pendingStudySeconds = useRef(0);
  useEffect(() => {
    if (!topic?.id || !activeEngagementPart) return undefined;
    const flush = () => {
      const seconds = pendingStudySeconds.current;
      if (seconds < 5) return;
      pendingStudySeconds.current = 0;
      void reportStudySeconds(seconds);
    };
    const tick = window.setInterval(() => {
      addTopicPartSeconds(topic.id, activeEngagementPart, 5);
      pendingStudySeconds.current += 5;
      if (pendingStudySeconds.current >= 30) flush();
    }, 5000);
    return () => {
      window.clearInterval(tick);
      flush();
    };
  }, [topic?.id, activeEngagementPart]);

  const markPartComplete = (part: TopicPart) => {
    if (!topic?.id) return;
    markTopicPartComplete(topic.id, part);
  };

  const unmarkPartComplete = (part: TopicPart) => {
    if (!topic?.id) return;
    unmarkTopicPartComplete(topic.id, part);
  };

  const partProgress = useMemo(() => ({
    video: {
      seconds: Number(engagementRecord?.video?.seconds || 0),
      done: isPartSatisfied(engagementRecord, 'video'),
      marked: Boolean(engagementRecord?.video?.completed),
    },
    slides: {
      seconds: Number(engagementRecord?.slides?.seconds || 0),
      done: isPartSatisfied(engagementRecord, 'slides'),
      marked: Boolean(engagementRecord?.slides?.completed),
    },
    worksheet: {
      seconds: Number(engagementRecord?.worksheet?.seconds || 0),
      done: isPartSatisfied(engagementRecord, 'worksheet'),
      marked: Boolean(engagementRecord?.worksheet?.completed),
    },
  }), [engagementRecord]);

  const hasExtra = extraResourcesClean.length > 0;
  const hasQuiz = Boolean(topic?.quiz?.id);
  const mainWorksheet = useMemo(() => (worksheetBlocks.length ? worksheetBlocks[0] : null), [worksheetBlocks]);
  const mainAnswer = useMemo(() => (answersBlocks.length ? answersBlocks[0] : null), [answersBlocks]);
  const extraWorksheets = useMemo(() => (worksheetBlocks.length <= 1 ? [] : worksheetBlocks.slice(1)), [worksheetBlocks]);
  const extraAnswers = useMemo(() => (answersBlocks.length <= 1 ? [] : answersBlocks.slice(1)), [answersBlocks]);

  const navItems = [
    { id: 'details', label: 'Overview', iconKey: 'details' as const, enabled: true },
    { id: 'video', label: 'Watch Video', iconKey: 'video' as const, enabled: hasVideos },
    { id: 'slides', label: 'Read Slides', iconKey: 'slides' as const, enabled: hasSlides },
    { id: 'worksheet', label: 'Practice', iconKey: 'worksheet' as const, enabled: hasWorksheets },
    { id: 'quizzes', label: 'Quick Quiz', iconKey: 'quizzes' as const, enabled: hasQuiz },
    { id: 'extra', label: 'Resources', iconKey: 'extra' as const, enabled: hasExtra },
  ];

  const enabledNavIds = useMemo(() => {
    const ids = new Set(['details']);
    if (hasVideos) ids.add('video');
    if (hasSlides) ids.add('slides');
    if (hasWorksheets) ids.add('worksheet');
    if (hasQuiz) ids.add('quizzes');
    if (hasExtra) ids.add('extra');
    return ids;
  }, [hasVideos, hasSlides, hasWorksheets, hasQuiz, hasExtra]);

  useEffect(() => {
    // Wait for the topic: until it loads nothing but Overview looks available.
    if (topic && !enabledNavIds.has(activeSection)) {
      setActiveSection('details');
    }
  }, [topic, activeSection, enabledNavIds]);

  return {
    id,
    location,
    navigate,
    loading,
    error,
    topic,
    quizStatus,
    preview,
    setPreview,
    slideFullscreen,
    setSlideFullscreen,
    activeSection,
    setActiveSection,
    goBackToSkillQuest,
    goToTopicQuiz,
    primarySlide,
    mainVideo,
    extraVideos,
    extraResourcesClean,
    groupedExtras,
    hasQuiz,
    mainWorksheet,
    mainAnswer,
    extraWorksheets,
    extraAnswers,
    navItems,
    canStartQuiz,
    quizGateMessage,
    resourceFlags,
    engagementRecord,
    partProgress,
    markPartComplete,
    unmarkPartComplete,
  };
}
