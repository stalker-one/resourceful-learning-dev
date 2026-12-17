import {
  IoCloseCircleOutline,
  IoFlashOutline,
  IoSchoolOutline,
} from 'react-icons/io5';
import type { SkillQuestSkill, SkillQuestSubject } from '../types';
import { topicListState } from '../utils';
import { FinalChallenge } from './FinalChallenge';
import { TopicRows } from './TopicRows';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { ProgressBar } from '../../../ui/ProgressBar/ProgressBar';

export function TopicProgress({
  cardClass,
  selectedUnitId,
  selectedUnitIndex,
  selectedUnitName,
  completedTopics,
  totalTopics,
  loadingSkills,
  error,
  skills,
  topicsToRender,
  learningTopics,
  showAllTopics,
  onToggleShowAll,
  onTopicClick,
  finalTestTopic,
  selectedGradeName,
  selectedSubjectKey,
  selectedSubject,
  canStartFinal,
  unitTrophySrc,
  usingTrophyAvatar,
  onSetTrophyAsAvatar,
  unitQuizDisabled,
  unitQuizLabel,
  onStartFinal,
}: {
  cardClass: string;
  selectedUnitId: string;
  selectedUnitIndex: number;
  selectedUnitName: string;
  completedTopics: number;
  totalTopics: number;
  loadingSkills: boolean;
  error: string;
  skills: SkillQuestSkill[];
  topicsToRender: SkillQuestSkill[];
  learningTopics: SkillQuestSkill[];
  showAllTopics: boolean;
  onToggleShowAll: () => void;
  onTopicClick: (skill: SkillQuestSkill) => void;
  finalTestTopic: SkillQuestSkill | null;
  selectedGradeName: string;
  selectedSubjectKey: string;
  selectedSubject: SkillQuestSubject | null;
  canStartFinal: boolean;
  unitTrophySrc: string;
  usingTrophyAvatar: boolean;
  onSetTrophyAsAvatar: () => void;
  unitQuizDisabled: boolean;
  unitQuizLabel: string;
  onStartFinal: () => void;
}) {
  const listState = topicListState({ loading: loadingSkills, error, skills });

  return (
    <div className="col-span-12 lg:col-span-6 flex flex-col min-h-0">
      <div className={`${cardClass} flex-1 flex flex-col min-h-0 lg:min-h-[560px] overflow-hidden`}>
        <div className="p-4 sm:p-5 pb-3 border-b border-slate-100 shrink-0">
          {selectedUnitId && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center text-base font-bold shadow-sm shrink-0">
                {selectedUnitIndex + 1}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base sm:text-lg font-extrabold leading-tight text-slate-900 line-clamp-2">{selectedUnitName}</h3>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs text-slate-500">{completedTopics}/{totalTopics} topics completed</span>
                  <ProgressBar
                    className="flex-1 max-w-20"
                    value={totalTopics ? (completedTopics / totalTopics) * 100 : 0}
                    size="sm"
                    label={`${completedTopics} of ${totalTopics} topics completed`}
                    labelHidden
                  />
                </div>
              </div>
              <button className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-semibold transition-colors w-full sm:w-auto shrink-0 bg-slate-100 text-slate-600 hover:bg-slate-200">
                <IoFlashOutline /> Challenge
              </button>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-2">
          {listState === 'loading' ? (
            <div className="py-8" data-testid="topics-loading">
              <AppLoadingScreen variant="section" />
            </div>
          ) : listState === 'error' ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
              <div className="w-14 h-14 rounded-full bg-rose-50 flex items-center justify-center text-rose-400 text-2xl">
                <IoCloseCircleOutline />
              </div>
              <p className="text-slate-500 text-sm">{error}</p>
            </div>
          ) : listState === 'empty' ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-center" data-testid="topics-empty">
              <div className="w-14 h-14 rounded-full bg-slate-50 flex items-center justify-center text-slate-300 text-2xl">
                <IoSchoolOutline />
              </div>
              <p className="text-slate-500 text-sm">No topics found in this unit.</p>
            </div>
          ) : (
            <div className="space-y-2">
              <TopicRows
                topicsToRender={topicsToRender}
                learningTopics={learningTopics}
                showAllTopics={showAllTopics}
                onToggleShowAll={onToggleShowAll}
                onTopicClick={onTopicClick}
              />

              <FinalChallenge
                finalTestTopic={finalTestTopic}
                selectedGradeName={selectedGradeName}
                selectedSubjectKey={selectedSubjectKey}
                selectedSubject={selectedSubject}
                selectedUnitIndex={selectedUnitIndex}
                canStartFinal={canStartFinal}
                unitTrophySrc={unitTrophySrc}
                usingTrophyAvatar={usingTrophyAvatar}
                onSetTrophyAsAvatar={onSetTrophyAsAvatar}
                unitQuizDisabled={unitQuizDisabled}
                unitQuizLabel={unitQuizLabel}
                onStart={onStartFinal}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
