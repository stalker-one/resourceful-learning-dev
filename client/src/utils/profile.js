/**
 * The learner's local profile: year group, revision plans, streak, friends, past paper marks.
 *
 * It used to be one key for the whole browser, so two learners sharing a computer saw each
 * other's marks and plans (#1073). Each signed-in account now has its own key,
 * `studentProfile:<userId>`; a guest uses the plain `studentProfile` key. The session sets the
 * owner (`setProfileOwner`) as soon as it knows who is signed in, and the owner is remembered so
 * the first read after a reload already goes to the right account.
 */
const GUEST_KEY = 'studentProfile';
const OWNER_KEY = 'studentProfile.owner';
const MIGRATED_KEY = 'studentProfile.migrated';

const storedOwner = () => {
  try {
    return localStorage.getItem(OWNER_KEY) || null;
  } catch {
    return null;
  }
};

let owner = storedOwner();

const keyFor = (id) => (id ? `${GUEST_KEY}:${id}` : GUEST_KEY);

const readKey = (key) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};
const read = () => readKey(keyFor(owner));
const write = (data) => {
  try {
    localStorage.setItem(keyFor(owner), JSON.stringify(data || {}));
  } catch {
    return;
  }
};

/**
 * Whose profile is read and written. Pass the signed-in user's id, or null when signed out.
 *
 * The profile this browser had before it was split belongs to whoever was using it, and that is
 * almost always the account still signed in when this ships — so it moves to the first account
 * seen, once, and the shared copy is cleared so no later account can inherit it.
 */
export function setProfileOwner(userId) {
  const next = userId ? String(userId) : null;
  if (next === owner) return;
  owner = next;
  try {
    if (next) {
      localStorage.setItem(OWNER_KEY, next);
      if (!localStorage.getItem(MIGRATED_KEY)) {
        localStorage.setItem(MIGRATED_KEY, '1');
        const legacy = localStorage.getItem(GUEST_KEY);
        if (legacy && !localStorage.getItem(keyFor(next))) localStorage.setItem(keyFor(next), legacy);
        localStorage.removeItem(GUEST_KEY);
      }
    } else {
      localStorage.removeItem(OWNER_KEY);
    }
  } catch {
    // Storage blocked: reads fall back to an empty profile, which is right for a stranger anyway.
  }
  try {
    window.dispatchEvent(new CustomEvent('profile:owner', { detail: next }));
  } catch {}
}

export const getProfileOwner = () => owner;
export const getProfile = () => read();
export const saveProfile = (profile) => write(profile || {});
export const updateProfile = (patch) => {
  const cur = read();
  const next = { ...(cur || {}), ...(patch || {}) };
  write(next);
  return next;
};
const dayStr = (ts) => {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
};
const dayIndex = (ts) => Math.floor(ts / (24 * 60 * 60 * 1000));
export const getStreak = () => {
  const cur = read();
  const count = Number(cur?.streakCount || 0);
  const on = cur?.streakUpdatedOn || '';
  return { count, updatedOn: on };
};
export const isStreakClaimedToday = () => {
  const today = dayStr(Date.now());
  return getStreak().updatedOn === today;
};
export const bumpStreak = () => {
  const cur = read();
  const nowMs = Date.now();
  const today = dayStr(nowMs);
  const todayIdx = dayIndex(nowMs);
  let count = Number(cur?.streakCount || 0);
  let lastIdx = typeof cur?.streakDayIndex === 'number' ? cur.streakDayIndex : null;
  if (lastIdx == null && cur?.streakUpdatedOn) {
    const guess = new Date(cur.streakUpdatedOn).getTime();
    if (!Number.isNaN(guess)) lastIdx = dayIndex(guess);
  }
  if (lastIdx == null) {
    count = 1;
  } else if (lastIdx === todayIdx) {
    count = Math.max(1, count);
  } else {
    const delta = todayIdx - lastIdx;
    count = delta === 1 ? count + 1 : 1;
  }
  const next = { ...(cur || {}), streakCount: count, streakUpdatedOn: today, streakDayIndex: todayIdx };
  write(next);
  const res = { count, updatedOn: today };
  try {
    window.dispatchEvent(new CustomEvent('profile:streak', { detail: res }));
  } catch {}
  return res;
};
export const markDailyLogin = () => bumpStreak();
export const rememberLastActivity = (activity) => {
  const cur = read();
  const patch = Object.fromEntries(
    Object.entries(activity || {}).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  );
  const next = {
    ...(cur || {}),
    lastActivity: {
      ...(cur?.lastActivity || {}),
      ...patch,
      ts: Date.now(),
    },
  };
  write(next);
  bumpStreak();
  return next.lastActivity;
};
export const getLastActivity = () => read()?.lastActivity || null;
export const getRevisionPlans = () => {
  const cur = read();
  return Array.isArray(cur?.revisionPlans) ? cur.revisionPlans : [];
};

