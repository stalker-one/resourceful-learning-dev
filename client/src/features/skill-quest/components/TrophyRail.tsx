import { Link } from 'react-router-dom';
import { IoChevronForward, IoTrophyOutline } from 'react-icons/io5';

export function TrophyRail({ count }: { count: number }) {
  return (
    <Link
      to="/profile"
      className="group flex items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-100/80 p-3.5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
    >
      <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-orange-200/50">
        <IoTrophyOutline className="text-xl" aria-hidden />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-black text-amber-700 uppercase tracking-wide">Trophies Earned</p>
        <p className="text-sm font-black text-slate-800">{count} unlocked</p>
      </div>
      <IoChevronForward className="text-amber-500 text-lg shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}
