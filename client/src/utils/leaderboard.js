import { SEED_STUDENTS } from '../data/leaderboardSeed.js';
import { getFriendIds, getFriendMeta } from './friends.js';
import { getProfile } from './profile.js';

export const SCOPES = {
  friends: { id: 'friends', label: 'Friends', icon: 'people' },
  year: { id: 'year', label: 'My Year', icon: 'school' },
  class: { id: 'class', label: 'My Class', icon: 'class' },
  all: { id: 'all', label: 'All', icon: 'globe' },
};

export function getFriends() {
  return getFriendIds();
}

export function getClassLink() {
  const prof = getProfile() || {};
  return prof.classId || prof.schoolClassId || '';
}

export function getYearGroupLabel() {
  const prof = getProfile() || {};
  if (prof.yearGroupName) return prof.yearGroupName;
  if (prof.gradeName) return prof.gradeName;
  const store = prof.unitProgress || {};
  for (const byS of Object.values(store)) {
    for (const units of Object.values(byS || {})) {
      for (const rec of Object.values(units || {})) {
        if (rec?.gradeName) return rec.gradeName;
      }
    }
  }
  return 'Year 7';
}

export function hasClassLink() {
  return Boolean(getClassLink());
}

function normalizeRealEntry(row) {
  return {
    id: row.userId || row.id,
    name: row.name || 'Student',
    avatar: row.avatar || '',
    yearGroup: row.yearGroup || '',
    classId: row.classId || '',
    pointsWeek: Number(row.pointsWeek ?? row.points ?? 0),
    pointsAllTime: Number(row.pointsAllTime ?? row.points ?? 0),
    trophiesWeek: Number(row.trophiesWeek ?? 0),
    trophiesAllTime: Number(row.trophiesAllTime ?? 0),
    isSeed: false,
  };
}

function normalizeSeedEntry(row) {
  return { ...row, isSeed: true };
}

function getPoints(entry, period) {
  return period === 'week' ? entry.pointsWeek : entry.pointsAllTime;
}

function getTrophies(entry, period) {
  return period === 'week' ? entry.trophiesWeek : entry.trophiesAllTime;
}

function mergeEntries(realRows = []) {
  const map = new Map();
  SEED_STUDENTS.forEach((s) => map.set(s.id, normalizeSeedEntry(s)));
  (Array.isArray(realRows) ? realRows : []).forEach((r) => {
    const id = r.userId || r.id;
    if (!id) return;
    map.set(id, normalizeRealEntry(r));
  });

  // Local invite friends who are not on the live board yet still appear as stubs
  const meta = getFriendMeta();
  Object.entries(meta).forEach(([id, info]) => {
    if (!id || map.has(id)) return;
    map.set(id, {
      id,
      name: info?.name || 'Friend',
      avatar: '/images/profile-1.jpeg',
      yearGroup: '',
      classId: '',
      pointsWeek: 0,
      pointsAllTime: 0,
      trophiesWeek: 0,
      trophiesAllTime: 0,
      isSeed: false,
    });
  });

  return Array.from(map.values());
}

function filterByScope(entries, scope, profile) {
  const friends = getFriends();
  const year = getYearGroupLabel();
  const classId = getClassLink();

  switch (scope) {
    case 'friends':
      return entries.filter((e) => friends.includes(e.id));
    case 'year':
      return entries.filter((e) => String(e.yearGroup || '').toLowerCase() === String(year).toLowerCase());
    case 'class':
      return entries.filter((e) => classId && e.classId === classId);
    case 'all':
    default:
      return entries;
  }
}

function buildMeEntry(meUser, summary, profile, avatar) {
  const year = getYearGroupLabel();
  const classId = getClassLink();
  const pointsAllTime = Number(summary?.totalPoints || meUser?.pointsAllTime || 0);
  const pointsWeek = Number(meUser?.pointsWeek ?? 0);
  return {
    id: meUser?.userId || meUser?.id || 'me',
    name: meUser?.name || 'You',
    avatar: avatar || '/images/profile-1.jpeg',
    yearGroup: year,
    classId,
    pointsWeek,
    pointsAllTime,
    trophiesWeek: Number(meUser?.trophiesWeek ?? 0),
    trophiesAllTime: Number(meUser?.trophiesAllTime ?? 0),
    isSeed: false,
    isYou: true,
  };
}

