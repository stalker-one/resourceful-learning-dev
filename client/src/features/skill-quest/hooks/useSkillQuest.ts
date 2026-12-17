import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  authMe,
  getSkillQuestSubjects,
  getSkillsByUnit,
  getSkillQuestSummary,
  getSkillQuestQuizForUnit,
  getMyLastQuizAttempt,
  getPublicKeyStages,
} from '../../../utils/api.js';
import {
  rememberLastActivity,
  getProfile,
  getLastActivity,
  updateUnitProgress,
  updateProfile,
  getEarnedUnitTrophies,
  resolveUnitTrophyImage,
  getTopicEngagement,
} from '../../../utils/profile.js';
import {
  gradeMatchesYear,
  isEarlyYearsYearLabel,
  pickLearnerGradeId,
  readLearnerCurriculum,
  resolveGradeIdFromKeyStages,
} from '../../../utils/learnerCurriculum';
import { buildSkillQuestQuizNavigation, currentPath } from '../../../utils/navigation.js';
import { levelFromXp } from '../../../core/xp';
import {
  skillResourceFlags,
  topicCountsTowardUnitProgress,
} from '../../../core/skill-quest/topicEngagement';
import { getGradesForKeyStage, isEyfsKeyStage, KEY_STAGE_IDS } from '../../../utils/keyStages.js';
import {
  canPreviewFinalChallenge,
  finalChallengeUnlocked,
  type FinalChallengePreviewUser,
} from '../finalChallengePreview';
import {
  dedupeAndOrderSubjects,
  dedupeUnits,
  getSubjectTheme,
  isEnglishComingSoon,
  partitionUnitTopics,
  pickSubjectToRestore,
  pickUnitToRestore,
} from '../utils';
import type { GradeOption, SkillQuestSkill, SkillQuestSubject, SkillQuestUnit } from '../types';

export type SkillQuestPageProps = {
  keyStageId?: string;
  initialGradeId?: string;
  showHero?: boolean;
};

