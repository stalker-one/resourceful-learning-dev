import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getPublicKeyStages, getSkillQuestSubjects } from '../utils/api.js';
import { subjects as subjectCatalog } from '../data/subjects.js';
import { getKeyStageLabel, getKeyStageId, sortKeyStages, isComingSoonKeyStage, findKeyStage, getGradesForKeyStage } from '../utils/keyStages.js';
import { MARKETING_IMAGES } from '../utils/marketingImages.js';
import { AppLoadingScreen } from '../components/AppLoadingScreen';
import HomeLandingSections from '../components/HomeLandingSections.jsx';
import TodayStrip from '../features/tools-hub/components/TodayStrip';
import { TrialBanner } from '../components/premium/TrialBanner';
import {
  IoSchool,
  IoBook,
  IoFlask,
  IoHappy,
  IoTrendingUp,
  IoRocket,
  IoLibrary,
  IoSparkles,
  IoArrowForward,
  IoRocketOutline,
  IoBookOutline,
  IoBulbOutline,
  IoTrophyOutline,
  IoShieldCheckmarkOutline,
  IoPeopleOutline,
  IoBusinessOutline,
} from 'react-icons/io5';

const SUBJECT_STYLES = [
  { match: /math/i, icon: IoSchool, color: 'bg-sky-50 border-sky-200', iconColor: 'text-sky-500' },
  { match: /english/i, icon: IoBook, color: 'bg-amber-50 border-amber-200', iconColor: 'text-amber-500' },
  { match: /science|biology|physics|chemistry/i, icon: IoFlask, color: 'bg-emerald-50 border-emerald-200', iconColor: 'text-emerald-500' },
  { match: /geograph/i, icon: IoBook, color: 'bg-teal-50 border-teal-200', iconColor: 'text-teal-500' },
  { match: /history/i, icon: IoBook, color: 'bg-rose-50 border-rose-200', iconColor: 'text-rose-500' },
  { match: /ict|comput/i, icon: IoSchool, color: 'bg-blue-50 border-blue-200', iconColor: 'text-blue-500' },
  { match: /language/i, icon: IoBook, color: 'bg-purple-50 border-purple-200', iconColor: 'text-purple-500' },
  { match: /art/i, icon: IoHappy, color: 'bg-pink-50 border-pink-200', iconColor: 'text-pink-500' },
];

function getSubjectStyle(name, key) {
  const hay = `${name || ''} ${key || ''}`.toLowerCase();
  return SUBJECT_STYLES.find((s) => s.match.test(hay)) || {
    icon: IoBook,
    color: 'bg-slate-50 border-slate-200',
    iconColor: 'text-slate-500',
  };
}

function getSubjectDesc(name, key) {
  const hay = `${name || ''} ${key || ''}`.toLowerCase();
  const fromCatalog = subjectCatalog.find(
    (s) => hay.includes(s.key) || hay.includes(s.label.toLowerCase()),
  );
  return fromCatalog?.desc || `Explore ${name || 'this subject'} resources and activities.`;
}