/**
 * Save the planner and say so (#1130). `local` edits are marked unsynced until the account has
 * them (`core/revisionPlans` pushes them); a copy that came from the account is already synced.
 * Either way the open planner hears `profile:plans` and redraws.
 */
const writePlans = (cur, list, source = 'local') => {
  write({ ...(cur || {}), revisionPlans: list, revisionPlansDirty: source === 'local' });
  try {
    window.dispatchEvent(new CustomEvent('profile:plans', { detail: { source } }));
  } catch {}
  return list;
};

/** Whether this browser has planner edits the account has not got yet. */
export const revisionPlansUnsynced = () => read()?.revisionPlansDirty === true;

/** The account's planner replaces this browser's copy (another device may have changed it). */
export const replaceRevisionPlans = (list) => writePlans(read(), Array.isArray(list) ? list : [], 'server');

/** The account now holds exactly what this browser has. */
export const markRevisionPlansSynced = () => {
  const cur = read();
  write({ ...(cur || {}), revisionPlansDirty: false });
};

/** Tick (or untick) every planned session that `match` picks, up to today, when the work is done. */
const settlePlans = (match, completed) => {
  const cur = read();
  const list = Array.isArray(cur?.revisionPlans) ? cur.revisionPlans : [];
  const today = dayStr(Date.now());
  let changed = false;
  const next = list.map((p) => {
    if (!match(p) || Boolean(p.completed) === completed) return p;
    if (completed && String(p.date || '') > today) return p;
    changed = true;
    return { ...p, completed };
  });
  if (changed) writePlans(cur, next);
  return changed;
};
const planEntry = (plan, id) => ({
    id,
    date: String(plan?.date || ''),
    subject: String(plan?.subject || ''),
    topic: String(plan?.topic || ''),
    time: String(plan?.time || ''),
    type: plan?.type === 'other' ? 'other' : 'skillquest',
    subjectId: String(plan?.subjectId || ''),
    unitId: String(plan?.unitId || ''),
    unitName: String(plan?.unitName || ''),
    topicId: String(plan?.topicId || ''),
    gradeId: String(plan?.gradeId || ''),
    gradeName: String(plan?.gradeName || ''),
    keyStageId: String(plan?.keyStageId || ''),
    duration: Number(plan?.duration) || 30,
    activity: String(plan?.activity || 'Practice'),
    completed: Boolean(plan?.completed),
    notes: String(plan?.notes || ''),
    pastPaperId: String(plan?.pastPaperId || ''),
    // Which tool planned it (#1230): My Exam Plan shows only its own. Empty for everything else.
    source: plan?.source === 'exam-plan' ? 'exam-plan' : '',
  });