export function useSkillQuest({
  keyStageId = '',
  initialGradeId = '',
  showHero = true,
}: SkillQuestPageProps = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const search = new URLSearchParams(location.search || '');
  const embedGradeId = search.get('grade') || '';
  const embedKeyStageId = search.get('keyStage') || '';
  const embedYear = search.get('year') || '';
  const embedSubjectId = search.get('subject') || '';
  const embedUnitId = search.get('unit') || '';
  const effectiveKeyStageId = keyStageId || embedKeyStageId || '';
  const effectiveInitialGradeId = initialGradeId || embedGradeId || '';
  const embeddedSkillQuest = location.pathname.includes('/packs') && search.get('view') === 'skillquest';
  const cardClass = 'bg-white rounded-2xl shadow-sm border border-slate-100';
  const [loggedIn, setLoggedIn] = useState(false);
  const [sessionUser, setSessionUser] = useState<FinalChallengePreviewUser | null>(null);
  const [subjects, setSubjects] = useState<SkillQuestSubject[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedSubjectKey, setSelectedSubjectKey] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [selectedUnitName, setSelectedUnitName] = useState('');
  const [skills, setSkills] = useState<SkillQuestSkill[]>([]);
  const [loadingSkills, setLoadingSkills] = useState(false);
  const [error, setError] = useState('');
  const [keyStages, setKeyStages] = useState<any[]>([]);
  const [selectedGradeId, setSelectedGradeId] = useState('');
  const [summary, setSummary] = useState({ totalPoints: 0, potentialPoints: 0 });
  const [unitQuiz, setUnitQuiz] = useState<{ id?: string } | null>(null);
  const [unitRemark, setUnitRemark] = useState('not_started');
  const [avatarIcon, setAvatarIcon] = useState(() => getProfile()?.avatarIcon || '');
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [showAllTopics, setShowAllTopics] = useState(false);
  const [openGradePicker, setOpenGradePicker] = useState(false);
  const requestSeqRef = useRef(0);
  const subjectsReqRef = useRef(0);
  const lastRef = useRef<any>(null);
  const gradeOptionsRef = useRef<GradeOption[]>([]);
  const subjectsLoadingRef = useRef(false);
  const skillsLenRef = useRef(0);
  const [engagementVersion, setEngagementVersion] = useState(0);

  /**
   * One direction at a time between the board and the URL (#1086).
   *
   * The year lives in this hook, in the URL and in the Resources page's own copy, and the router
   * applies URL changes as a low-priority transition, so the three land in different commits. On a
   * slower device a stale copy used to overwrite the learner's pick; the board then wrote that
   * back to the URL, the URL corrected the board, and the page flickered until the timing happened
   * to line up. So a query string this hook wrote is an echo, never an instruction, and only a URL
   * that came from somewhere else (a link, Back, the key-stage menu) can change the selection.
   */
  const ownUrlsRef = useRef(new Set<string>());
  /** The year the learner just chose, until the URL has caught up with it. */
  const pickedGradeRef = useRef('');
  const seededRef = useRef(false);
  /** Subject and unit asked for by a URL we did not write; our own echoes do not count. */
  const urlHintsRef = useRef({ subject: '', unit: '' });
  const urlIsOurs = ownUrlsRef.current.has(location.search);
  if (!urlIsOurs && !pickedGradeRef.current) {
    urlHintsRef.current = { subject: embedSubjectId, unit: embedUnitId };
  }
  const urlSubjectHint = urlHintsRef.current.subject;
  const urlUnitHint = urlHintsRef.current.unit;

  // Once a write has landed, the ones before it can no longer arrive; a foreign URL ends them all.
  useEffect(() => {
    const own = ownUrlsRef.current;
    if (!own.has(location.search)) {
      own.clear();
      return;
    }
    for (const url of own) {
      if (url === location.search) break;
      own.delete(url);
    }
  }, [location.search]);

  useEffect(() => {
    const onEngagement = () => setEngagementVersion((v) => v + 1);
    window.addEventListener('profile:topic-engagement', onEngagement);
    return () => window.removeEventListener('profile:topic-engagement', onEngagement);
  }, []);

  const topicCountsForUnit = (skill: SkillQuestSkill) => {
    const eng = getTopicEngagement(skill.id);
    // The server always sends a status, defaulting to `not_started` itself; the type says it is
    // optional, and an absent one must not count towards the unit either way.
    return topicCountsTowardUnitProgress(skill.status ?? 'not_started', eng, skillResourceFlags(skill));
  };

  // Auth + key stages once. Re-fetching on every grade/URL change rebuilds `gradeOptions` and
  // re-fires the force/URL effects mid KS switch, which is what made Coming Soon and the year
  // picker thrash (#909).
  useEffect(() => {
    const init = async () => {
      try {
        const me = await authMe();
        setLoggedIn(!!me?.loggedIn);
        setSessionUser(me?.loggedIn && me?.user ? me.user : null);
      } catch {
        setLoggedIn(false);
        setSessionUser(null);
      }
      const ks = await getPublicKeyStages().catch(() => []);
      setKeyStages(Array.isArray(ks) ? ks : []);
    };
    init();
  }, []);

  // Seed selection from URL / props without touching the key-stage catalogue.
  useEffect(() => {
    if (urlIsOurs || pickedGradeRef.current) return;
    // Last activity is where a visit starts. Applying it again later put a subject from another
    // year on the board while the new year loaded, which is what blanked it (#1086).
    const firstRun = !seededRef.current;
    seededRef.current = true;
    const prof = getProfile() || {};
    const last = getLastActivity();
    if (effectiveInitialGradeId) setSelectedGradeId(effectiveInitialGradeId);
    else if (firstRun && prof?.yearGroup && !String(readLearnerCurriculum().yearGroupName || '').trim()) {
      setSelectedGradeId(prof.yearGroup);
    }
    const subjectHint = embedSubjectId || (firstRun ? last?.subjectId : '') || '';
    const unitHint = embedUnitId || (firstRun ? last?.unitId : '') || '';
    if (subjectHint) setSelectedSubjectId(subjectHint);
    if (unitHint) {
      setSelectedUnitId(unitHint);
      setSelectedUnitName(last?.unitName || '');
    }
    lastRef.current = {
      ...(last || {}),
      ...(subjectHint ? { subjectId: subjectHint } : {}),
      ...(unitHint ? { unitId: unitHint, unitName: last?.unitName || '' } : {}),
      gradeId: effectiveInitialGradeId || last?.gradeId || prof?.yearGroup || '',
    };
  }, [effectiveInitialGradeId, embedSubjectId, embedUnitId, urlIsOurs]);

  useEffect(() => {
    const loadSummary = async () => {
      if (!loggedIn) return;
      try {
        const s = await getSkillQuestSummary();
        setSummary({ totalPoints: s?.totalPoints || 0, potentialPoints: s?.potentialPoints || 0 });
      } catch {
        setSummary((cur) => cur);
      }
    };
    loadSummary();
  }, [loggedIn]);

  /**
   * Every year the CMS knows about, grouped by key stage and in school order (EYFS → Year 6 →
   * Year 7-9 → GCSE → A Levels). Resources offers the whole list, so Skill Quest does too: a
   * learner whose profile has no year should still be one click from theirs, not stuck in the
   * first key stage that happens to come back.
   */
  const gradeOptions: GradeOption[] = useMemo(() => {
    const stageRank = (name: string) => {
      const n = name.toLowerCase();
      if (n.includes('early') || n.includes('eyfs')) return 0;
      if (n.includes('ks1') || n.includes('ks 1')) return 1;
      if (n.includes('ks2') || n.includes('ks 2')) return 2;
      if (n.includes('ks3') || n.includes('ks 3')) return 3;
      if (n.includes('ks4') || n.includes('gcse')) return 4;
      if (n.includes('ks5') || n.includes('a level')) return 5;
      return 6;
    };
    const yearNum = (name: string | undefined) => {
      const m = String(name || '').match(/(\d{1,2})/);
      return m ? parseInt(m[1], 10) : null;
    };

    const stages = (Array.isArray(keyStages) ? keyStages : []) as Array<{
      id: string;
      name?: string;
      grades?: GradeOption[];
    }>;
    const catalogue: GradeOption[] = stages
      .slice()
      .sort((a, b) => stageRank(String(a.name || '')) - stageRank(String(b.name || '')))
      .flatMap((ks) => (Array.isArray(ks.grades) ? ks.grades : [])
        .filter((g) => g?.id)
        .map((g) => ({ id: g.id, name: g.name, keyStage: String(ks.name || '').trim() })));
    // A single key stage in the URL (an embedded picker) still narrows the list. Keep the stage
    // *name* on scoped rows — wiping it made SkillQuestPage bounce between name and mongo id,
    // which flicked Coming Soon / LowerYears banners during a KS switch (#909).
    const yearHint = embedYear || String(readLearnerCurriculum().yearGroupName || '').trim();
    const gradeHint = effectiveInitialGradeId;
    const stageMeta = stages.find((ks) => String(ks.id || '') === String(effectiveKeyStageId || ''));
    const stageName = String(stageMeta?.name || '').trim();
    const scoped: GradeOption[] | null = effectiveKeyStageId
      ? getGradesForKeyStage(keyStages, effectiveKeyStageId).map((g: GradeOption) => ({
          ...g,
          keyStage: stageName,
        }))
      : null;
    // Hardcoded EYFS ids can miss production grades — fold every EYFS year into the pool (#798).
    const eyfsPool: GradeOption[] = stages
      .filter((ks) => isEyfsKeyStage(ks) || String(ks.id || '') === KEY_STAGE_IDS.eyfs)
      .flatMap((ks) => (Array.isArray(ks.grades) ? ks.grades : [])
        .filter((g) => g?.id)
        .map((g) => ({ id: g.id, name: g.name, keyStage: String(ks.name || 'EYFS').trim() })));
    const scopedKeepsYear = !yearHint || scoped?.some((grade) => gradeMatchesYear(String(grade.name || ''), yearHint));
    const scopedKeepsGrade = !gradeHint || scoped?.some((grade) => grade.id === gradeHint);
    // While Packs has locked a key stage, stay scoped even if year/grade hints briefly disagree
    // mid-transition — opening the full catalogue is what made the year picker flash (#909).
    // Fall back to the catalogue only when the stage has no grades, or when we are not embedded
    // under a KS and need the whole list so Back cannot land on an empty board (#769).
    const pool: GradeOption[] = (() => {
      if (scoped && scoped.length) {
        if (scopedKeepsYear && scopedKeepsGrade) return scoped.slice();
        if (embeddedSkillQuest || (gradeHint && scoped.some((grade) => grade.id === gradeHint))) {
          return scoped.slice();
        }
      }
      return catalogue.slice();
    })();
    if (isEarlyYearsYearLabel(yearHint) || effectiveKeyStageId === KEY_STAGE_IDS.eyfs) {
      const seenEyfs = new Set(pool.map((g) => g.id));
      eyfsPool.forEach((grade) => {
        if (!seenEyfs.has(grade.id)) {
          seenEyfs.add(grade.id);
          pool.push(grade);
        }
      });
    }

    const seen = new Set<string>();
    return pool.filter((g) => g.id && !seen.has(g.id) && seen.add(g.id)).sort((a, b) => {
      const rank = stageRank(String(a.keyStage || a.name || '')) - stageRank(String(b.keyStage || b.name || ''));
      if (rank !== 0) return rank;
      const ya = yearNum(a.name);
      const yb = yearNum(b.name);
      if (ya != null && yb != null && ya !== yb) return ya - yb;
      return String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true });
    });
  }, [effectiveInitialGradeId, effectiveKeyStageId, embedYear, embeddedSkillQuest, keyStages]);

  gradeOptionsRef.current = gradeOptions;

  useEffect(() => {
    // The learner's pick stands while the URL and the host page catch up with it (#1086).
    if (urlIsOurs || pickedGradeRef.current) return;
    if (!gradeOptions.length) {
      // Keep a URL grade while key stages are still loading — clearing here blanks the board (#769).
      if (keyStages.length) setSelectedGradeId('');
      return;
    }
    // Back / deep link: the grade in the URL wins over a stale account year (#769).
    // Do not depend on selectedGradeId — that fought the year picker before the URL could sync.
    if (effectiveInitialGradeId && gradeOptions.some((g) => g.id === effectiveInitialGradeId)) {
      setSelectedGradeId(effectiveInitialGradeId);
      return;
    }
    setSelectedGradeId((current) => {
      if (current && gradeOptions.some((g) => g.id === current)) return current;
      const prof = getProfile() || {};
      const last = lastRef.current || {};
      const yearName = embedYear || String(readLearnerCurriculum().yearGroupName || prof.yearGroupName || '').trim();
      const resolved = resolveGradeIdFromKeyStages(keyStages, yearName, effectiveKeyStageId);
      if (resolved && gradeOptions.some((g) => g.id === resolved)) return resolved;
      return pickLearnerGradeId(gradeOptions, {
        yearName,
        preferredIds: [effectiveInitialGradeId, resolved, prof?.yearGroup, last?.gradeId],
        keyStageHint: effectiveKeyStageId,
      });
    });
  }, [gradeOptions, effectiveInitialGradeId, effectiveKeyStageId, embedYear, keyStages, keyStages.length, urlIsOurs]);

  useEffect(() => {
    const loadSubjectsForGrade = async () => {
      if (!selectedGradeId) {
        setSubjects([]);
        setSelectedSubjectId('');
        setSelectedSubjectKey('');
        setSelectedUnitId('');
        setSelectedUnitName('');
        return;
      }
      const tag = ++subjectsReqRef.current;
      subjectsLoadingRef.current = true;
      setSubjectsLoading(true);
      try {
        const res = await getSkillQuestSubjects(selectedGradeId);
        const deduped = dedupeAndOrderSubjects(res?.subjects);
        if (tag !== subjectsReqRef.current) return;
        setSubjects(deduped);
        const last = lastRef.current || getLastActivity() || {};
        const prof = getProfile() || {};
        const pref = Array.isArray(prof?.subjectPrefs) ? prof.subjectPrefs : [];
        const urlSubjectId = urlSubjectHint;
        const urlUnitId = urlUnitHint;
        // Read options from a ref so catalogue↔scoped identity churn does not re-fetch subjects
        // and blank the topics / Resume panel mid KS switch (#914).
        const options = gradeOptionsRef.current;
        const gradeMeta = options.find((g) => g.id === selectedGradeId);
        const stageHint = gradeMeta?.keyStage || effectiveKeyStageId || embedKeyStageId || '';
        const yearLabel = String(gradeMeta?.name || embedYear || '').trim();
        const openable = (s: SkillQuestSubject) => !isEnglishComingSoon(s, stageHint, yearLabel);
        const chosen = pickSubjectToRestore(
          deduped,
          {
            urlSubjectId,
            currentSubjectId: selectedSubjectId,
            lastSubjectId: last?.subjectId,
            lastSubjectKey: last?.subjectKey,
            lastUnitId: last?.unitId,
            prefSubjectIds: pref,
          },
          openable,
        );
        const chosenId = chosen?.id || '';
        const chosenKey = chosen?.key || '';
        const units = dedupeUnits(chosen?.unitObjs);
        const nextUnit = pickUnitToRestore(units, {
          urlUnitId,
          currentUnitId: selectedUnitId,
          lastUnitId: last?.unitId,
        });
        setSelectedSubjectId(chosenId);
        setSelectedSubjectKey(chosenKey);
        setSelectedUnitId(nextUnit?.id || '');
        setSelectedUnitName(nextUnit?.name || '');
      } catch {
        if (tag !== subjectsReqRef.current) return;
        setSubjects([]);
        setSelectedSubjectId('');
        setSelectedSubjectKey('');
        setSelectedUnitId('');
        setSelectedUnitName('');
      } finally {
        if (tag === subjectsReqRef.current) {
          subjectsLoadingRef.current = false;
          setSubjectsLoading(false);
        }
      }
    };
    loadSubjectsForGrade();
    // gradeOptions / stage hints are read via refs — including them re-ran this on every scoped
    // catalogue flip and reloaded topics twice per KS switch (#914). The hints ignore our own URL
    // writes, or saving the chosen subject would fetch the subjects all over again (#1086).
  }, [selectedGradeId, urlSubjectHint, urlUnitHint]);

  const selectedSubject = useMemo(() => subjects.find((x) => x.id === selectedSubjectId) || null, [subjects, selectedSubjectId]);
  const selectedGradeName = useMemo(() => gradeOptions.find((g) => g.id === selectedGradeId)?.name || '', [gradeOptions, selectedGradeId]);
  const unitsForSubject = useMemo(() => dedupeUnits(selectedSubject?.unitObjs), [selectedSubject]);

  useEffect(() => {
    if (!selectedSubjectId) return;
    if (unitsForSubject.length === 0) {
      setSelectedUnitId('');
      setSelectedUnitName('');
      return;
    }
    if (selectedUnitId && unitsForSubject.find((u) => u.id === selectedUnitId)) return;
    const last = lastRef.current || getLastActivity() || {};
    const nextUnit = pickUnitToRestore(unitsForSubject, {
      urlUnitId: embedUnitId,
      currentUnitId: selectedUnitId,
      lastUnitId: last?.unitId,
    });
    setSelectedUnitId(nextUnit?.id || '');
    setSelectedUnitName(nextUnit?.name || '');
  }, [unitsForSubject, selectedSubjectId, selectedUnitId, embedUnitId]);

  useEffect(() => {
    if (!selectedGradeId) return;
    updateProfile({ yearGroup: selectedGradeId });
  }, [selectedGradeId]);

  // Keep grade / year / subject / unit in the URL so Back returnTo matches the board (#769).
  // Do not strip subject/unit while they are still hydrating — that forced unit 1 on Back (#800).
  useEffect(() => {
    if (!selectedGradeId || !gradeOptions.some((g) => g.id === selectedGradeId)) return;
    const params = new URLSearchParams(location.search || '');
    const urlGrade = params.get('grade');
    // The learner chose this year and the URL still names the one before it.
    const pickPending = pickedGradeRef.current === selectedGradeId && urlGrade !== selectedGradeId;
    if (pickedGradeRef.current && urlGrade === pickedGradeRef.current) pickedGradeRef.current = '';
    const stageRow = (Array.isArray(keyStages) ? keyStages : []).find((ks: { id?: string; grades?: { id?: string }[] }) => (
      Array.isArray(ks?.grades) && ks.grades.some((g) => g?.id === selectedGradeId)
    ));
    const stageOfSelected = String(stageRow?.id || '').trim();
    // Packs already advanced keyStage+grade in the URL, but local selectedGradeId can lag one
    // render. Writing the *old* grade's stage back is what bounced Coming Soon / Select Year
    // between the two KS (#909). Wait until local grade matches the props grade.
    const propsGradeReady = Boolean(
      effectiveInitialGradeId && gradeOptions.some((g) => g.id === effectiveInitialGradeId),
    );
    if (
      embeddedSkillQuest
      && effectiveKeyStageId
      && propsGradeReady
      && selectedGradeId !== effectiveInitialGradeId
      && !pickPending
    ) {
      return;
    }
    // Prefer the stage of the grade the learner is on; fall back to the Packs-owned KS.
    const nextKeyStage = String(stageOfSelected || effectiveKeyStageId || '').trim();
    let dirty = false;
    const setIfPresent = (key: string, value: string) => {
      if (!value) return;
      if (params.get(key) !== value) {
        params.set(key, value);
        dirty = true;
      }
    };
    if (embeddedSkillQuest) setIfPresent('view', 'skillquest');
    setIfPresent('grade', selectedGradeId);
    setIfPresent('year', selectedGradeName);
    setIfPresent('keyStage', nextKeyStage);
    // A subject and unit belong to one year, so the old ones do not travel to the new year.
    if (pickPending) {
      params.delete('subject');
      params.delete('unit');
    }
    // While subjects load, the selection still describes the previous year: wait for the real one.
    if (!subjectsLoadingRef.current) {
      setIfPresent('subject', selectedSubjectId);
      setIfPresent('unit', selectedUnitId);
    }
    if (!dirty) return;
    const qs = params.toString();
    const query = qs ? `?${qs}` : '';
    const hash = location.hash || `#skill-quest`;
    // Re-added so the set stays in the order the writes were made.
    ownUrlsRef.current.delete(query);
    ownUrlsRef.current.add(query);
    navigate(`${location.pathname}${query}${hash}`, { replace: true });
  }, [
    embeddedSkillQuest,
    effectiveInitialGradeId,
    effectiveKeyStageId,
    gradeOptions,
    keyStages,
    location.hash,
    location.pathname,
    location.search,
    navigate,
    selectedGradeId,
    selectedGradeName,
    selectedSubjectId,
    selectedUnitId,
    subjectsLoading,
  ]);

  useEffect(() => {
    if (!selectedSubjectId) return;
    updateProfile({ lastSubjectId: selectedSubjectId });
  }, [selectedSubjectId]);

  useEffect(() => {
    const run = async () => {
      if (!selectedSubjectId || !selectedUnitId) {
        // Subjects are still hydrating after a KS/grade change — keep the previous topics and
        // Resume card instead of flashing empty (#914).
        if (subjectsLoadingRef.current) return;
        skillsLenRef.current = 0;
        setSkills([]);
        setUnitQuiz(null);
        setUnitRemark('not_started');
        setLoadingSkills(false);
        return;
      }
      const tag = ++requestSeqRef.current;
      // Soft refresh: skeleton only when the panel has nothing to show yet (#914).
      if (skillsLenRef.current === 0) setLoadingSkills(true);
      setError('');
      try {
        const res = await getSkillsByUnit({ subjectId: selectedSubjectId, unitId: selectedUnitId });
        const raw = Array.isArray(res?.skills) ? res.skills : [];
        const seen = new Set<string>();
        const list: SkillQuestSkill[] = [];
        raw.forEach((s: SkillQuestSkill) => {
          if (s?.id && !seen.has(s.id)) {
            seen.add(s.id);
            list.push(s);
          }
        });
        if (tag !== requestSeqRef.current) return;
        skillsLenRef.current = list.length;
        setSkills(list);
        let remark = 'not_started';
        let unitQuizPayload: { id?: string } | null = null;
        try {
          const q = await getSkillQuestQuizForUnit(selectedUnitId);
          if (tag !== requestSeqRef.current) return;
          unitQuizPayload = q || null;
          setUnitQuiz(unitQuizPayload);
          if (loggedIn && unitQuizPayload?.id) {
            const last = await getMyLastQuizAttempt(unitQuizPayload.id).catch(() => null);
            if (tag !== requestSeqRef.current) return;
            remark = last?.status || 'not_started';
          }
        } catch {
          unitQuizPayload = null;
          setUnitQuiz(null);
        }
        setUnitRemark(remark);
        const { learningTopics: learningList, finalTestTopic: finalTopic } = partitionUnitTopics(
          list,
          Boolean(unitQuizPayload?.id),
        );
        const completed = learningList.filter((s) => topicCountsForUnit(s)).length;
        const trophyTopic = finalTopic || (list.length ? list[list.length - 1] : null);
        const trophy = resolveUnitTrophyImage({
          gradeName: selectedGradeName || '',
          subjectName: selectedSubject?.name || '',
          unitName: selectedUnitName || '',
          trophyImageUrl: trophyTopic?.trophyImageUrl || '',
          unitIndex: unitsForSubject.findIndex((u) => u.id === selectedUnitId),
        });
        updateUnitProgress({
          gradeId: selectedGradeId || '',
          subjectId: selectedSubjectId || '',
          unitId: selectedUnitId,
          unitName: selectedUnitName || '',
          subjectName: selectedSubject?.name || '',
          gradeName: selectedGradeName || '',
          topicsCompleted: completed,
          totalTopics: learningList.length,
          quizStatus: remark,
          trophyImageUrl: trophy.kind === 'image' ? trophy.src : '',
        });
      } catch {
        if (tag !== requestSeqRef.current) return;
        setSkills([]);
        setError('Unable to load this unit. Please try another one.');
      } finally {
        if (tag === requestSeqRef.current) setLoadingSkills(false);
      }
    };
    run();
  }, [selectedSubjectId, selectedUnitId, selectedUnitName, selectedGradeId, loggedIn, selectedSubject, selectedGradeName, unitsForSubject, engagementVersion]);

  useEffect(() => {
    setShowAllTopics(false);
  }, [selectedUnitId]);

  const selectedUnitIndex = useMemo(() => unitsForSubject.findIndex((u) => u.id === selectedUnitId), [unitsForSubject, selectedUnitId]);
  const { learningTopics, finalTestTopic } = useMemo(
    () => partitionUnitTopics(skills, Boolean(unitQuiz?.id)),
    [skills, unitQuiz],
  );
  const completedTopics = useMemo(
    () => learningTopics.filter((s) => topicCountsForUnit(s)).length,
    [learningTopics, engagementVersion, skills],
  );
  const totalTopics = useMemo(() => learningTopics.length, [learningTopics]);
  const previewFinalChallenge = useMemo(() => canPreviewFinalChallenge(sessionUser), [sessionUser]);
  const canStartFinal = useMemo(
    () => finalChallengeUnlocked({
      hasChallenge: !!(unitQuiz?.id || finalTestTopic),
      topicsComplete: totalTopics > 0 && completedTopics >= totalTopics,
      preview: previewFinalChallenge,
    }),
    [totalTopics, completedTopics, unitQuiz, finalTestTopic, previewFinalChallenge],
  );
  const unitQuizDisabled = useMemo(() => !canStartFinal, [canStartFinal]);
  const trophySourceTopic = finalTestTopic || (skills.length ? skills[skills.length - 1] : null);
  const unitTrophy = useMemo(
    () => resolveUnitTrophyImage({
      gradeName: selectedGradeName || '',
      subjectName: selectedSubject?.name || '',
      unitName: selectedUnitName || '',
      trophyImageUrl: trophySourceTopic?.trophyImageUrl || '',
      unitIndex: selectedUnitIndex,
    }),
    [selectedGradeName, selectedSubject, selectedUnitName, trophySourceTopic, selectedUnitIndex],
  );
  /** Image path or gamification icon key — usable as avatar once Final Challenge unlocks (#806). */
  const unitTrophySrc = unitTrophy.src || '';
  const usingTrophyAvatar = Boolean(unitTrophySrc) && avatarIcon === unitTrophySrc;
  const setTrophyAsAvatar = () => {
    if (!canStartFinal || !unitTrophySrc) return;
    updateProfile({ avatarIcon: unitTrophySrc });
    setAvatarIcon(unitTrophySrc);
    window.dispatchEvent(new CustomEvent('profile:avatar', { detail: unitTrophySrc }));
  };
  const unitQuizLabel = useMemo(() => {
    if (!unitQuiz && !finalTestTopic) return 'No final test available yet';
    const remaining = Math.max(0, totalTopics - completedTopics);
    if (remaining > 0 && !previewFinalChallenge) return `Complete ${remaining} more topics to unlock`;
    if (unitQuiz?.id) return 'Start Course Challenge';
    return 'Open Final Test';
  }, [unitQuiz, finalTestTopic, completedTopics, totalTopics, previewFinalChallenge]);
  const topicsToRender = useMemo(() => {
    const arr = Array.isArray(learningTopics) ? learningTopics : [];
    return showAllTopics ? arr : arr.slice(0, 12);
  }, [learningTopics, showAllTopics]);
  const nextTopic = useMemo(
    () => (learningTopics || []).find((s) => !topicCountsForUnit(s)) || null,
    [learningTopics, engagementVersion],
  );
  const lastActivity = useMemo(() => getLastActivity(), [selectedUnitId, skills]);
  const lastActivityRelative = useMemo(() => {
    const ts = Number(lastActivity?.ts || 0);
    if (!ts) return '';
    const diff = Math.max(0, Date.now() - ts);
    const m = Math.floor(diff / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min${m === 1 ? '' : 's'} ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
    const d = Math.floor(h / 24);
    return `${d} day${d === 1 ? '' : 's'} ago`;
  }, [lastActivity]);
  const earnedUnitTrophies = useMemo(() => getEarnedUnitTrophies(), [unitRemark, completedTopics, totalTopics, selectedUnitId]);
  const levelNumber = useMemo(() => levelFromXp(Number(summary.totalPoints) || 0).level, [summary.totalPoints]);
  const unitProgressPct = useMemo(
    () => (totalTopics ? Math.round((completedTopics / totalTopics) * 100) : 0),
    [completedTopics, totalTopics],
  );
  const activeSubjectTheme = useMemo(() => getSubjectTheme(selectedSubject), [selectedSubject]);
  const ActiveSubjectIcon = activeSubjectTheme.Icon;
  const resumeTopic = nextTopic || (lastActivity?.topicId && learningTopics.find((t) => t.id === lastActivity.topicId)) || null;
  const displayTopicName = resumeTopic?.name || lastActivity?.topicName || selectedUnitName || 'Pick a topic to begin';

  const browsedKeyStageId = useMemo(() => {
    const stageRow = (Array.isArray(keyStages) ? keyStages : []).find((ks: { id?: string; grades?: { id?: string }[] }) => (
      Array.isArray(ks?.grades) && ks.grades.some((g) => g?.id === selectedGradeId)
    ));
    return String(stageRow?.id || effectiveKeyStageId || keyStageId || '').trim();
  }, [effectiveKeyStageId, keyStageId, keyStages, selectedGradeId]);

  const handleBlockClick = (skill: SkillQuestSkill) => {
    if (!loggedIn) {
      navigate('/login');
      return;
    }
    rememberLastActivity({
      gradeId: selectedGradeId || '',
      gradeName: selectedGradeName || '',
      keyStageId: browsedKeyStageId,
      subjectId: selectedSubjectId || '',
      subjectKey: selectedSubjectKey || '',
      subjectName: selectedSubject?.name || '',
      unitId: selectedUnitId || '',
      unitName: selectedUnitName || '',
      topicId: skill.id,
      topicName: skill.name || '',
      route: embeddedSkillQuest ? '/packs' : '/skill-quest',
    });
    navigate(`/skill-quest/topic/${skill.id}`, {
      state: {
        keyStageId: browsedKeyStageId,
        gradeId: selectedGradeId || '',
        gradeName: selectedGradeName || '',
        subjectId: selectedSubjectId || '',
        unitId: selectedUnitId || '',
        returnTo: currentPath(location),
      },
    });
  };

  /** The year picker. The previous year stays on screen until the new one has loaded (#1086). */
  const onSelectGrade = (id: string) => {
    if (!id || id === selectedGradeId) return;
    pickedGradeRef.current = id;
    urlHintsRef.current = { subject: '', unit: '' };
    setSelectedGradeId(id);
  };

  const onSelectUnit = (u: SkillQuestUnit) => {
    setSelectedUnitId(u.id);
    setSelectedUnitName(u.name || '');
    rememberLastActivity({
      gradeId: selectedGradeId || '',
      gradeName: selectedGradeName || '',
      subjectId: selectedSubjectId || '',
      subjectName: selectedSubject?.name || '',
      unitId: u.id,
      unitName: u.name || '',
      route: '/skill-quest',
    });
  };

  const onSelectSubject = (s: SkillQuestSubject) => {
    const stageHint =
      gradeOptions.find((g) => g.id === selectedGradeId)?.keyStage || keyStageId || '';
    if (isEnglishComingSoon(s, stageHint, selectedGradeName)) return;
    setSelectedSubjectId(s.id);
    setSelectedSubjectKey(s.key || '');
    const units = dedupeUnits(s.unitObjs);
    setSelectedUnitId(units[0]?.id || '');
    setSelectedUnitName(units[0]?.name || '');
    rememberLastActivity({
      gradeId: selectedGradeId || '',
      gradeName: selectedGradeName || '',
      subjectId: s.id,
      subjectKey: s.key || '',
      subjectName: s.name || '',
      unitId: units[0]?.id || '',
      unitName: units[0]?.name || '',
      route: embeddedSkillQuest ? '/packs' : '/skill-quest',
    });
  };

  const onStartFinal = () => {
    if (unitQuizDisabled) return;
    if (unitQuiz?.id) {
      navigate(`/quiz/${unitQuiz.id}`, {
        state: buildSkillQuestQuizNavigation(location, {
          gradeId: selectedGradeId,
          keyStageId: browsedKeyStageId,
          subjectId: selectedSubjectId,
          unitId: selectedUnitId,
          gradeName: selectedGradeName,
          title: 'Course Challenge',
        }),
      });
      return;
    }
    if (finalTestTopic) handleBlockClick(finalTestTopic);
  };

  return {
    showHero,
    cardClass,
    subjects,
    subjectsLoading,
    selectedSubjectId,
    selectedGradeName,
    onSelectSubject,
    gradeOptions,
    selectedGradeId,
    onSelectGrade,
    openGradePicker,
    setOpenGradePicker,
    unitsForSubject,
    selectedUnitId,
    onSelectUnit,
    selectedUnitIndex,
    selectedUnitName,
    completedTopics,
    totalTopics,
    loadingSkills,
    error,
    skills,
    topicsToRender,
    handleBlockClick,
    learningTopics,
    showAllTopics,
    setShowAllTopics,
    finalTestTopic,
    canStartFinal,
    unitTrophySrc,
    usingTrophyAvatar,
    setTrophyAsAvatar,
    selectedSubjectKey,
    selectedSubject,
    unitQuizDisabled,
    unitQuizLabel,
    onStartFinal,
    resumeTopic,
    ActiveSubjectIcon,
    displayTopicName,
    lastActivityRelative,
    unitProgressPct,
    summary,
    levelNumber,
    earnedUnitTrophies,
    nextTopic,
  };
}
