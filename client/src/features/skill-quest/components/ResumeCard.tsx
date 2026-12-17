import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  IoArrowForward,
  IoChevronForward,
  IoPlay,
  IoStarOutline,
} from 'react-icons/io5';
import type { IconType } from 'react-icons';
import type { SkillQuestSkill, SkillQuestSubject } from '../types';
import { PlayfulBlocksDoodle } from './PlayfulBlocksDoodle';
import { PlayfulProgressRing } from './PlayfulProgressRing';
import { ResumeFooter } from './ResumeFooter';
import { TrophyRail } from './TrophyRail';

export function ResumeCard({
  resumeTopic,
  onResume,
  ActiveSubjectIcon,
  selectedSubject,
  displayTopicName,
  lastActivityRelative,
  unitProgressPct,
  completedTopics,
  totalTopics,
  totalPoints,
  levelNumber,
  trophyCount,
  nextTopic,
  onNextTopic,
}: {
  resumeTopic: SkillQuestSkill | null;
  onResume: () => void;
  ActiveSubjectIcon: IconType;
  selectedSubject: SkillQuestSubject | null;
  displayTopicName: string;
  lastActivityRelative: string;
  unitProgressPct: number;
  completedTopics: number;
  totalTopics: number;
  totalPoints: number;
  levelNumber: number;
  trophyCount: number;
  nextTopic: SkillQuestSkill | null;
  onNextTopic: (skill: SkillQuestSkill) => void;
}) {
  return (
    <div className="col-span-12 lg:col-span-3 flex flex-col min-h-0">
      <motion.div
        // Do not re-play the enter animation when parent state refreshes on KS switch (#914).
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="bg-white rounded-[1.75rem] shadow-lg shadow-blue-100/40 border border-white ring-1 ring-slate-100/80 flex-1 flex flex-col min-h-0 lg:min-h-[560px] overflow-hidden"
      >
        <div className="p-4 pb-3 shrink-0">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-primary to-[#6eb3f0] flex items-center justify-center shadow-md shadow-blue-200/50 shrink-0">
                <IoPlay className="text-white text-lg ml-0.5" aria-hidden />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-black text-slate-800 leading-tight">Your Progress</h3>
                <p className="text-xs text-slate-500 font-medium">Continue Learning</p>
              </div>
            </div>
            <Link
              to="/profile"
              className="inline-flex items-center gap-0.5 text-xs font-bold text-primary hover:text-[#3369b0] shrink-0 mt-1"
            >
              View All
              <IoChevronForward className="text-sm" aria-hidden />
            </Link>
          </div>

          <button
            type="button"
            onClick={onResume}
            disabled={!resumeTopic}
            className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-black rounded-2xl transition-all ${
              resumeTopic
                ? 'bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 text-white shadow-lg shadow-orange-300/40 hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.98]'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            Resume
            <IoArrowForward className="text-base" aria-hidden />
          </button>
        </div>

        <div className="px-4 pb-4 flex-1 flex flex-col gap-3 min-h-0 overflow-y-auto custom-scrollbar">
          <button
            type="button"
            onClick={onResume}
            disabled={!resumeTopic}
            className={`relative w-full rounded-2xl border p-4 text-left overflow-hidden transition-all ${
              resumeTopic
                ? 'bg-gradient-to-br from-slate-50 to-white border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 active:scale-[0.99]'
                : 'bg-slate-50 border-slate-100 cursor-default'
            }`}
          >
            <IoChevronForward className="absolute top-3.5 right-3.5 text-slate-300 text-lg" aria-hidden />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-100 text-[10px] font-black text-sky-700 uppercase tracking-wide">
              <ActiveSubjectIcon className="text-sm" aria-hidden />
              {selectedSubject?.name?.toUpperCase() || 'MATHS'}
            </span>
            <div className="mt-2.5 flex items-end gap-2 pr-8">
              <div className="min-w-0 flex-1">
                <h4 className="text-base font-black leading-snug text-slate-900 line-clamp-3">
                  {displayTopicName}
                </h4>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  {lastActivityRelative ? `Last activity • ${lastActivityRelative}` : 'Ready when you are'}
                </p>
              </div>
              <PlayfulBlocksDoodle layout="inline" />
            </div>
          </button>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white border border-slate-100 shadow-sm p-3">
              <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-2">Unit Progress</p>
              <div className="flex items-center gap-2">
                <PlayfulProgressRing pct={unitProgressPct} />
                <div>
                  <p className="text-xl font-black text-slate-800 leading-none">{unitProgressPct}%</p>
                  <p className="text-[11px] text-slate-500 mt-1 font-medium">{completedTopics}/{totalTopics || 0} topics</p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-100 shadow-sm p-3">
              <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-2">Your XP</p>
              <div className="flex items-center gap-2">
                <span className="w-11 h-11 rounded-xl bg-violet-100 flex items-center justify-center shrink-0 shadow-sm">
                  <IoStarOutline className="text-xl text-violet-600" aria-hidden />
                </span>
                <div>
                  <p className="text-xl font-black text-slate-800 leading-none">{Number(totalPoints || 0).toLocaleString()}</p>
                  <p className="text-[11px] text-slate-500 mt-1 font-medium">Level {levelNumber}</p>
                </div>
              </div>
            </div>
          </div>

          <TrophyRail count={trophyCount} />

          <ResumeFooter nextTopic={nextTopic} onNextTopic={onNextTopic} />
        </div>
      </motion.div>
    </div>
  );
}
