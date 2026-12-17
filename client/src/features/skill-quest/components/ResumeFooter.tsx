import { IoArrowForward, IoRocketOutline, IoStarOutline } from 'react-icons/io5';
import type { SkillQuestSkill } from '../types';

export function ResumeFooter({
  nextTopic,
  onNextTopic,
}: {
  nextTopic: SkillQuestSkill | null;
  onNextTopic: (skill: SkillQuestSkill) => void;
}) {
  return (
    <>
      {nextTopic && (
        <button
          type="button"
          onClick={() => onNextTopic(nextTopic)}
          className="group w-full flex items-center gap-3 rounded-2xl bg-gradient-to-r from-sky-50 to-blue-50 border border-sky-100 p-3.5 text-left shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
        >
          <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary to-[#6eb3f0] text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-200/40">
            <IoStarOutline className="text-xl" aria-hidden />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-black text-primary uppercase tracking-wide">Next Up</p>
            <p className="text-sm font-black text-slate-800 truncate">{nextTopic.name}</p>
          </div>
          <IoArrowForward className="text-primary text-lg shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </button>
      )}

      <div className="mt-auto rounded-2xl bg-gradient-to-br from-violet-50 via-sky-50 to-indigo-50 border border-violet-100/70 p-4 flex items-center gap-3 shadow-sm">
        <div className="w-14 h-14 shrink-0 flex items-center justify-center animate-bounce-slow">
          <IoRocketOutline className="text-4xl text-primary" aria-hidden />
        </div>
        <p className="text-sm font-semibold text-slate-700 leading-snug text-left">
          Small steps make{' '}
          <span className="relative font-black text-primary">
            big progress!
            <svg className="absolute -bottom-1 left-0 w-full h-2 text-violet-400/70" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden>
              <path d="M2 6 Q50 0 98 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </span>
        </p>
      </div>
    </>
  );
}
