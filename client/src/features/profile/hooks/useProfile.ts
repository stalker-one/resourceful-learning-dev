import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { canAccessLearnerBoards, hubPathFor } from '../../../core/session';
import { authMe, getSkillQuestSummary, getSkillQuestLeaderboard } from '../../../utils/api.js';
import { updateDisplayName } from '../friendsApi';
import { getProfile, updateProfile, getStreak, markDailyLogin, getCompletedUnits, getGamificationState, getEarnedUnitTrophies, getRevisionPlans, markWeeklyGoalClaimed, addRevisionPlan, updateRevisionPlan } from '../../../utils/profile.js';
import { buildLeaderboard } from '../../../utils/leaderboard.js';
import { rememberStudyGoal, readStudyGoal } from '../../../core/studyGoal';
import { levelFromXp, nextRewardState, OFFICIAL_TROPHIES, trophyUnlocked, ukWeekStartKey, weeklyGoalState } from '../../../core/xp';
import { homeworkByDate as groupHomework, listAssignedHomework, setHomeworkDone, type AssignedHomework } from '../homework';
import type { PlannedSession } from '../weekPlan';
import { useFeature } from '../../../core/features';
import { listExamPlanSessions, type ExamPlanSession } from '../examPlanSessions';
import { plannerEntriesByDate, tally, type PlannerEntry } from '../plannerEntries';
import { dateKey, dateKeyLondon, startOfWeek, weekDaysFrom, weekRangeLabel } from '../utils';

