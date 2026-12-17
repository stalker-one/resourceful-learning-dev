import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoChevronForward, IoFlame, IoTrophy } from 'react-icons/io5';
import { buildLeaderboard } from '../utils/leaderboard.js';
import { resolveAssetUrl } from '../utils/api.js';

/** The profile's leaderboard tabs (#1069). */
const TABS = [
  { id: 'all', label: 'All' },
  { id: 'year', label: 'Yearly' },
  { id: 'class', label: 'Class' },
  { id: 'friends', label: 'Friends' },
];

/** Gold, silver and bronze for the top three; their rows take the same tint. */
const MEDALS = {
  1: { badge: 'bg-gradient-to-br from-amber-300 to-amber-500 text-white shadow-amber-200', row: 'bg-amber-50 border-amber-100' },
  2: { badge: 'bg-gradient-to-br from-slate-200 to-slate-400 text-white shadow-slate-200', row: 'bg-violet-50/70 border-violet-100' },
  3: { badge: 'bg-gradient-to-br from-orange-300 to-orange-500 text-white shadow-orange-200', row: 'bg-orange-50 border-orange-100' },
};

function RankBadge({ rank }) {
  const medal = MEDALS[rank];
  if (medal) {
    return (
      <span className={`relative flex h-8 w-8 items-center justify-center rounded-full text-sm font-black shadow-md ${medal.badge}`}>
        {rank}
      </span>
    );
  }
  return <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-black text-slate-500">{rank}</span>;
}

function Avatar({ entry }) {
  const src = resolveAssetUrl(entry.avatar || '/images/profile-1.jpeg');
  const contain = /trophy/i.test(src) || /uploads/i.test(src);
  if (src && /^(\/|https?:|data:)/i.test(src)) {
    return <img src={src} alt="" className={`w-full h-full ${contain ? 'object-contain p-0.5 bg-amber-50' : 'object-cover'}`} />;
  }
  return <img src="/images/profile-1.jpeg" alt="" className="w-full h-full object-cover" />;
}

/** "Ayaan Khan" → "Ayaan K.". */
function shortName(name) {
  const parts = String(name || '').trim().split(/\s+/);
  if (parts.length < 2) return parts[0] || 'Student';
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

export default function LeaderboardWidget({ realRows = [], meUser = null, summary = {}, avatar = '', userName = '' }) {
  const [scope, setScope] = useState('all');
  const board = useMemo(
    () => buildLeaderboard({
      scope,
      period: 'all',
      realRows,
      meUser: meUser ? { ...meUser, name: userName || meUser.name } : null,
      summary,
      avatar,
    }),
    [scope, realRows, meUser, summary, avatar, userName],
  );

  const rows = board.entries.slice(0, 8);

  return (
    <section className="relative overflow-hidden rounded-3xl bg-white border border-slate-100 shadow-xl shadow-indigo-100/40 p-5 sm:p-6" aria-labelledby="profile-leaderboard">
      <div className="flex items-center gap-3 mb-4">
        <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-50 to-amber-100 flex items-center justify-center shadow-sm">
          <IoTrophy className="text-amber-500 text-2xl" aria-hidden />
        </span>
        <div>
          <h2 id="profile-leaderboard" className="text-xl font-black text-slate-900">Leaderboard</h2>
          <p className="text-xs text-slate-500">See how you rank and challenge yourself.</p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1 p-1 mb-4 rounded-2xl bg-slate-50 border border-slate-100" role="tablist" aria-label="Leaderboard">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={scope === tab.id}
            onClick={() => setScope(tab.id)}
            className={`rounded-xl py-1.5 text-sm font-extrabold transition-all ${
              scope === tab.id
                ? 'bg-gradient-to-r from-violet-500 to-indigo-500 text-white shadow-md shadow-violet-200'
                : 'text-slate-600 hover:bg-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">
          {scope === 'friends' ? 'Add friends to see them here.' : 'No one on this board yet.'}
        </p>
      ) : (
        <ol className="space-y-1.5">
          {rows.map((item) => {
            const medal = MEDALS[item.rank];
            return (
              <li
                key={item.id}
                className={`flex items-center gap-3 px-2.5 py-2 rounded-2xl border transition-all ${
                  item.isYou ? 'bg-violet-100/70 border-violet-200' : medal ? medal.row : 'border-transparent border-b-slate-100 rounded-none'
                }`}
              >
                <RankBadge rank={item.rank} />
                <span className="w-10 h-10 rounded-full overflow-hidden shrink-0 bg-sky-100 ring-2 ring-white shadow-sm">
                  <Avatar entry={item} />
                </span>
                <span className={`flex-1 min-w-0 truncate font-extrabold text-sm ${item.isYou ? 'text-violet-700' : 'text-slate-800'}`}>
                  {item.isYou ? `${userName?.split(' ')[0] || 'You'} (you)` : shortName(item.name)}
                </span>
                <span className="inline-flex items-center gap-1 shrink-0 text-sm font-extrabold text-slate-800">
                  <IoFlame className="text-violet-500" aria-hidden />
                  {Number(item.points || 0).toLocaleString()} XP
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <Link
        to="/leaderboard"
        className="mt-4 inline-flex items-center gap-1 text-sm font-extrabold text-violet-600 hover:text-violet-700 transition-colors"
      >
        View full leaderboard
        <IoChevronForward className="text-base" />
      </Link>
    </section>
  );
}
