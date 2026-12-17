import { IoCheckmark, IoCheckmarkOutline, IoFlame, IoGift } from 'react-icons/io5';
import { dateKey, DAY_LABELS } from '../utils';

export function StreakCard({
  streak,
  weekDays,
  todayKey,
  streakClaimedToday,
  streakNotice,
  onClaim,
  bare = false,
}: {
  streak: { count: number; updatedOn: string };
  weekDays: Date[];
  todayKey: string;
  streakClaimedToday: boolean;
  streakNotice: string;
  onClaim: () => void;
  /** Sits inside a shared profile card with Join your class below (#532). */
  bare?: boolean;
}) {
  const shell = bare
    ? 'relative p-6 pb-5'
    : 'relative overflow-hidden rounded-3xl bg-white border border-slate-100 shadow-xl shadow-indigo-100/40 p-6';

  return (
    <div className={shell}>
      <div className="flex items-start justify-between mb-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center shadow-lg shadow-orange-200">
            <IoFlame className="text-white text-2xl" aria-hidden />
          </div>
          <div>
            <div className="font-black text-slate-900 leading-tight text-lg">Daily Streak</div>
            <div className="text-xs text-slate-500">Learn every day and build your streak!</div>
          </div>
        </div>
        <div className="text-center shrink-0 rounded-2xl bg-orange-50 border border-orange-100 px-3 py-1.5">
          <div className="text-lg font-black text-orange-500 leading-none">
            {streak.count || 0} day{streak.count === 1 ? '' : 's'}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-0.5">Current streak</div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-1 mb-5">
        {DAY_LABELS.map((day, idx) => {
          const dayDate = weekDays[idx];
          const isTodayCell = dayDate && dateKey(dayDate) === todayKey;
          const todayIdx = weekDays.findIndex((d) => dateKey(d) === todayKey);
          const active = todayIdx >= 0 && idx <= todayIdx && (todayIdx - idx) < Math.max(streak.count, 0);
          return (
            <div key={idx} className="flex flex-col items-center gap-1.5">
              <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-base transition-all ${
                active
                  ? 'bg-gradient-to-br from-orange-400 to-orange-500 text-white shadow-md shadow-orange-200'
                  : isTodayCell
                    ? 'border-2 border-orange-300 bg-orange-50/50 text-orange-400'
                    : 'border-2 border-slate-200 bg-white text-slate-300'
              }`}>
                {active && <IoCheckmark className="text-lg" aria-hidden />}
              </div>
              <span className="text-[11px] text-slate-500 font-bold">{day.charAt(0)}</span>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onClaim}
        disabled={streakClaimedToday}
        className={`w-full py-3 rounded-2xl font-extrabold text-sm shadow-lg transition-all ${
          streakClaimedToday
            ? 'bg-emerald-500 text-white shadow-emerald-200 cursor-default'
            : 'bg-gradient-to-r from-violet-500 to-indigo-500 text-white shadow-violet-200 hover:brightness-105 hover:shadow-xl active:scale-[0.98]'
        }`}
      >
        {streakClaimedToday ? (
          <span className="inline-flex items-center justify-center gap-1.5">
            Streak claimed <IoCheckmarkOutline className="text-base" aria-hidden />
          </span>
        ) : (
          <span className="inline-flex items-center justify-center gap-2">
            <IoGift className="text-lg" aria-hidden /> Claim Streak
          </span>
        )}
      </button>
      {streakNotice && (
        <p className="mt-2 text-center text-xs font-medium text-emerald-600">{streakNotice}</p>
      )}
    </div>
  );
}