export function useProfile() {
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [summary, setSummary] = useState({ totalPoints: 0, potentialPoints: 0 });
  const [streak, setStreak] = useState({ count: 0, updatedOn: '' });
  const [board, setBoard] = useState<any>({ top: [], me: null, students: [] });
  const [completedUnits, setCompletedUnits] = useState<any[]>([]);
  const doneUnits = useMemo(() => (completedUnits || []).filter((u) => u.completed), [completedUnits]);
  const game = useMemo(() => getGamificationState({ summary, completedUnits: doneUnits, streak }), [summary, doneUnits, streak]);
  const unitTrophies = useMemo(() => getEarnedUnitTrophies(), [completedUnits]);
  const [avatarIcon, setAvatarIcon] = useState('');
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [nameSaving, setNameSaving] = useState(false);
  const [nameNotice, setNameNotice] = useState('');
  const [streakNotice, setStreakNotice] = useState('');
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [plans, setPlans] = useState<any[]>([]);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planModalDate, setPlanModalDate] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<any>(null);
  const [gradeId, setGradeId] = useState('');
  const [showAllTrophies, setShowAllTrophies] = useState(false);
  const [curriculumTick, setCurriculumTick] = useState(0);
  const [homework, setHomework] = useState<AssignedHomework[]>([]);
  const [goalTick, setGoalTick] = useState(0);
  const [examSessions, setExamSessions] = useState<ExamPlanSession[]>([]);
  const examPlanEnabled = useFeature('exam-plan').enabled;

  const progress = useMemo(() => levelFromXp(summary.totalPoints || 0), [summary.totalPoints]);
  const level = progress.level;
  const reward = useMemo(() => nextRewardState(summary.totalPoints || 0), [summary.totalPoints]);

  useEffect(() => {
    const prof = getProfile() || {};
    setAvatarIcon(prof.avatarIcon || '');
    setPlans(getRevisionPlans());
    setGradeId(prof.yearGroup || '');
  }, []);

  // The planner follows the account (#1130): when the sync brings another device's copy, or a
  // Skill Quest topic or past paper ticks a session off, redraw from what is stored.
  useEffect(() => {
    const onPlans = () => {
      const next = getRevisionPlans();
      setPlans(next);
      setSelectedPlan((cur: any) => (cur ? next.find((p: any) => p.id === cur.id) || null : null));
    };
    window.addEventListener('profile:plans', onPlans);
    return () => window.removeEventListener('profile:plans', onPlans);
  }, []);

  // My Exam Planner's exams sit on the same calendar, while that tool is switched on (#1130).
  useEffect(() => {
    if (!examPlanEnabled) {
      setExamSessions([]);
      return undefined;
    }
    let live = true;
    listExamPlanSessions().then((sessions) => {
      if (live) setExamSessions(sessions);
    });
    return () => {
      live = false;
    };
  }, [examPlanEnabled]);

  useEffect(() => {
    const onCurriculum = () => setCurriculumTick((n) => n + 1);
    window.addEventListener('profile:curriculum', onCurriculum);
    return () => window.removeEventListener('profile:curriculum', onCurriculum);
  }, []);

  useEffect(() => {
    const init = async () => {
      const me = await authMe().catch(() => null);
      if (!me?.loggedIn) { navigate('/login?next=/profile', { replace: true }); return; }
      if (!canAccessLearnerBoards(me.user?.role)) { navigate(hubPathFor(me.user?.role), { replace: true }); return; }
      setUser(me.user || null);
      const s = await getSkillQuestSummary().catch(() => null);
      if (s) setSummary({ totalPoints: s?.totalPoints || 0, potentialPoints: s?.potentialPoints || 0 });
      setStreak(getStreak());
      setCompletedUnits(getCompletedUnits());
      const lb = await getSkillQuestLeaderboard(50).catch(() => null);
      if (lb) setBoard({
        top: Array.isArray(lb.top) ? lb.top : [],
        students: Array.isArray(lb.students) ? lb.students : (Array.isArray(lb.top) ? lb.top : []),
        me: lb.me || null,
      });
      const assigned = await listAssignedHomework();
      setHomework(assigned);
    };
    init();
  }, [navigate]);

  const selectAvatar = (icon: string) => {
    setAvatarIcon(icon);
    updateProfile({ avatarIcon: icon });
    window.dispatchEvent(new CustomEvent('profile:avatar', { detail: icon }));
    setShowAvatarPicker(false);
  };

  const startEditingName = () => {
    setNameDraft(user?.displayName || user?.name || '');
    setNameNotice('');
    setEditingName(true);
  };

  const cancelEditingName = () => {
    setEditingName(false);
    setNameDraft('');
    setNameNotice('');
  };

  const saveName = async () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameNotice('Please enter a display name.');
      return;
    }
    setNameSaving(true);
    setNameNotice('');
    try {
      const res = await updateDisplayName(trimmed);
      const nextUser = { ...user, displayName: res.displayName };
      setUser(nextUser);
      setEditingName(false);
      window.dispatchEvent(new CustomEvent('profile:name', { detail: res.displayName }));
    } catch (err: any) {
      setNameNotice(err.message || 'Could not update your display name.');
    } finally {
      setNameSaving(false);
    }
  };

  const claimStreak = () => {
    const before = getStreak();
    const res = markDailyLogin();
    setStreak(res);
    if (before.updatedOn === res.updatedOn && before.count === res.count) {
      setStreakNotice('You already claimed today\'s streak!');
    } else {
      setStreakNotice(`Streak claimed! You're on ${res.count} day${res.count === 1 ? '' : 's'}.`);
    }
    window.setTimeout(() => setStreakNotice(''), 3500);
  };

  const todayKey = dateKeyLondon();
  const streakClaimedToday = streak.updatedOn === todayKey;

  const weekDays = useMemo(() => weekDaysFrom(weekStart), [weekStart]);

  const weekLabel = useMemo(() => weekRangeLabel(weekDays), [weekDays]);

  const plansByDate = useMemo(() => {
    const map: Record<string, any[]> = {};
    (plans || []).forEach((p) => {
      if (!map[p.date]) map[p.date] = [];
      map[p.date].push(p);
    });
    Object.values(map).forEach((list) => list.sort((a, b) => String(a.time).localeCompare(String(b.time))));
    return map;
  }, [plans]);

  const homeworkMap = useMemo(() => groupHomework(homework), [homework]);

  const studyGoal = useMemo(
    () => (user?.id ? readStudyGoal(String(user.id)) : null),
    [user?.id, goalTick],
  );

  /** Every task on each day: own sessions, teacher homework and exams (#1130). */
  const entriesByDate = useMemo(
    () => plannerEntriesByDate(plans || [], homework, examSessions),
    [plans, homework, examSessions],
  );

  const examByDate = useMemo(() => {
    const map: Record<string, ExamPlanSession[]> = {};
    examSessions.forEach((s) => {
      (map[s.date] ??= []).push(s);
    });
    return map;
  }, [examSessions]);

  const weekStats = useMemo(() => {
    const week = tally(weekDays.flatMap((d) => entriesByDate[dateKey(d)] ?? []));
    return {
      sessions: week.tasks,
      completed: week.done,
      totalMins: week.minutes,
      doneMinutes: week.doneMinutes,
      hours: Math.floor(week.minutes / 60),
      mins: week.minutes % 60,
    };
  }, [entriesByDate, weekDays]);

  const setStudyGoal = (minutes: number) => {
    if (!user?.id) return;
    rememberStudyGoal(String(user.id), minutes, 'student');
    setGoalTick((n) => n + 1);
  };

  const openHomework = (item: AssignedHomework) => {
    // A past paper's PDF is somewhere else entirely; everything else is a page here (#934).
    if (/^https?:/i.test(item.href)) {
      window.open(item.href, '_blank', 'noopener');
      return;
    }
    navigate(item.href || `/worksheets/${encodeURIComponent(item.id)}`);
  };

  /** Tick a past paper done or not; the list moves first and puts it back if the save fails. */
  const toggleHomeworkDone = (item: AssignedHomework) => {
    const next = !item.done;
    const flip = (done: boolean) =>
      setHomework((list) => list.map((h) => (h.id === item.id && h.kind === item.kind ? { ...h, done } : h)));
    flip(next);
    setHomeworkDone(item.id, next).catch(() => flip(!next));
  };

  /** Tick a session done or not, from the Today strip (#1031). */
  const togglePlanDone = (plan: { id: string; completed?: boolean }) => {
    updateRevisionPlan(plan.id, { completed: !plan.completed });
    setPlans(getRevisionPlans());
  };

  /** Tick any task on the calendar: a session or a teacher's homework. An exam is not ticked off. */
  const toggleEntry = (entry: PlannerEntry) => {
    if (entry.plan) {
      togglePlanDone(entry.plan);
      return;
    }
    if (entry.homework?.canTick) toggleHomeworkDone(entry.homework);
  };

  /** Start a task where it is done: the Skill Quest topic, the past papers, the homework, the plan. */
  const openEntry = (entry: PlannerEntry) => {
    if (entry.homework) {
      openHomework(entry.homework);
      return;
    }
    if (entry.exam) {
      navigate('/exam-plan');
      return;
    }
    const plan = entry.plan;
    if (!plan) return;
    if (plan.topicId) navigate(`/skill-quest/topic/${encodeURIComponent(plan.topicId)}`);
    else if (plan.unitId) navigate(`/skill-quest?unit=${encodeURIComponent(plan.unitId)}`);
    else if (plan.pastPaperId) navigate('/past-papers');
    else setSelectedPlan(plan);
  };

  /** Plan my week (#1031): every session the dialog previewed, in one go. */
  const addWeekPlan = (sessions: PlannedSession[]) => {
    sessions.forEach((session) => addRevisionPlan(session));
    setPlans(getRevisionPlans());
  };

  /** Subjects the student already plans or has homework in, for Plan my week's chips. */
  const knownSubjects = useMemo(
    () => [...new Set([...(plans || []).map((p) => String(p.subject || '')), ...homework.map((h) => h.subject)])]
      .filter((s) => s && s !== 'Other' && s !== 'Homework'),
    [plans, homework],
  );

  const openPlanModal = (d: Date) => {
    setPlanModalDate(dateKey(d || weekDays[0]));
    setPlanModalOpen(true);
  };

  const refreshPlans = () => {
    const next = getRevisionPlans();
    setPlans(next);
    setSelectedPlan((cur: any) => (cur ? next.find((p: any) => p.id === cur.id) || null : null));
  };

  const trophyProgress = useMemo(() => ({
    topics: game.topicsCompleted || 0,
    perfectQuizzes: game.quizWins || 0,
    unitTests: game.quizWins || 0,
    streak: game.streakCount || 0,
    points: game.points || 0,
  }), [game]);

  const showroom = useMemo(() => OFFICIAL_TROPHIES.map((trophy) => ({
    ...trophy,
    unlocked: trophyUnlocked(trophy.need, trophyProgress),
  })), [trophyProgress]);

  const ranked = useMemo(() => buildLeaderboard({
    scope: 'year',
    period: 'week',
    realRows: board.students,
    meUser: board.me,
    summary,
    avatar: avatarIcon,
  }), [board.students, board.me, summary, avatarIcon, curriculumTick]);

  const weekly = useMemo(() => weeklyGoalState(Number(board.me?.pointsWeek || ranked.me?.pointsWeek || 0)), [board.me, ranked.me]);

  useEffect(() => {
    if (!weekly.reached) return;
    markWeeklyGoalClaimed(ukWeekStartKey());
  }, [weekly.reached]);

  const totalAchievements = showroom.length;
  const earnedAchievements = showroom.filter((item) => item.unlocked).length;

  return {
    user,
    summary,
    streak,
    board,
    game,
    unitTrophies,
    avatarIcon,
    showAvatarPicker,
    setShowAvatarPicker,
    editingName,
    nameDraft,
    setNameDraft,
    nameSaving,
    nameNotice,
    streakNotice,
    weekStart,
    setWeekStart,
    plans,
    planModalOpen,
    setPlanModalOpen,
    planModalDate,
    setPlanModalDate,
    selectedPlan,
    setSelectedPlan,
    gradeId,
    level,
    progress,
    reward,
    weekly,
    rank: ranked.me?.rank || 0,
    yearLabel: ranked.yearLabel,
    selectAvatar,
    startEditingName,
    cancelEditingName,
    saveName,
    claimStreak,
    todayKey,
    streakClaimedToday,
    weekDays,
    weekLabel,
    plansByDate,
    weekStats,
    homework,
    homeworkByDate: homeworkMap,
    studyGoal,
    entriesByDate,
    examByDate,
    toggleEntry,
    openEntry,
    examPlanEnabled,
    setStudyGoal,
    openHomework,
    toggleHomeworkDone,
    togglePlanDone,
    addWeekPlan,
    knownSubjects,
    openPlanModal,
    refreshPlans,
    showroom,
    showAllTrophies,
    setShowAllTrophies,
    totalAchievements,
    earnedAchievements,
  };
}