async function fetchSubjectsForKeyStage(keyStageObj, keyStages) {
  const grades = getGradesForKeyStage(keyStages, keyStageObj ? getKeyStageId(keyStageObj) : '');
  if (!grades.length) return [];

  const merged = new Map();
  for (const grade of grades) {
    try {
      const res = await getSkillQuestSubjects(grade.id);
      const list = Array.isArray(res?.subjects) ? res.subjects : [];
      list.forEach((s) => {
        const dedupeKey = String(s.key || s.name || s.id || '').toLowerCase();
        if (!dedupeKey || merged.has(dedupeKey)) return;
        merged.set(dedupeKey, {
          id: s.id,
          key: s.key || dedupeKey,
          name: s.name || s.key || 'Subject',
          gradeId: grade.id,
          gradeName: grade.name,
        });
      });
    } catch {
      // try next grade
    }
  }

  return Array.from(merged.values()).sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true }),
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const [keyStages, setKeyStages] = useState([]);
  const [selectedKeyStage, setSelectedKeyStage] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState([]);
  const [stageSubjects, setStageSubjects] = useState([]);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [subjectsError, setSubjectsError] = useState('');
  const [videoReady, setVideoReady] = useState(false);
  const videoRef = useRef(null);

  useEffect(() => {
    const init = async () => {
      try {
        const ks = await getPublicKeyStages();
        const list = Array.isArray(ks) ? ks : [];
        const ordered = sortKeyStages(list);
        setKeyStages(ordered);
      } catch {}
    };
    init();
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onReady = () => setVideoReady(true);
    if (v.readyState >= 3) {
      setVideoReady(true);
    } else {
      v.addEventListener('canplay', onReady, { once: true });
      v.addEventListener('loadeddata', onReady, { once: true });
    }
    // Kick off playback as soon as possible
    const tryPlay = () => v.play().catch(() => {});
    tryPlay();
    return () => {
      v.removeEventListener('canplay', onReady);
      v.removeEventListener('loadeddata', onReady);
    };
  }, []);

  const [enable3d, setEnable3d] = useState(false);
  const [isMobileHero, setIsMobileHero] = useState(false);

  useEffect(() => {
    const mq3d = window.matchMedia('(min-width: 1024px)');
    const update3d = () => setEnable3d(mq3d.matches);
    update3d();
    mq3d.addEventListener('change', update3d);
    return () => mq3d.removeEventListener('change', update3d);
  }, []);

  useEffect(() => {
    const mqMobile = window.matchMedia('(max-width: 1023px)');
    const updateMobile = () => setIsMobileHero(mqMobile.matches);
    updateMobile();
    mqMobile.addEventListener('change', updateMobile);
    return () => mqMobile.removeEventListener('change', updateMobile);
  }, []);

  const heroCards = [
    {
      title: 'Skill Quest',
      desc: 'Master every topic step by step',
      icon: IoRocketOutline,
      to: '/skill-quest',
      tilt: 'translateX(-4px) rotateY(-11deg) rotateX(5deg) translateZ(0)',
      tiltHover: 'translateX(-4px) rotateY(-5deg) rotateX(2deg) translateY(-8px) translateZ(28px)',
      style: {
        background: 'linear-gradient(135deg, color-mix(in srgb, var(--color-hero-night) 42%, transparent) 0%, color-mix(in srgb, var(--color-glow-sky) 22%, transparent) 100%)',
        borderColor: 'color-mix(in srgb, var(--color-glow-sky) 70%, transparent)',
        boxShadow: '0 0 20px color-mix(in srgb, var(--color-glow-sky) 45%, transparent), 0 0 40px color-mix(in srgb, var(--color-glow-sky) 20%, transparent), 0 0 1px color-mix(in srgb, var(--color-glow-sky) 90%, transparent), inset 0 1px 0 color-mix(in srgb, var(--color-surface) 8%, transparent)',
        iconGlow: 'drop-shadow(0 0 12px color-mix(in srgb, var(--color-glow-sky) 90%, transparent))',
        iconColor: 'color-mix(in srgb, var(--color-glow-sky) 60%, var(--color-surface))',
        arrowBg: 'color-mix(in srgb, var(--color-glow-sky) 12%, transparent)',
        arrowBorder: 'color-mix(in srgb, var(--color-glow-sky) 55%, transparent)',
        glowHover: '0 0 28px color-mix(in srgb, var(--color-glow-sky) 60%, transparent), 0 0 55px color-mix(in srgb, var(--color-glow-sky) 30%, transparent), 0 0 1px var(--color-glow-sky)',
      },
    },
    {
      title: 'Resources',
      desc: 'Videos, slides, practice & revision',
      icon: IoBookOutline,
      to: '/packs',
      tilt: 'translateX(4px) rotateY(-13deg) rotateX(4deg) translateZ(0)',
      tiltHover: 'translateX(4px) rotateY(-6deg) rotateX(2deg) translateY(-8px) translateZ(28px)',
      style: {
        background: 'linear-gradient(135deg, color-mix(in srgb, var(--color-hero-night) 42%, transparent) 0%, color-mix(in srgb, var(--color-glow-mint) 22%, transparent) 100%)',
        borderColor: 'color-mix(in srgb, var(--color-glow-mint) 70%, transparent)',
        boxShadow: '0 0 20px color-mix(in srgb, var(--color-glow-mint) 45%, transparent), 0 0 40px color-mix(in srgb, var(--color-glow-mint) 20%, transparent), 0 0 1px color-mix(in srgb, var(--color-glow-mint) 90%, transparent), inset 0 1px 0 color-mix(in srgb, var(--color-surface) 8%, transparent)',
        iconGlow: 'drop-shadow(0 0 12px color-mix(in srgb, var(--color-glow-mint) 90%, transparent))',
        iconColor: 'color-mix(in srgb, var(--color-glow-mint) 60%, var(--color-surface))',
        arrowBg: 'color-mix(in srgb, var(--color-glow-mint) 12%, transparent)',
        arrowBorder: 'color-mix(in srgb, var(--color-glow-mint) 55%, transparent)',
        glowHover: '0 0 28px color-mix(in srgb, var(--color-glow-mint) 60%, transparent), 0 0 55px color-mix(in srgb, var(--color-glow-mint) 30%, transparent), 0 0 1px var(--color-glow-mint)',
      },
    },
    {
      title: 'How It Works',
      desc: 'See how to learn, progress and achieve',
      icon: IoBulbOutline,
      to: '/how-it-works',
      tilt: 'translateX(6px) rotateY(-12deg) rotateX(5deg) translateZ(0)',
      tiltHover: 'translateX(6px) rotateY(-5deg) rotateX(2deg) translateY(-8px) translateZ(28px)',
      style: {
        background: 'linear-gradient(135deg, color-mix(in srgb, var(--color-hero-night) 42%, transparent) 0%, color-mix(in srgb, var(--color-glow-violet) 22%, transparent) 100%)',
        borderColor: 'color-mix(in srgb, var(--color-glow-violet) 70%, transparent)',
        boxShadow: '0 0 20px color-mix(in srgb, var(--color-glow-violet) 45%, transparent), 0 0 40px color-mix(in srgb, var(--color-glow-violet) 20%, transparent), 0 0 1px color-mix(in srgb, var(--color-glow-violet) 90%, transparent), inset 0 1px 0 color-mix(in srgb, var(--color-surface) 8%, transparent)',
        iconGlow: 'drop-shadow(0 0 12px color-mix(in srgb, var(--color-glow-violet) 90%, transparent))',
        iconColor: 'color-mix(in srgb, var(--color-glow-violet) 60%, var(--color-surface))',
        arrowBg: 'color-mix(in srgb, var(--color-glow-violet) 12%, transparent)',
        arrowBorder: 'color-mix(in srgb, var(--color-glow-violet) 55%, transparent)',
        glowHover: '0 0 28px color-mix(in srgb, var(--color-glow-violet) 60%, transparent), 0 0 55px color-mix(in srgb, var(--color-glow-violet) 30%, transparent), 0 0 1px var(--color-glow-violet)',
      },
    },
    {
      title: 'Membership',
      desc: 'Unlock more features and benefits',
      icon: IoTrophyOutline,
      to: '/pricing',
      tilt: 'translateX(4px) rotateY(-10deg) rotateX(4deg) translateZ(0)',
      tiltHover: 'translateX(4px) rotateY(-4deg) rotateX(1deg) translateY(-8px) translateZ(28px)',
      style: {
        background: 'linear-gradient(135deg, color-mix(in srgb, var(--color-hero-night) 42%, transparent) 0%, color-mix(in srgb, var(--color-glow-amber) 22%, transparent) 100%)',
        borderColor: 'color-mix(in srgb, var(--color-glow-amber) 70%, transparent)',
        boxShadow: '0 0 20px color-mix(in srgb, var(--color-glow-amber) 45%, transparent), 0 0 40px color-mix(in srgb, var(--color-glow-amber) 20%, transparent), 0 0 1px color-mix(in srgb, var(--color-glow-amber) 90%, transparent), inset 0 1px 0 color-mix(in srgb, var(--color-surface) 8%, transparent)',
        iconGlow: 'drop-shadow(0 0 12px color-mix(in srgb, var(--color-glow-amber) 90%, transparent))',
        iconColor: 'color-mix(in srgb, var(--color-glow-amber) 60%, var(--color-surface))',
        arrowBg: 'color-mix(in srgb, var(--color-glow-amber) 12%, transparent)',
        arrowBorder: 'color-mix(in srgb, var(--color-glow-amber) 55%, transparent)',
        glowHover: '0 0 28px color-mix(in srgb, var(--color-glow-amber) 60%, transparent), 0 0 55px color-mix(in srgb, var(--color-glow-amber) 30%, transparent), 0 0 1px var(--color-glow-amber)',
      },
    },
  ];

  const getKeyStageLabelForCard = (ks) => getKeyStageLabel(ks);

  const selectedKeyStageObj = useMemo(
    () => findKeyStage(keyStages, selectedKeyStage),
    [keyStages, selectedKeyStage],
  );
  const selectedKeyStageIsSoon = useMemo(
    () => Boolean(selectedKeyStageObj && isComingSoonKeyStage(selectedKeyStageObj)),
    [selectedKeyStageObj],
  );

  useEffect(() => {
    let cancelled = false;

    const loadSubjects = async () => {
      if (!selectedKeyStage || selectedKeyStageIsSoon) {
        setStageSubjects([]);
        setSubjectsError('');
        setSubjectsLoading(false);
        return;
      }

      setSubjectsLoading(true);
      setSubjectsError('');
      try {
        const list = await fetchSubjectsForKeyStage(selectedKeyStageObj, keyStages);
        if (cancelled) return;
        setStageSubjects(list);
        setSelectedSubjects((prev) => prev.filter((id) => list.some((s) => s.id === id)));
        if (!list.length) setSubjectsError('No subjects available for this key stage yet.');
      } catch {
        if (!cancelled) {
          setStageSubjects([]);
          setSubjectsError('Could not load subjects. Please try again.');
        }
      } finally {
        if (!cancelled) setSubjectsLoading(false);
      }
    };

    loadSubjects();
    return () => { cancelled = true; };
  }, [selectedKeyStage, selectedKeyStageObj, selectedKeyStageIsSoon, keyStages]);

  const toggleSubject = (id) => {
    setSelectedSubjects((prev) =>
      prev.includes(id) ? prev.filter((k) => k !== id) : [...prev, id],
    );
  };

  const handleKeyStageSelect = (id, isSelected) => {
    setSelectedKeyStage(isSelected ? '' : id);
    setSelectedSubjects([]);
  };

  const handleShowResources = () => {
    if (selectedKeyStageIsSoon) {
      navigate('/coming-soon');
      return;
    }
    if (!selectedKeyStage) {
      navigate('/packs');
      return;
    }

    const params = new URLSearchParams();
    params.set('keyStage', selectedKeyStage);

    if (selectedSubjects.length === 1) {
      const subj = stageSubjects.find((s) => s.id === selectedSubjects[0]);
      if (subj) {
        params.set('subject', subj.id);
        params.set('subjectLabel', subj.name);
        if (subj.gradeId) params.set('grade', subj.gradeId);
      }
    } else if (selectedSubjects.length > 1 && stageSubjects.length) {
      const first = stageSubjects.find((s) => selectedSubjects.includes(s.id));
      if (first?.gradeId) params.set('grade', first.gradeId);
      params.set('subjectLabel', stageSubjects
        .filter((s) => selectedSubjects.includes(s.id))
        .map((s) => s.name)
        .join(', '));
    } else {
      const grades = getGradesForKeyStage(keyStages, selectedKeyStage);
      if (grades[0]?.id) params.set('grade', grades[0].id);
    }

    navigate(`/packs?${params.toString()}`);
  };

  const features = [
    { icon: IoSchool, title: 'Year 1 → GCSE', desc: 'All year groups covered', grad: 'from-sky-500 to-blue-500' },
    { icon: IoBook, title: 'All Subjects', desc: 'Maths, English & Science', grad: 'from-amber-400 to-orange-500' },
    { icon: IoTrendingUp, title: 'Progress Tracking', desc: 'See how you\'re doing', grad: 'from-emerald-500 to-teal-500' },
    { icon: IoHappy, title: 'Fun & Engaging', desc: 'Learn in your own way', grad: 'from-violet-500 to-fuchsia-500' },
  ];

  return (
    <div className="bg-[var(--color-hero-night)] min-h-screen overflow-x-hidden">
      {/* Hero Section — fills viewport below navbar, media clipped to this box */}
      <section className="relative hero-screen w-full overflow-hidden flex flex-col bg-[var(--color-hero-night)]">
        {/* Still on every screen; desktop plays the film full-bleed behind the copy (#391). */}
        <div className="hero-media" aria-hidden>
          <img
            src={MARKETING_IMAGES.hero}
            alt=""
            fetchPriority="high"
            className={`hero-media-frame transition-opacity duration-700 ${!isMobileHero && videoReady ? 'opacity-0' : 'opacity-100'}`}
            draggable={false}
          />
          {!isMobileHero && (
            <video
              ref={videoRef}
              className={`hero-media-frame transition-opacity duration-700 ${videoReady ? 'opacity-100' : 'opacity-0'}`}
              src="/images/hero-video.mp4"
              poster={MARKETING_IMAGES.hero}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              disablePictureInPicture
              disableRemotePlayback
              {...{ 'x-webkit-airplay': 'deny' }}
            />
          )}
        </div>

        <div aria-hidden className="hero-copy-wash" />

        <div className="relative z-10 w-full max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-12 pt-4 pb-0 max-lg:pb-8 sm:pt-5 lg:py-8 flex-1 min-h-0 min-w-0">
          <div className="flex flex-col lg:grid lg:grid-cols-[1.15fr_0.85fr] gap-4 sm:gap-5 lg:gap-6 xl:gap-8 lg:items-end min-w-0 lg:h-full">
            {/* Headline + CTAs */}
            <div className="relative text-left order-1 w-full min-w-0">
              <div className="relative max-w-xl">
                <div aria-hidden className="hero-text-scrim" />
                <div className="relative">
                <div className="hero-copy-lead">
                <h1 className="font-black text-white text-[2rem] sm:text-4xl lg:text-[3.25rem] xl:text-[3.75rem] leading-[1.12] sm:leading-[1.15] tracking-normal lg:mx-0 hero-copy-shadow-lg">
                  <span className="block">Learning is</span>
                  <span className="block mt-0.5 lg:mt-1">
                    an{' '}
                    <span className="hero-headline-gradient bg-gradient-to-r from-violet-300 via-fuchsia-400 to-pink-400 bg-clip-text text-transparent [background-clip:text] [-webkit-background-clip:text]">
                      adventure.
                    </span>
                  </span>
                </h1>

                <p className="mt-1.5 sm:mt-5 text-xl sm:text-2xl font-bold leading-snug text-white hero-copy-shadow">
                  Start yours.
                </p>
                </div>

                <p className="mt-2.5 sm:mt-4 text-[15px] sm:text-lg text-white max-w-md leading-snug hero-copy-shadow">
                  Everything you need to learn, practise and progress in one place.
                </p>

                <div className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] sm:text-sm text-white hero-copy-shadow">
                  <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_8px_color-mix(in srgb, var(--color-glow-sky) 80%, transparent)]" />Maths</span>
                  <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_color-mix(in srgb, var(--color-glow-mint) 80%, transparent)]" />Science</span>
                  <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-violet-400 shadow-[0_0_8px_color-mix(in srgb, var(--color-glow-violet) 80%, transparent)]" />English</span>
                  <span className="inline-flex items-center gap-1.5">
                    More coming soon <IoSparkles className="text-amber-300 w-3.5 h-3.5" />
                  </span>
                </div>

                <div className="mt-4 sm:mt-8 flex flex-col gap-2.5 sm:flex-row sm:gap-4 lg:justify-start w-full sm:w-auto">
                  <Link
                    to="/skill-quest"
                    className="group inline-flex items-center justify-center gap-1.5 w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white text-[13px] sm:text-base font-semibold shadow-lg shadow-violet-600/40 hover:shadow-xl hover:shadow-fuchsia-500/35 active:scale-[0.98] transition-all"
                  >
                    <IoRocket className="text-sm" />
                    Start Skill Quest
                    <IoArrowForward className="text-sm transition-transform group-hover:translate-x-0.5" />
                  </Link>
                  <Link
                    to="/packs"
                    className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-full bg-slate-900/50 backdrop-blur-md text-white text-[13px] sm:text-base font-semibold border border-white/40 shadow-lg hover:bg-slate-900/60 active:scale-[0.98] transition-all"
                  >
                    <IoLibrary className="text-sm" />
                    Explore Resources
                  </Link>
                </div>

                <div className="mt-4 sm:mt-8 lg:mt-10 flex flex-col gap-1.5 sm:flex-row sm:flex-wrap items-start sm:items-center sm:gap-x-5 sm:gap-y-2 text-[11px] sm:text-sm text-white/80">
                  <span className="inline-flex items-center gap-2">
                    <IoSchool className="text-sky-300 text-base shrink-0" />
                    Year 1 → GCSE → A Level &amp; beyond
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <IoShieldCheckmarkOutline className="text-emerald-300 text-base shrink-0" />
                    UK curriculum-aligned
                  </span>
                </div>

                <p className="lg:hidden mt-3 text-sm font-semibold italic text-white/90 hero-copy-shadow">
                  <span className="border-b-2 border-amber-400/80 pb-0.5">Small steps. Big results!</span>
                </p>
                </div>
              </div>
            </div>

            {/* Navigation cards — 2×2 on mobile, stack on desktop */}
            <div className="relative order-2 z-10 w-full lg:flex lg:justify-end lg:pb-2 max-lg:mt-2 max-lg:mb-2 min-w-0">
              <div
                className="hero-cards-stack w-full max-lg:grid max-lg:grid-cols-2 max-lg:gap-2.5 flex flex-col gap-2.5 sm:gap-3 lg:max-w-[290px] lg:mx-0 lg:mr-2 min-w-0"
                style={{ perspective: enable3d ? '1100px' : undefined, perspectiveOrigin: '50% 50%' }}
              >
                {heroCards.map((card, idx) => {
                  const Icon = card.icon;
                  const s = card.style;
                  const baseTransform = enable3d ? card.tilt : 'none';
                  return (
                    <Link
                      key={card.title}
                      to={card.to}
                      style={{
                        background: s.background,
                        borderColor: s.borderColor,
                        boxShadow: s.boxShadow,
                        transform: baseTransform,
                        transformStyle: 'preserve-3d',
                        animationDelay: `${idx * 100}ms`,
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.boxShadow = s.glowHover;
                        if (enable3d) e.currentTarget.style.transform = card.tiltHover;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.boxShadow = s.boxShadow;
                        e.currentTarget.style.transform = baseTransform;
                      }}
                      className="hero-card-link group relative rounded-2xl border backdrop-blur-xl px-3.5 py-3.5 sm:px-5 sm:py-4 max-lg:min-h-[110px] lg:min-h-[94px] transition-[transform,box-shadow] duration-[400ms] ease-out will-change-transform active:scale-[0.99] lg:active:scale-100 min-w-0"
                    >
                      {/* Arrow button - top right */}
                      <div
                        className="absolute top-3 right-3 w-7 h-7 sm:w-8 sm:h-8 lg:bottom-3.5 lg:top-auto lg:right-3.5 rounded-full flex items-center justify-center transition-all duration-300 group-hover:scale-110"
                        style={{
                          background: s.arrowBg,
                          border: `1px solid ${s.arrowBorder}`,
                          boxShadow: `0 0 10px ${s.arrowBorder}`,
                        }}
                      >
                        <IoArrowForward className="text-white text-sm" />
                      </div>

                      {/* Icon */}
                      <div className="mb-2">
                        <Icon
                          className="hero-card-icon text-3xl sm:text-[2rem]"
                          style={{ color: s.iconColor, filter: s.iconGlow }}
                        />
                      </div>

                      {/* Text content */}
                      <div className="pr-8 lg:pr-0">
                        <div className="hero-card-title font-bold text-white text-[13px] sm:text-[1.05rem] leading-tight tracking-tight">
                          {card.title}
                        </div>
                        <div className="hero-card-desc text-[10px] sm:text-xs text-white/70 leading-snug mt-1 font-normal max-lg:line-clamp-2">
                          {card.desc}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Trust strip — mobile only, white bar like mockup */}
        <div className="relative z-10 lg:hidden w-full bg-white px-5 pt-10 pb-9">
          <p className="text-center text-[10px] font-medium tracking-wide text-slate-400 mb-5">
            Trusted by thousands of learners
          </p>
          <div className="flex items-center justify-center gap-8 max-w-sm mx-auto">
            {[
              { icon: IoPeopleOutline, label: 'Students' },
              { icon: IoSchool, label: 'Parents' },
              { icon: IoBusinessOutline, label: 'Schools' },
            ].map(({ icon: Icon, label }) => (
              <div key={label} className="flex items-center gap-1.5">
                <Icon className="text-slate-400 text-base" aria-hidden />
                <span className="text-[11px] font-medium text-slate-500">{label}</span>
              </div>
            ))}
          </div>
        </div>

      </section>

      <TrialBanner />
      <TodayStrip />
      <HomeLandingSections />

      {/* What are you learning today? */}
      <section className="relative overflow-hidden py-16 lg:py-20 bg-gradient-to-b from-white via-[var(--color-violet-wash)] to-white">
        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-violet-100 text-violet-700 text-[12px] font-extrabold uppercase tracking-[0.14em] shadow-sm">
              <IoSparkles className="text-amber-400" aria-hidden />
              Pick your adventure
            </span>
            <h2 className="mt-4 text-3xl sm:text-4xl font-black text-slate-900">
              What are you learning today?
            </h2>
            <p className="mt-2 text-slate-500 text-[15px]">
              Choose your year and subject to find the right resources for you.
            </p>
          </div>

          {/* Key Stage Selection */}
          <div className="mb-8">
            <p className="text-sm text-slate-500 mb-3">Choose your year / Key stage</p>
            <div className="flex flex-wrap gap-2 sm:gap-3 justify-center">
              {keyStages.map((ks) => {
                const { short, desc, comingSoon } = getKeyStageLabelForCard(ks);
                const id = getKeyStageId(ks);
                const isSelected = selectedKeyStage === id;
                const soon = comingSoon || isComingSoonKeyStage(ks);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleKeyStageSelect(id, isSelected)}
                    className={`px-3 py-2.5 sm:px-6 sm:py-3 rounded-xl border-2 transition-all relative text-sm sm:text-base ${
                      soon
                        ? isSelected
                          ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20'
                          : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                        : isSelected
                          ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-primary/50 hover:text-primary'
                    }`}
                  >
                    <span>{short}</span>
                    {desc && <span className="ml-2 text-sm opacity-80">{desc}</span>}
                    {soon && !isSelected && (
                      <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold uppercase">
                        Soon
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {selectedKeyStageIsSoon && selectedKeyStageObj && (
              <div className="mt-5 flex items-center justify-center gap-3">
                <span className="px-3 py-1.5 bg-primary text-white text-sm font-medium rounded">
                  {selectedKeyStageObj.name}
                </span>
                <span className="text-sm text-slate-500">Coming soon</span>
              </div>
            )}
          </div>

          {/* Subject Selection */}
          {selectedKeyStage && !selectedKeyStageIsSoon && (
          <div className="mb-10">
            <p className="text-sm text-slate-500 mb-3">Choose your subject</p>
            {subjectsLoading && (
              <AppLoadingScreen variant="section" />
            )}
            {!subjectsLoading && subjectsError && (
              <div className="text-center py-6 text-slate-500 text-sm">{subjectsError}</div>
            )}
            {!subjectsLoading && !subjectsError && stageSubjects.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {stageSubjects.map((subj) => {
                const isSelected = selectedSubjects.includes(subj.id);
                const style = getSubjectStyle(subj.name, subj.key);
                const Icon = style.icon;
                const desc = getSubjectDesc(subj.name, subj.key);
                return (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => toggleSubject(subj.id)}
                    className={`p-5 rounded-2xl border-2 text-left transition-all shadow-sm hover:shadow-md ${
                      isSelected
                        ? 'border-primary bg-primary/5 shadow-primary/10'
                        : `${style.color} hover:border-primary/40`
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-12 h-12 rounded-xl ${isSelected ? 'bg-primary text-white' : 'bg-white shadow-sm'} flex items-center justify-center`}>
                        <Icon className={`w-6 h-6 ${isSelected ? 'text-white' : style.iconColor}`} />
                      </div>
                      <div>
                        <h3 className="text-slate-800">{subj.name}</h3>
                        <div className="text-sm text-slate-500 line-clamp-2">{desc}</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            )}
          </div>
          )}

          {/* CTA Button */}
          <div className="text-center">
            {selectedKeyStageIsSoon ? (
              <Link
                to="/coming-soon"
                className="inline-flex items-center justify-center px-10 py-4 rounded-full bg-primary text-white text-lg shadow-xl shadow-primary/25 hover:shadow-2xl hover:shadow-primary/30 hover:-translate-y-0.5 transition-all"
              >
                Coming soon — we&apos;re building this stage
              </Link>
            ) : (
            <button 
              onClick={handleShowResources}
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-8 sm:px-10 py-3.5 sm:py-4 rounded-full bg-gradient-to-r from-violet-600 via-indigo-600 to-[var(--color-primary)] text-white font-bold text-base sm:text-lg shadow-xl shadow-violet-500/30 hover:shadow-2xl hover:-translate-y-0.5 active:scale-95 transition-all"
            >
              Show my resources
              <IoArrowForward aria-hidden />
            </button>
            )}
          </div>
        </div>
      </section>

      {/* Features Strip */}
      <section className="py-14 bg-gradient-to-b from-[var(--color-surface-muted)] to-[var(--color-surface-muted)] border-t border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 lg:gap-8">
            {features.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <div key={idx} className="flex items-center gap-4 p-4 bg-white rounded-3xl shadow-md border-2 border-white hover:shadow-xl hover:-translate-y-1 transition-all duration-300">
                  <div className={`w-[3.25rem] h-[3.25rem] shrink-0 rounded-2xl bg-gradient-to-br ${feat.grad} text-white flex items-center justify-center shadow-md`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-800">{feat.title}</h3>
                    <div className="text-sm text-slate-500">{feat.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
