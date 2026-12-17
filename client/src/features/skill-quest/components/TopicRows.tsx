import { IoArrowForward, IoCheckmarkOutline } from 'react-icons/io5';
import type { SkillQuestSkill } from '../types';

export function TopicRows({
  topicsToRender,
  learningTopics,
  showAllTopics,
  onToggleShowAll,
  onTopicClick,
}: {
  topicsToRender: SkillQuestSkill[];
  learningTopics: SkillQuestSkill[];
  showAllTopics: boolean;
  onToggleShowAll: () => void;
  onTopicClick: (skill: SkillQuestSkill) => void;
}) {
  return (
    <>
      {topicsToRender.map((skill, idx) => {
        const isCompleted = skill.status === 'stronger' || skill.status === 'champion';
        const isInProgress = skill.status === 'learning';
        return (
          <button
            key={skill.id}
            onClick={() => onTopicClick(skill)}
            className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all group ${
              isCompleted
                ? 'bg-emerald-50/80 border-emerald-100 hover:bg-emerald-50'
                : isInProgress
                  ? 'bg-blue-50/80 border-blue-100 hover:bg-blue-50'
                  : 'bg-white border-slate-100 hover:border-slate-200'
            }`}
          >
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
              isCompleted
                ? 'bg-emerald-500 text-white'
                : isInProgress
                  ? 'bg-primary text-white'
                  : 'bg-slate-100 text-slate-500'
            }`}>
              {isCompleted ? <IoCheckmarkOutline className="text-base" /> : idx + 1}
            </div>

            <span className={`flex-1 text-left text-sm font-semibold leading-snug ${
              isCompleted ? 'text-emerald-700' : isInProgress ? 'text-primary' : 'text-slate-700'
            }`}>
              {skill.name}
            </span>

            <span className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold ${
              isCompleted
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-primary text-white shadow-sm'
            }`}>
              {isCompleted ? 'Done' : isInProgress ? 'Continue' : 'Start'}
              {!isCompleted && <IoArrowForward className="text-xs" />}
            </span>
          </button>
        );
      })}

      {learningTopics.length > 12 && (
        <div className="pt-3 flex justify-center">
          <button
            onClick={onToggleShowAll}
            className="px-5 py-2 rounded-full border border-slate-200 text-xs font-semibold text-slate-500 hover:bg-slate-50 transition-colors"
          >
            {showAllTopics ? 'Show Less' : `Show ${learningTopics.length - 12} More`}
          </button>
        </div>
      )}
    </>
  );
}