export const addRevisionPlan = (plan) => {
  const cur = read();
  const list = Array.isArray(cur?.revisionPlans) ? cur.revisionPlans : [];
  const entry = planEntry(plan, `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  writePlans(cur, [...list, entry]);
  return entry;
};
export const updateRevisionPlan = (id, patch) => {
  const cur = read();
  const list = Array.isArray(cur?.revisionPlans) ? cur.revisionPlans : [];
  return writePlans(cur, list.map((p) => (p.id === id ? { ...p, ...(patch || {}) } : p)));
};
export const removeRevisionPlan = (id) => {
  const cur = read();
  const list = Array.isArray(cur?.revisionPlans) ? cur.revisionPlans : [];
  return writePlans(cur, list.filter((p) => p.id !== id));
};

function paperResultsStore() {
  const cur = read();
  const raw = cur?.pastPaperResults;
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
}

/** Percentage from marks, or null when the learner skipped the score. */
export function paperPercentage(score, total) {
  if (score === '' || score == null || total === '' || total == null) return null;
  const marks = Number(score);
  const outOf = Number(total);
  if (!Number.isFinite(marks) || !Number.isFinite(outOf) || outOf <= 0) return null;
  return Math.round((Math.max(0, marks) / outOf) * 100);
}

export const getPastPaperResults = () => paperResultsStore();

export const getPastPaperResult = (paperId) => {
  const id = String(paperId || '');
  if (!id) return null;
  const row = paperResultsStore()[id];
  return row && row.completed ? row : null;
};

/**
 * Record that a past paper is done. Pass score + total to store a mark; omit them (or skip) to
 * complete without a result.
 */
export const savePastPaperResult = (paperId, { score, total } = {}) => {
  const id = String(paperId || '');
  if (!id) return null;
  const cur = read();
  const store = { ...paperResultsStore() };
  const percentage = paperPercentage(score, total);
  const scored = percentage != null;
  store[id] = {
    completed: true,
    score: scored ? Number(score) : undefined,
    total: scored ? Number(total) : undefined,
    percentage: scored ? percentage : undefined,
    updatedAt: Date.now(),
  };
  write({ ...(cur || {}), pastPaperResults: store });
  // A paper planned in the Revision Planner is done when the paper is (#1130).
  settlePlans((p) => String(p.pastPaperId || '') === id, true);
  return store[id];
};

export const clearPastPaperResult = (paperId) => {
  const id = String(paperId || '');
  if (!id) return paperResultsStore();
  const cur = read();
  const store = { ...paperResultsStore() };
  delete store[id];
  write({ ...(cur || {}), pastPaperResults: store });
  settlePlans((p) => String(p.pastPaperId || '') === id, false);
  return store;
};
export const updateUnitProgress = (info) => {
  const cur = read();
  const g = String(info?.gradeId || '');
  const s = String(info?.subjectId || '');
  const u = String(info?.unitId || '');
  if (!g || !s || !u) return null;
  const now = Date.now();
  const base = cur || {};
  const store = { ...(base.unitProgress || {}) };
  const byG = { ...(store[g] || {}) };
  const byS = { ...(byG[s] || {}) };
  const prev = byS[u] || {};
  const next = {
    ...prev,
    topicsCompleted: Number(info?.topicsCompleted || prev.topicsCompleted || 0),
    totalTopics: Number(info?.totalTopics || prev.totalTopics || 0),
    quizStatus: info?.quizStatus || prev.quizStatus || 'not_started',
    unitName: info?.unitName || prev.unitName || '',
    subjectName: info?.subjectName || prev.subjectName || '',
    gradeName: info?.gradeName || prev.gradeName || '',
    trophyImageUrl: info?.trophyImageUrl !== undefined
      ? String(info.trophyImageUrl || '').trim()
      : (prev.trophyImageUrl || ''),
    updatedAt: now,
  };
  byS[u] = next;
  byG[s] = byS;
  store[g] = byG;
  base.unitProgress = store;
  write(base);
  return next;
};

const emptyTopicPart = () => ({ seconds: 0, completed: false });

export const getTopicEngagement = (topicId) => {
  const id = String(topicId || '');
  if (!id) return null;
  const store = read()?.topicEngagement || {};
  return store[id] || null;
};

export const ensureTopicEngagementParts = (topicId, requiredParts) => {
  const id = String(topicId || '');
  const parts = Array.isArray(requiredParts) ? requiredParts.filter(Boolean) : [];
  if (!id || !parts.length) return getTopicEngagement(id);
  const prev = getTopicEngagement(id) || {};
  if (Array.isArray(prev.requiredParts) && prev.requiredParts.length > 0) return prev;
  return updateTopicEngagement(id, { requiredParts: parts });
};

export const updateTopicEngagement = (topicId, patch) => {
  const id = String(topicId || '');
  if (!id) return null;
  const cur = read() || {};
  const store = { ...(cur.topicEngagement || {}) };
  const prev = store[id] || {};
  const next = { ...prev, ...(patch || {}), updatedAt: Date.now() };
  store[id] = next;
  write({ ...cur, topicEngagement: store });
  try {
    window.dispatchEvent(new CustomEvent('profile:topic-engagement', { detail: { topicId: id } }));
  } catch { /* ignore */ }
  return next;
};

export const markTopicPartComplete = (topicId, part) => {
  const id = String(topicId || '');
  const key = String(part || '');
  if (!id || !key) return getTopicEngagement(id);
  const prev = getTopicEngagement(id) || {};
  const row = prev[key] || emptyTopicPart();
  const updated = updateTopicEngagement(id, { [key]: { ...row, completed: true } });
  // Finishing part of a planned Skill Quest topic ticks it off in the Revision Planner (#1130).
  settlePlans((p) => String(p.topicId || '') === id, true);
  return updated;
};

export const unmarkTopicPartComplete = (topicId, part) => {
  const id = String(topicId || '');
  const key = String(part || '');
  if (!id || !key) return getTopicEngagement(id);
  const prev = getTopicEngagement(id) || {};
  const row = prev[key] || emptyTopicPart();
  return updateTopicEngagement(id, { [key]: { ...row, completed: false } });
};

export const addTopicPartSeconds = (topicId, part, seconds) => {
  const id = String(topicId || '');
  const key = String(part || '');
  const add = Math.max(0, Number(seconds) || 0);
  if (!id || !key || !add) return getTopicEngagement(id);
  const prev = getTopicEngagement(id) || {};
  const row = prev[key] || emptyTopicPart();
  const nextRow = { ...row, seconds: Number(row.seconds || 0) + add };
  return updateTopicEngagement(id, { [key]: nextRow });
};

export const getUnitProgress = (gradeId, subjectId) => {
  const cur = read();
  const store = cur?.unitProgress || {};
  if (gradeId && subjectId) return store?.[gradeId]?.[subjectId] || {};
  return store;
};
export const getCompletedUnits = (gradeId, subjectId) => {
  const m = getUnitProgress(gradeId, subjectId);
  const arr = [];
  const push = (unitId, rec) => {
    const t = Number(rec?.totalTopics || 0);
    const c = Number(rec?.topicsCompleted || 0);
    const pct = t ? Math.round((c / t) * 100) : 0;
    const completed = t > 0 && c >= t;
    arr.push({
      unitId,
      unitName: rec?.unitName || '',
      gradeName: rec?.gradeName || '',
      subjectName: rec?.subjectName || '',
      topicsCompleted: c,
      totalTopics: t,
      pct,
      quizStatus: rec?.quizStatus || 'not_started',
      trophyImageUrl: rec?.trophyImageUrl || '',
      updatedAt: rec?.updatedAt || 0,
      completed,
    });
  };
  if (gradeId && subjectId) {
    Object.entries(m || {}).forEach(([unitId, rec]) => push(unitId, rec));
  } else if (gradeId) {
    Object.values(m?.[gradeId] || {}).forEach((units) => Object.entries(units || {}).forEach(([unitId, rec]) => push(unitId, rec)));
  } else {
    Object.values(m || {}).forEach((bySbj) => Object.values(bySbj || {}).forEach((units) => Object.entries(units || {}).forEach(([unitId, rec]) => push(unitId, rec))));
  }
  arr.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return arr;
};
export const resolveUnitTrophyImage = ({
  gradeName = '',
  subjectName = '',
  unitName = '',
  trophyImageUrl = '',
  unitIndex = -1,
} = {}) => {
  const custom = String(trophyImageUrl || '').trim();
  if (custom) return { src: custom, kind: 'image' };
  const g = String(gradeName || '').toLowerCase();
  const s = String(subjectName || '').toLowerCase();
  const isYear7 = /year\s*7/.test(g);
  const isMaths = /math/.test(s);
  if (isYear7 && isMaths && Number.isInteger(unitIndex) && unitIndex >= 0) {
    if (unitIndex < 11) return { src: `/images/year7-maths-trophy/${unitIndex + 1}.png`, kind: 'image' };
    return { src: '/images/final-trophy-math.png', kind: 'image' };
  }
  return trophyImageForUnit({ gradeName, subjectName, unitName });
};
const trophyImageForUnit = ({ gradeName = '', subjectName = '', unitName = '' }) => {
  const g = String(gradeName || '').toLowerCase();
  const s = String(subjectName || '').toLowerCase();
  const u = String(unitName || '').toLowerCase();
  const isYear7 = /year\s*7/.test(g);
  const isMaths = /math/.test(s);
  const numMatch = u.match(/(\d{1,2})/);
  const unitNum = numMatch ? parseInt(numMatch[1], 10) : null;
  if (isYear7 && isMaths) {
    if (unitNum && unitNum >= 1 && unitNum <= 11) {
      return { src: `/images/year7-maths-trophy/${unitNum}.png`, kind: 'image' };
    }
    if (unitNum && unitNum >= 12) {
      return { src: '/images/final-trophy-math.png', kind: 'image' };
    }
  }
  return { src: 'trophy', kind: 'icon' };
};
export const getEarnedUnitTrophies = () => {
  const all = getCompletedUnits();
  const earned = (Array.isArray(all) ? all : []).filter((u) => {
    const passed = ['champion', 'passed'].includes(String(u?.quizStatus || '').toLowerCase());
    const fully = Number(u?.totalTopics || 0) > 0 && Number(u?.topicsCompleted || 0) >= Number(u?.totalTopics || 0);
    return passed || fully;
  });
  const seen = new Set();
  const items = [];
  earned.forEach((u) => {
    const t = resolveUnitTrophyImage({
      gradeName: u.gradeName,
      subjectName: u.subjectName,
      unitName: u.unitName,
      trophyImageUrl: u.trophyImageUrl,
    });
    const id = `${u.unitId || u.unitName}-${t.src}`;
    if (seen.has(id)) return;
    seen.add(id);
    items.push({
      id,
      src: t.src,
      kind: t.kind,
      unitId: u.unitId,
      unitName: u.unitName || 'Unit',
      subjectName: u.subjectName || '',
      gradeName: u.gradeName || '',
      quizStatus: u.quizStatus || '',
      updatedAt: u.updatedAt || 0,
    });
  });
  items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return items;
};
export const preferGradesSubset = (grades, currentGradeId) => {
  const getYearNum = (name) => {
    const m = String(name || '').match(/(\d{1,2})/);
    return m ? parseInt(m[1], 10) : null;
  };
  const map = new Map();
  (grades || []).forEach(g => map.set(g.id, g));
  const cur = map.get(currentGradeId);
  if (!cur) return grades || [];
  const cy = getYearNum(cur.name);
  if (!cy) return grades || [];
  const tagged = (grades || []).map(g => ({ g, y: getYearNum(g.name) }));
  const inRange = tagged.filter(x => x.y && x.y >= cy && x.y <= cy + 3).map(x => x.g);
  const outRange = (grades || []).filter(g => !inRange.find(x => x.id === g.id));
  return [...inRange, ...outRange];
};
export const getGamificationState = ({ summary, completedUnits, streak }) => {
  const points = Number(summary?.totalPoints || 0);
  const potential = Number(summary?.potentialPoints || 0);
  const units = Array.isArray(completedUnits) ? completedUnits : [];
  const fullyCompletedUnits = units.filter(u => Number(u?.topicsCompleted || 0) >= Number(u?.totalTopics || 0) && Number(u?.totalTopics || 0) > 0);
  const quizWins = units.filter(u => ['passed', 'champion'].includes(String(u?.quizStatus || '').toLowerCase())).length;
  const topicsCompleted = units.reduce((n, u) => n + Number(u?.topicsCompleted || 0), 0);
  const streakCount = Number(streak?.count || 0);
  const titleDefs = [
    { id: 'rookie', name: 'Learning Rookie', need: { points: 50 } },
    { id: 'unit-finisher', name: 'Unit Finisher', need: { units: 1 } },
    { id: 'math-master', name: 'Math Master', need: { points: 600 } },
    { id: 'streak-star', name: 'Streak Star', need: { streak: 14 } },
    { id: 'quiz-champion', name: 'Quiz Champion', need: { quizWins: 5 } },
  ];
  const badgeDefs = [
    { id: 'first-steps', name: 'First Steps', icon: 'star', need: { points: 10 } },
    { id: 'steady-learner', name: 'Steady Learner', icon: 'book', need: { streak: 3 } },
    { id: 'consistent', name: 'Consistency Hero', icon: 'flame', need: { streak: 10 } },
    { id: 'finisher', name: 'Unit Finisher', icon: 'flag', need: { units: 3 } },
    { id: 'ace', name: 'Quiz Ace', icon: 'trophy', need: { quizWins: 5 } },
  ];
  const trophyDefs = [
    { id: 'new-explorer', name: 'New Explorer', icon: 'star', need: { topics: 1 } },
    { id: 'quiz-champion', name: 'Quiz Champion', icon: 'trophy', need: { quizWins: 5 } },
    { id: 'unit-master', name: 'Unit Master', icon: 'flag', need: { quizWins: 1 } },
    { id: 'streak-star', name: 'Streak Star', icon: 'flame', need: { streak: 14 } },
    { id: 'xp-legend', name: 'XP Legend', icon: 'medal-gold', need: { points: 5000 } },
  ];
  const unlocked = (need) => {
    if (need.points && points < need.points) return false;
    if (need.units && fullyCompletedUnits.length < need.units) return false;
    if (need.topics && topicsCompleted < need.topics) return false;
    if (need.streak && streakCount < need.streak) return false;
    if (need.quizWins && quizWins < need.quizWins) return false;
    return true;
  };
  const rewardTrophies = Array.isArray(read()?.unlockedRewardTrophies) ? read().unlockedRewardTrophies : [];
  const withStatus = (list) => list.map(x => ({
    ...x,
    unlocked: unlocked(x.need) || rewardTrophies.includes(x.id),
  }));
  const titles = withStatus(titleDefs);
  const badges = withStatus(badgeDefs);
  const trophies = withStatus(trophyDefs);
  const topTitle = [...titles].reverse().find(t => t.unlocked)?.name || 'New Explorer';
  const rewardScore = points + (fullyCompletedUnits.length * 40) + (quizWins * 60) + (streakCount * 5);
  return {
    points,
    potential,
    streakCount,
    completedUnits: fullyCompletedUnits.length,
    topicsCompleted,
    quizWins,
    rewardScore,
    titles,
    badges,
    trophies,
    activeTitle: topTitle,
    unlockedCount: trophies.filter(t => t.unlocked).length,
  };
};

export const isLeaderboardOptOut = () => Boolean(read()?.leaderboardOptOut);

export const setLeaderboardOptOut = (value) => {
  const next = updateProfile({ leaderboardOptOut: Boolean(value) });
  try {
    window.dispatchEvent(new CustomEvent('profile:leaderboard-opt-out', { detail: Boolean(value) }));
  } catch {}
  return next;
};

export const getWeeklyGoalClaimedWeek = () => String(read()?.weeklyGoalClaimedWeek || '');

export const markWeeklyGoalClaimed = (weekKey) => {
  const key = String(weekKey || '');
  if (!key) return read();
  if (read()?.weeklyGoalClaimedWeek === key) return read();
  return updateProfile({ weeklyGoalClaimedWeek: key });
};

/** Merge Rewards Centre grants into local profile (#517). */
export const applyRewardGrant = (grant) => {
  if (!grant?.rewardId) return read();
  const cur = read();
  const rewardGrants = { ...(cur.rewardGrants || {}) };
  rewardGrants[grant.rewardId] = {
    rewardId: grant.rewardId,
    type: grant.type,
    assetKey: grant.assetKey,
    label: grant.label,
    code: grant.code || undefined,
  };
  const patch = { rewardGrants };
  if (grant.type === 'profile_theme') patch.profileTheme = grant.assetKey;
  if (grant.type === 'profile_item' && grant.assetKey === 'exclusive-banner') patch.profileBanner = grant.assetKey;
  if (grant.type === 'profile_item' && grant.assetKey === 'quiz-champion') patch.profileItem = grant.assetKey;
  if (grant.type === 'digital') {
    const list = Array.isArray(cur.unlockedRewardTrophies) ? [...cur.unlockedRewardTrophies] : [];
    if (!list.includes(grant.assetKey)) list.push(grant.assetKey);
    patch.unlockedRewardTrophies = list;
  }
  if (grant.code) {
    const codes = { ...(cur.rewardDiscountCodes || {}) };
    codes[grant.rewardId] = grant.code;
    patch.rewardDiscountCodes = codes;
  }
  return updateProfile(patch);
};

export const syncRewardGrantsFromServer = (grants) => {
  if (!Array.isArray(grants)) return read();
  let last = read();
  grants.forEach((grant) => {
    last = applyRewardGrant(grant);
  });
  return last;
};