export function buildLeaderboard({
  scope = 'friends',
  period = 'week',
  realRows = [],
  meUser = null,
  summary = {},
  avatar = '',
}) {
  const profile = getProfile() || {};
  const merged = mergeEntries(realRows);
  let filtered = filterByScope(merged, scope, profile);

  const me = buildMeEntry(meUser, summary, profile, avatar);
  const meId = me.id;
  const optedOut = Boolean(profile.leaderboardOptOut);

  if (optedOut) {
    filtered = filtered.filter((e) => e.id !== meId);
  } else if (!filtered.some((e) => e.id === meId)) {
    if (scope === 'friends') filtered.push(me);
    if (scope === 'year' && String(me.yearGroup).toLowerCase() === String(getYearGroupLabel()).toLowerCase()) filtered.push(me);
    if (scope === 'class' && me.classId && me.classId === getClassLink()) filtered.push(me);
    if (scope === 'all') filtered.push(me);
  } else {
    filtered = filtered.map((e) => (e.id === meId ? { ...me, ...e, name: me.name, avatar: me.avatar || e.avatar } : e));
  }

  const ranked = filtered
    .map((e) => ({
      ...e,
      points: getPoints(e.id === meId ? me : e, period),
      trophies: getTrophies(e.id === meId ? me : e, period),
    }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
    .map((e, idx) => ({
      ...e,
      rank: idx + 1,
      isYou: e.id === meId,
    }));

  const myRow = ranked.find((r) => r.isYou) || { ...me, rank: optedOut ? 0 : ranked.length + 1, points: getPoints(me, period), trophies: getTrophies(me, period), isYou: true };

  return {
    entries: ranked,
    me: myRow,
    total: ranked.length,
    scope,
    period,
    yearLabel: getYearGroupLabel(),
    hasClass: hasClassLink(),
    optedOut,
  };
}

export function getScopeBanner(scope, yearLabel) {
  switch (scope) {
    case 'friends':
      return { text: 'Compete with your friends. This week resets Monday 00:00 UK. All time uses lifetime XP.', icon: 'people', theme: 'purple' };
    case 'year':
      return { text: `Fair competition: students in ${yearLabel} only. Weekly board resets Monday 00:00 UK.`, icon: 'school', theme: 'green' };
    case 'class':
      return { text: 'Compete with your classmates.', icon: 'class', theme: 'blue' };
    case 'all':
    default:
      return { text: 'All students. Names and avatars only — no personal details. Weekly board resets Monday 00:00 UK.', icon: 'globe', theme: 'amber' };
  }
}

export function getMeStatusMessage(scope, me, total) {
  const rank = me?.rank || 0;
  const year = getYearGroupLabel();
  if (scope === 'friends') {
    if (rank === 1) return "You are in 1st place! Keep it up, you're doing great!";
    return `You are in ${rank}${ordinal(rank)} place among friends. Keep learning to climb higher!`;
  }
  if (scope === 'year') {
    return `You are in ${rank}${ordinal(rank)} place in ${year}! Keep learning to reach the top!`;
  }
  if (scope === 'class') {
    if (rank === 1) return 'You are in 1st place in your class! Amazing work!';
    return `You are in ${rank}${ordinal(rank)} place in your class. Keep going!`;
  }
  const pct = total > 0 ? Math.max(1, Math.round((rank / total) * 100)) : 100;
  if (pct <= 5) return `You are in the top ${pct}% of all students! Outstanding! Keep aiming higher!`;
  return `You are ranked ${rank}${ordinal(rank)} of ${total} students. Keep practising to move up!`;
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}

export const SCOPE_THEMES = {
  purple: {
    banner: 'bg-violet-50 border-violet-100 text-violet-700',
    bannerIcon: 'text-violet-500',
    tab: 'bg-violet-600 text-white',
    tabInactive: 'border-violet-200 text-violet-600 hover:bg-violet-50',
    points: 'text-violet-600',
    meCard: 'bg-violet-50 border-violet-200 text-violet-800',
    meRank: 'text-violet-700',
    highlight: 'bg-violet-50/80',
  },
  green: {
    banner: 'bg-emerald-50 border-emerald-100 text-emerald-700',
    bannerIcon: 'text-emerald-500',
    tab: 'bg-emerald-600 text-white',
    tabInactive: 'border-emerald-200 text-emerald-600 hover:bg-emerald-50',
    points: 'text-emerald-600',
    meCard: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    meRank: 'text-emerald-700',
    highlight: 'bg-emerald-50/80',
  },
  blue: {
    banner: 'bg-blue-50 border-blue-100 text-blue-700',
    bannerIcon: 'text-blue-500',
    tab: 'bg-blue-600 text-white',
    tabInactive: 'border-blue-200 text-blue-600 hover:bg-blue-50',
    points: 'text-blue-600',
    meCard: 'bg-blue-50 border-blue-200 text-blue-800',
    meRank: 'text-blue-700',
    highlight: 'bg-blue-50/80',
  },
  amber: {
    banner: 'bg-amber-50 border-amber-100 text-amber-800',
    bannerIcon: 'text-amber-500',
    tab: 'bg-amber-500 text-white',
    tabInactive: 'border-amber-200 text-amber-700 hover:bg-amber-50',
    points: 'text-amber-600',
    meCard: 'bg-amber-50 border-amber-200 text-amber-900',
    meRank: 'text-amber-700',
    highlight: 'bg-amber-50/80',
  },
};
